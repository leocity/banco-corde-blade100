"""Piano di prove: validazione, bilancio delle mezze dell'ordine, valutazione con i dati del banco."""
import copy
import json
import pathlib

from pipeline.test_plan import budget, evaluate_plan, halves_of, incoming_halves, validate

ROOT = pathlib.Path(__file__).resolve().parent.parent
S = json.loads((ROOT / "data/strings.json").read_text(encoding="utf-8"))["strings"]
PLAN = json.loads((ROOT / "data/test_plan.json").read_text(encoding="utf-8"))
# Copia dell'inventario del 24/11 (ordine ancora «ordinato», Slap montata): i test del bilancio dell'ordine si leggono su questa;
# data/inventory.json è sincronizzato con l'app (ordine arrivato) e ha i suoi test più sotto.
INV = json.loads((ROOT / "tests/fixtures/inventory_ordinato_2026-11-24.json").read_text(encoding="utf-8"))
LIVE = json.loads((ROOT / "data/inventory.json").read_text(encoding="utf-8"))


def test_plan_file_is_valid():
    assert validate(PLAN, S) == []


def test_order_has_22_half_sets_in_11_bags_and_none_counts_as_stock():
    bags = INV["incoming"]["bags"]
    assert sum(b["n"] for b in bags) == 11 and sum(incoming_halves(INV).values()) == 22
    from pipeline.hybrids import stock_counts
    assert stock_counts(INV).get("toroline-o-toro-octa-16l") is None  # in arrivo non è scorta


def test_budget_uses_every_half_set_of_the_order_with_zero_leftovers():
    b = budget(PLAN, INV)
    assert b["cart_halves"] == 22 and b["cart_halves_used"] == 22 and b["cart_halves_left"] == 0 and b["zero_leftovers"]
    assert b["to_buy"] == {"head-lynx-tour-17": {"mezze": 3, "matassine": 2}, "toroline-o-toro-tour-17": {"mezze": 1, "matassine": 1}}  # Lynx: full bed + ibrido Lynx/Snap, due matassine non una; Tour: la terza mezza per Tour/Wasabi X


def test_without_the_second_snap_hybrid_one_snap_half_is_left_over():
    p = copy.deepcopy(PLAN)
    p["plan"] = [e for e in p["plan"] if e["id"] != "ib-lynx-snap"]
    b = budget(p, INV)
    assert b["cart_halves_left"] == 1 and not b["zero_leftovers"]
    assert b["to_buy"] == {"head-lynx-tour-17": {"mezze": 2, "matassine": 1}, "toroline-o-toro-tour-17": {"mezze": 1, "matassine": 1}}


def test_shortage_is_reported_not_hidden():
    p = copy.deepcopy(PLAN)
    p["plan"].append({"prio": 13, "id": "extra", "window": "x", "kind": "full", "main": "toroline-o-toro-octa-16l", "cross": "toroline-o-toro-octa-16l",
                      "from": ["in_arrivo", "in_arrivo"], "kg_piano": [22, 21]})
    b = budget(p, INV)
    assert any("octa" in m and "servono 5" in m for m in b["short"]) and not b["zero_leftovers"]


def test_validation_catches_bad_rows():
    p = copy.deepcopy(PLAN)
    p["plan"][0]["main"] = "non-esiste"
    p["plan"][1]["cross"] = "toroline-o-toro-tour-17"  # full con corde diverse
    p["plan"][2]["from"] = ["casa", "negozio"]
    p["plan"][3]["kg_piano"] = [22]
    p["plan"].append(copy.deepcopy(p["plan"][4]))
    errs = " | ".join(validate(p, S))
    for frag in ("sconosciuta", "stessa corda", "`from`", "kg_piano", "duplicati"):
        assert frag in errs, frag


def test_halves_of_counts_a_skein_as_two_halves():
    assert halves_of([{"id": "a", "size": "matassina", "n": 1}, {"id": "a", "size": "mezza", "n": 3}, {"id": "b", "size": "boh", "n": 2}]) == {"a": 5}


