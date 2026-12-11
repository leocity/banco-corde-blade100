// Piano di prove e schede di campo: calo %, ore alla soglia, ore e durata delle prove, ordine in arrivo, salvataggio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeField, saveField, removeField, dtSeries, hoursToAlert, fieldExport, linkPlan, planUsage, planStatus, nextPlanRow,
  hoursVsGuess, receiveOrder, orderReceived, useHybridHalves } from './prove.js';
import { defaultState, addSession, changeString, sanitizeState, splitState, joinState, sameState } from './state.js';

const DEFAULTS = { equipped: { id: 'slap', kg: [22, 21] }, liked: [], disliked: [] };
const KNOWN = ['slap', 'tour', 'octa', 'snap'];
const K = new Set(KNOWN);
const base = () => defaultState(DEFAULTS, new Date('2026-11-01T10:00:00Z'));

test('calo % rispetto alla 0h e ore alla soglia (come pipeline/field_tests.py)', () => {
  const s = dtSeries({ '0h': 40, '24h': 38, '4h': 36, '8h': 33, '12h': null });
  assert.deepEqual(s.map((x) => [x.key, x.kind, x.loss]), [['24h', 'riposo', 5], ['4h', 'gioco', 10], ['8h', 'gioco', 17.5]]);
  assert.equal(hoursToAlert(s, 15), 6.7); // 10% a 4 h, 17,5% a 8 h: 15% a 4 + 4·5/7,5 = 6,67 h
  assert.equal(hoursToAlert(dtSeries({ '0h': 40, '4h': 39 }), 15), null);
  assert.deepEqual(dtSeries({ '4h': 30 }), []); // senza 0h niente calo
});

test('scheda: campi non validi tolti, essenziali obbligatori; salva, sostituisce, toglie', () => {
  const t = sanitizeField({ fid: 'a1', mains: 'tour', cross: 'tour', tension_kg: [22, 21], dt_log: { '0h': 40, x: 3, '4h': -1 }, feel_1_5: { arm_comfort: 4, launch_angle: 9 },
    notching_8h: 'medio', snapback_check_8h: 5, verdict: 'liked', note: ' ok ' }, K);
  assert.deepEqual(t.dt_log, { '0h': 40 });
  assert.deepEqual(t.feel_1_5, { arm_comfort: 4 });
  assert.equal(t.notching_8h, 'medium');
  assert.equal('snapback_check_8h' in t, false);
  assert.equal(sanitizeField({ fid: 'a2', mains: 'nessuna', cross: 'tour', tension_kg: [22, 21] }, K), null);
  assert.equal(sanitizeField({ fid: 'a/3', mains: 'tour', cross: 'tour', tension_kg: [22, 21] }, K), null);
  let s = saveField(base(), t, K);
  s = saveField(s, { ...t, verdict: 'ok' }, K);
  assert.equal(s.fieldTests.length, 1);
  assert.equal(s.fieldTests[0].verdict, 'ok');
  assert.deepEqual(removeField(s, 'a1').fieldTests, []);
  const ex = fieldExport(s.fieldTests);
  assert.equal(ex.tests[0].setup_id, 'a1');
  assert.equal('fid' in ex.tests[0], false);
});

test('ore e durata di una prova: uscite mentre è montata, anche dopo averla tolta', () => {
  let s = changeString(base(), { id: 'tour', kg: [22, 21], date: '2026-11-05T12:00:00.000Z', endReason: 'cambiata per prova', lid: 'l1' });
  s = linkPlan(s, s.equipped.since, 'full-tour');
  s = addSession(s, { date: '2026-11-06', hours: 1.5, ts: 't1' });
  s = addSession(s, { date: '2026-11-08', hours: 2, ts: 't2' });
  const now = new Date('2026-11-10T12:00:00Z');
  let u = planUsage(s, 'full-tour', now);
  assert.deepEqual([u.hours, u.sessions, u.days, u.current, u.ended], [3.5, 2, 5, true, false]);
  assert.equal(planStatus(s, { id: 'full-tour' }).key, 'montata');
  s = changeString(s, { id: 'octa', kg: [22, 21], date: '2026-11-12T12:00:00.000Z', endReason: 'consumata', lid: 'l2' });
  u = planUsage(s, 'full-tour', now);
  assert.deepEqual([u.hours, u.sessions, u.days, u.current, u.ended], [3.5, 2, 7, false, true]);
  assert.equal(planStatus(s, { id: 'full-tour' }).key, 'fatta');
  assert.equal(nextPlanRow(s, [{ id: 'full-tour' }, { id: 'full-octa' }]).id, 'full-octa');
  assert.equal(hoursVsGuess(3.5, [12, 16], true).word, 'durata meno dell\'ipotesi');
  assert.equal(hoursVsGuess(13, [12, 16], true).word, 'dentro l\'ipotesi');
  assert.match(hoursVsGuess(3.5, [12, 16], false).word, /in corso, 12,5 h/);
});

