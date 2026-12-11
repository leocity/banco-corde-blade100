# Audit di sincronia: Oggi, Prossima, Prove (11/12/2026)

Domanda: i numeri e gli stati delle tre schede (e dei file) dicono la stessa cosa? Ci sono corde che non tornano?
Come: lettura del codice JS e Python, confronto numerico JS/Python sulle 15 prove, lettura (senza scrivere) dei documenti reali nel `db` dell'artefatto.

## Controlli passati
- La pagina online è identica a `dist/string-explorer.html`.
- Ogni id di preferite, non gradite, montata, scorta e vite chiuse esiste nel banco.
- Catena delle vite senza buchi (`to` di una = `from` della successiva, `since` della montata = ultimo `to`); ore dichiarate = somma delle uscite; nessuna uscita orfana.
- Scorta dopo «È arrivato»: coerente con ordine e consumi (la O-Toro Tour 1,23 ha 1 mezza perché 2 sono nella corda montata).

## Mismatch trovati e corretti
| # | Gravità | Cosa non tornava | Correzione |
|---|---|---|---|
| 1 | alta | **TWU contestato**: Python lo escludeva dai calcoli, JS (`valueOf`, Prossima) no. Per la O-Toro Snap (rigidità TWU 164,6 contestata, ricavata 206,3) tre prove (Heavy Balls, Dreddy, Lynx/Snap) davano numeri diversi tra Prove e Ibridi/Prossima/AI (es. Dreddy appena montata: 182 contro 203,6; spin 8,1 contro 7,1). | `web/cmp.js` `valueOf` e `web/next.js` ignorano la misura TWU di una corda contestata; la scheda corda continua a mostrarla. Test di parità `web/prove_parity.test.mjs`: JS = Python (tolleranza 0,15) su tutte le prove. |
| 2 | alta | **Montata non collegata alla prova**: la O-Toro Tour 22/21 era montata da Oggi (6,5 h in 4 uscite) ma Prove diceva «Prossima prova n° 1, non ancora montata»: il collegamento esisteva solo con «Monta questa prova». | Una full bed con stessa corda e stesse tensioni di una riga del piano si riconosce da sola (`inferPlan`). Il collegamento esplicito prevale; «No, è fuori piano» lo spegne. Per gli ibridi (una corda sola non dice l'orizzontale) la pagina chiede quale riga è. |
| 3 | alta | **Bilancio e origini delle mezze** venivano da `data/inventory.json` (copia del 24/11), non dalla scorta vera: dopo «È arrivato» restavano «in arrivo» e conteggi vecchi. | `livePlan` (`web/prove.js`) assegna le mezze per ordine di prova dalla scorta salvata (intera = 2 mezze); le prove già montate o fatte non contano; con l'ordine arrivato non si conta due volte. Tag per lato: in casa / in arrivo / manca in casa / da comprare. |
| 4 | media | **«Rispetto alla Slap»** in Prove usava la montata del file (Slap), mentre la montata vera è la Tour. | Confronto calcolato in JS con la montata vera (`bedOf` + `compareBeds`, lo stesso di Ibridi); sulla riga montata dice «È la corda montata ora». Stesso per lo strumento AI (`contro_la_montata`). |
| 5 | media | **`data/inventory.json` stantio** (Slap montata, 3 mezze di Tour, ordine «ordinato»): sbagliava anche l'export AI e `data/hybrids.json`. | Sincronizzato con il `db`: montata Tour 22/21 dal 01/12, scorta di 15 voci, ordine «arrivato». Copia vecchia in `tests/fixtures/` per i test dell'ordine. `budget` (Python) ora esclude la prova montata e non conta due volte le mezze arrivate. |

## Risposte dell'utente (11/12/2026) e cosa ne è seguito
- **Luxilon Eco Power**: 12 m = una matassina. In `inventory.json` ora è `matassina` ×1; nell'app va ancora aggiunta in «Oggi» (non ho scritto nel tuo `db`).
- **Confidential 1,25 e 1,20**: corde diverse (cambia lo spessore). Nessuna modifica: sono due record giusti.
- **Caviar 17 e 17L**: doppioni. Tolto `toroline-caviar-17` (`drop` in `data/catalog_extra.json`), resta la 17L (piano, ordine, scorta). Si perde una riga Excel (44→43) e una scheda Racketpedia identica (60→59).
- **Wasabi Pink e Green**: lo stesso record. Nota del piano aggiornata.
- **O-Toro Tour sempre 1,23** (verde e azzurra sono solo colori): `toroline-o-toro-tour-1-20` era un record senza dati, nato dal nome dell'ordine; tolto. La riga «Tour verde/azzurra 22/21» è già la prova n° 1 (full bed Tour 1,23), cioè la montata. La riga «onTour» del piano e la busta dell'ordine usano ora la Tour 1,23.
- **Migrazione senza perdite**: `defaults.id_alias` (da `catalog_extra.json`) fa passare gli id già salvati nell'app (scorta, preferite, vite, schede) al record che resta e somma le mezze uguali. La tua mezza «Tour 1,20» diventa la seconda mezza della Tour 1,23 (bastano Dreddy e onTour).

## Ancora aperto (non sono bug del codice)
5. **A5 Spin Infrared e Carbon** condividono un solo record nel banco.
6. Grafia «O-TORO Snap» contro «O-Toro» nei nomi.
7. **Prossima non conosce il piano**: può proporre mezze già riservate a una prova.
8. Gli ibridi montati da «Cambia corda» non possono indicare l'orizzontale (si indica con «Monta questa prova»).