def test_evaluation_is_labelled_by_data_quality():
    ev = {r["id"]: r for r in evaluate_plan(S, PLAN, INV)["rows"]}
    assert ev["full-o-toro-tour"]["affidabilita"] == "misurata" and ev["full-lynx-tour"]["affidabilita"] == "misurata"
    assert ev["full-octa"]["affidabilita"] == "dalla fisica"  # nessuna misura: la fisica, dichiarato
    assert abs(ev["full-o-toro-tour"]["k51"] - 216.6) < 0.1 and abs(ev["full-lynx-tour"]["k51"] - 217.7) < 0.1
    assert ev["full-o-toro-tour"]["kg_scarto"] == [0.0, 0.0]
    assert all(r["k_after"] < r["k_now"] for r in ev.values())  # il calo di tensione ammorbidisce sempre
    assert ev["ib-dreddy"]["geom"] and ev["full-octa"]["geom"] is None


def test_corrected_catalog_data():
    by = {r["id"]: r for r in S}
    assert "toroline-a5-17" not in by                       # il doppione 1,23 della A5 tonda è stato tolto
    assert by["toroline-a5-16l"]["gauge_mm"] == 1.25 and by["toroline-a5-spin-17"]["shape"] == "PENT"
    assert by["head-lynx-tour-17"]["shape"] == "HEX"        # corretta da RND
    eco = by["luxilon-eco-power-17"]
    assert eco["shape"] == "HEX" and eco["lab"]["twu"]["stiffness"] == 194.9 and eco["lab"]["rp"]["kgmm"] == 1.05


def test_page_payload_has_plan_order_and_field_tests_without_prices():
    from pipeline.test_plan import page_payload
    FT = json.loads((ROOT / "data/field_tests.json").read_text(encoding="utf-8"))
    p = page_payload(S, PLAN, INV, FT)
    assert [r["prio"] for r in p["rows"]] == sorted(r["prio"] for r in p["rows"]) and len(p["rows"]) == len(PLAN["plan"])
    assert all(r["window"] in p["windows"] for r in p["rows"])
    assert all(r["loss_affidabilita"] in ("misurata", "ricavata", "dalla fisica", "mancante") for r in p["rows"])
    assert p["incoming"]["key"] == "ordine-2026-12-15" and sum(p["incoming"]["halves"].values()) == 22
    assert p["field_file"] and p["field_file"][0]["setup_id"] == "re-string-slap-17-fb"
    assert "prezz" not in json.dumps(p, ensure_ascii=False).lower().replace("prezzi esclusi", "")


def test_plan_lives_outside_strings_json_and_reaches_the_page():
    d = json.loads((ROOT / "data/strings.json").read_text(encoding="utf-8"))
    assert "plan" not in d  # dati personali fuori dal file dei calcoli
    p = json.loads((ROOT / "data/plan_page.json").read_text(encoding="utf-8"))
    assert p["rows"] and not p["problems"]
    assert '"plan": {"rows"' in (ROOT / "dist/string-explorer.html").read_text(encoding="utf-8")


def test_arrived_order_is_not_counted_twice_and_the_mounted_trial_takes_no_halves():
    ordered = budget(PLAN, INV)
    assert ordered["order_arrived"] is False and ordered["mounted_plan"] is None
    live = budget(PLAN, LIVE)
    assert live["order_arrived"] is True and live["mounted_plan"] == "full-o-toro-tour"  # montata O-Toro Tour 22/21: riga 1 già fatta
    assert live["short"] == [] and live["zero_leftovers"] and live["cart_halves_left"] == 0
    assert live["to_buy"] == {"head-lynx-tour-17": {"mezze": 3, "matassine": 2}, "toroline-o-toro-tour-17": {"mezze": 1, "matassine": 1}}
    assert all(r["cart"] == 0 and r["need_cart"] == 0 for r in live["rows"])  # niente doppio conteggio: tutto dalla scorta
    tour = next(r for r in live["rows"] if r["id"] == "toroline-o-toro-tour-17")
    assert tour["stock"] == 2 and tour["need_stock"] == 2  # Dreddy + onTour; le altre due mezze sono già nella corda montata (la «1,20» era la stessa corda)


def test_inventory_file_matches_what_the_app_holds_for_the_mounted_string():
    assert LIVE["equipped"]["id"] == "toroline-o-toro-tour-17" and LIVE["equipped"]["kg"] == [22, 21]
    ids = {x["id"] for x in LIVE["stock"]}
    assert all(x in {r["id"] for r in S} for x in ids)