test('ordine arrivato: mezze nella scorta una volta sola; ibrido montato toglie una mezza per lato', () => {
  const order = { key: 'ordine-2026-12-15', halves: { octa: 3, snap: 3 } };
  let s = { ...base(), stock: [{ id: 'snap', size: 'mezza', n: 2 }] };
  s = receiveOrder(s, order);
  assert.deepEqual(s.stock, [{ id: 'snap', size: 'mezza', n: 5 }, { id: 'octa', size: 'mezza', n: 3 }]);
  assert.ok(orderReceived(s, order.key));
  assert.equal(receiveOrder(s, order), s);
  s = useHybridHalves(s, { kind: 'hybrid', main: 'octa', cross: 'snap', from: ['in_arrivo', 'in_arrivo'] });
  assert.deepEqual(s.stock, [{ id: 'snap', size: 'mezza', n: 4 }, { id: 'octa', size: 'mezza', n: 2 }]);
});

test('schede e collegamenti viaggiano in documenti propri (f-*, x-prove) e tornano uguali', () => {
  let s = linkPlan(base(), base().equipped.since, 'full-tour');
  s = saveField(s, { fid: 'f1', plan: 'full-tour', mains: 'slap', cross: 'slap', tension_kg: [22, 21], dt_log: { '0h': 40 } }, K);
  s = sanitizeState(s, DEFAULTS, KNOWN).state;
  const d = splitState(s);
  assert.deepEqual(Object.keys(d.fields), ['f-f1']);
  assert.deepEqual(d.prove.links, { [s.equipped.since]: 'full-tour' });
  assert.equal('prove' in d.core || 'fieldTests' in d.core || 'fieldTests' in d.prefs, false); // le pagine vecchie riscrivono solo state/prefs
  const back = sanitizeState(joinState(d.core, d.sessions, d.lives, d.prefs, d.rates, d.fields, d.prove), DEFAULTS, KNOWN).state;
  assert.ok(sameState(back, s));
  const old = sanitizeState(joinState(d.core, d.sessions, d.lives, d.prefs, d.rates), DEFAULTS, KNOWN).state; // pagina v6.3
  assert.equal('fieldTests' in old, false);
});

// ---------- sincronia con Oggi e con la scorta vera ----------
import { inferPlan, planOfLife as pOL, hybridCandidates, livePlan, stockHalves, OFF_PLAN, nextToDo, nextPlanRow as nextRow } from './prove.js';
const ROWS = [
  { id: 'full-tour', prio: 1, kind: 'full', main: 'tour', cross: 'tour', kg_piano: [22, 21], from: ['casa', 'casa'] },
  { id: 'full-snap', prio: 2, kind: 'full', main: 'snap', cross: 'snap', kg_piano: [22, 21], from: ['casa', 'casa'] },
  { id: 'ib-snap-octa', prio: 3, kind: 'hybrid', main: 'snap', cross: 'octa', kg_piano: [22, 21], from: ['in_arrivo', 'in_arrivo'] },
  { id: 'ib-snap-slap', prio: 4, kind: 'hybrid', main: 'snap', cross: 'slap', kg_piano: [22, 21], from: ['casa', 'da_comprare'] },
];
const mountedTour = () => changeString(base(), { id: 'tour', kg: [22, 21], date: '2026-11-05' });

test('montata dedotta: full bed con stessa corda e tensioni si riconosce da sola, il collegamento esplicito prevale', () => {
  assert.equal(inferPlan(ROWS, 'tour', [22, 21]), 'full-tour');
  assert.equal(inferPlan(ROWS, 'tour', [23, 21]), null);
  assert.equal(inferPlan(ROWS, 'octa', [22, 21]), null);
  const s = mountedTour();
  assert.equal(pOL(s, s.equipped.since, ROWS), 'full-tour');
  assert.equal(pOL(s, s.equipped.since), null); // senza righe nessuna deduzione
  assert.equal(planStatus(s, ROWS[0], ROWS).key, 'montata');
  assert.equal(planStatus(s, ROWS[0]).key, 'dafare');
  assert.equal(pOL(linkPlan(s, s.equipped.since, 'ib-snap-octa'), s.equipped.since, ROWS), 'ib-snap-octa');
  assert.equal(pOL(linkPlan(s, s.equipped.since, OFF_PLAN), s.equipped.since, ROWS), null); // «fuori piano» spegne la deduzione
});

test('dopo aver tolto la prova dedotta resta «fatta»; la vita chiusa conserva ore e uscite', () => {
  let s = mountedTour();
  s = addSession(s, { date: '2026-11-06', hours: 2, feel: 4 });
  s = changeString(s, { id: 'snap', kg: [22, 21], date: '2026-11-10' });
  assert.equal(planStatus(s, ROWS[0], ROWS).key, 'fatta');
  assert.equal(planUsage(s, 'full-tour', new Date('2026-11-12'), ROWS).hours, 2);
});

test('ibridi: la montata senza prova propone le righe con quella corda in verticale, mai a caso', () => {
  let s = changeString(base(), { id: 'snap', kg: [24, 24], date: '2026-11-05' });
  assert.deepEqual(hybridCandidates(s, ROWS).map((r) => r.id), ['ib-snap-octa', 'ib-snap-slap']); // tensioni diverse dalla full: nessuna deduzione
  s = linkPlan(s, s.equipped.since, 'ib-snap-slap');
  assert.deepEqual(hybridCandidates(s, ROWS), []);
  assert.deepEqual(hybridCandidates(mountedTour(), ROWS), []); // dedotta: niente domanda
});

test('bilancio sulla scorta vera: intera = 2 mezze; l\'ordine arrivato non si conta due volte; la prova montata non prende mezze', () => {
  let s = mountedTour();
  s = { ...s, stock: [{ id: 'snap', size: 'intera', n: 1 }, { id: 'octa', size: 'mezza', n: 1 }, { id: 'tour', size: 'mezza', n: 1 }] };
  assert.deepEqual(stockHalves(s), { snap: 2, octa: 1, tour: 1 });
  const order = { key: 'ord-1', halves: { snap: 1, octa: 2 } };
  let L = livePlan(s, ROWS, order);
  assert.equal(L.sides['full-tour'], undefined); // già montata
  assert.deepEqual(L.sides['full-snap'], ['casa', 'casa']); // la full bed prende due mezze
  assert.deepEqual(L.sides['ib-snap-octa'], ['arrivo', 'arrivo']);
  assert.deepEqual(L.sides['ib-snap-slap'], ['manca', 'comprare']);
  assert.deepEqual(L.toBuy, { slap: { mezze: 1, matassine: 1 } });
  assert.equal(L.cartTotal, 3);
  assert.equal(L.cartLeft, 1);
  const got = receiveOrder(s, order);
  L = livePlan(got, ROWS, order);
  assert.equal(L.received, true);
  assert.deepEqual(L.sides['ib-snap-octa'], ['casa', 'casa']);
  assert.deepEqual(L.missing, { snap: 1 }); // 3 mezze di Snap in casa, ne servono 4: la quarta manca
  assert.equal(L.cartLeft, 0);
});

// ---------- corde tolte come doppioni: gli id salvati passano al record che resta ----------
test('id_alias: scorta, preferite e vite delle corde tolte passano al record che resta; mezze dello stesso tipo si sommano', () => {
  const defaults = { ...DEFAULTS, id_alias: { gone: 'tour', dup: 'octa' } };
  const raw = { v: 2, equipped: { id: 'dup', kg: [22, 21], since: '2026-11-01T10:00:00.000Z' }, liked: ['gone', 'tour', 'snap'], disliked: [],
    stock: [{ id: 'tour', size: 'mezza', n: 1 }, { id: 'gone', size: 'mezza', n: 1 }, { id: 'gone', size: 'intera', n: 1 }, { id: 'slap', size: 'mezza', n: 2 }],
    lives: [{ lid: 'l1', id: 'gone', kg: [22, 21], from: '2026-10-01', to: '2026-10-20', hours: 5, reason: 'consumata' }] };
  const { state } = sanitizeState(raw, defaults, KNOWN.concat('slap'));
  assert.equal(state.equipped.id, 'octa');
  assert.deepEqual(state.liked, ['tour', 'snap']);
  assert.deepEqual(state.stock, [{ id: 'tour', size: 'mezza', n: 2 }, { id: 'tour', size: 'intera', n: 1 }, { id: 'slap', size: 'mezza', n: 2 }]);
  assert.equal(state.lives[0].id, 'tour');
  // senza alias le corde sconosciute continuano a cadere, come prima
  assert.equal(sanitizeState(raw, DEFAULTS, KNOWN.concat('slap')).state.stock.some((x) => x.id === 'gone'), false);
});

test('prossima prova: salta le righe senza le corde in casa, ma se non è pronta nessuna vale la prima da fare', () => {
  const s = { ...mountedTour(), stock: [{ id: 'snap', size: 'intera', n: 1 }] };
  const live = livePlan(s, ROWS, null);
  assert.equal(nextToDo(s, ROWS, null).id, 'full-snap'); // senza «live» vale l'ordine
  assert.equal(nextToDo(s, ROWS, live).id, 'full-snap'); // la Snap c'è: pronta
  const none = { ...mountedTour(), stock: [] };
  assert.equal(nextToDo(none, ROWS, livePlan(none, ROWS, null)).id, 'full-snap'); // niente è pronto: la prima da fare
  const some = { ...mountedTour(), stock: [{ id: 'snap', size: 'mezza', n: 2 }, { id: 'octa', size: 'mezza', n: 1 }] };
  assert.equal(nextRow(some, ROWS, livePlan(some, ROWS, null)).id, 'full-tour'); // la montata viene prima
  const order = { key: 'ord-2', halves: { snap: 1, octa: 1 } };
  const got = receiveOrder(base(), order); // ordine arrivato: le mezze sono in casa, le due full non hanno abbastanza mezze
  assert.equal(nextToDo(got, ROWS, livePlan(got, ROWS, order)).id, 'ib-snap-octa');
});
