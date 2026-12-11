// Scheda «Prove»: piano valutato, montare una prova (anche ibrida) con ore e durata, schede di campo, ordine in arrivo.
const { openPage, tab, FAKE_CLAUDE, dbDocs, BAD, test, assert } = require('./ui.cjs');

test('Prove: prossima prova, piano per finestre, numeri marcati, nessun valore rotto', async () => {
  const { page, ctx, errors } = await openPage({ hash: '#prove' });
  await page.waitForSelector('#prove:not([hidden])');
  assert.match(await page.locator('#prove .hero').innerText(), /PROSSIMA PROVA · N° 1[\s\S]*O-Toro Tour 1,23, full bed[\s\S]*ipotesi del piano 12–16 h/i);
  const n = await page.locator('#prove .pv-row').count();
  const rows = await page.evaluate(() => window.STRINGS_DATA.plan.rows.length);
  assert.equal(n, rows);
  await page.locator('#prove [data-pv-show]').click();
  assert.ok(await page.locator('#prove .pv-row').first().evaluate((d) => d.open));
  assert.ok(await page.locator('#prove .pv-row').first().locator('.mk').count() >= 5); // ogni numero dice se è misurato o ricavato
  const txt = await page.locator('#prove').innerText();
  assert.match(txt, /22 mezze in arrivo, il piano ne usa 22/);
  assert.match(txt, /Head Lynx Tour 1,25, 3 mezze \(2 matassine\)/);
  assert.doesNotMatch(txt, BAD);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Stato reale dell'utente: la O-Toro Tour 22/21 montata da «Oggi» (nessun collegamento), ordine già arrivato, scorta in «Oggi».
const MOUNTED_TOUR = { 'banco-corde:state': JSON.stringify({ v: 2, equipped: { id: 'toroline-o-toro-tour-17', kg: [22, 21], since: '2026-12-01T19:48:40.027Z', hours0: 0 }, liked: [], disliked: [],
  sessions: [{ ts: 's1', date: '2026-12-02', hours: 2.5, life: '2026-12-01T19:48:40.027Z' }, { ts: 's2', date: '2026-12-05', hours: 4, life: '2026-12-01T19:48:40.027Z' }],
  stock: [{ id: 'toroline-o-toro-tour-17', size: 'mezza', n: 1 }, { id: 'toroline-o-toro-octa-16l', size: 'mezza', n: 3 }, { id: 'toroline-caviar-17l', size: 'mezza', n: 4 }],
  prove: { links: {}, received: ['ordine-2026-12-15'] } }) };

test('Prove sincronizzata con Oggi: la full bed montata da «Cambia corda» è riconosciuta, con ore e confronto con la montata vera', async () => {
  const { page, ctx, errors } = await openPage({ hash: '#prove', storage: MOUNTED_TOUR });
  await page.waitForSelector('#prove:not([hidden])');
  const hero = await page.locator('#prove .hero').innerText();
  assert.match(hero, /PROVA IN CORSO · N° 1/i);
  assert.match(hero, /6,5 h in 2 uscite/);
  assert.equal(await page.locator('#pv-ask').count(), 0); // niente domande: la deduzione basta
  const row1 = page.locator('#prove [data-pv-row="full-o-toro-tour"]');
  await row1.locator('summary').click();
  assert.match(await row1.innerText(), /È la corda montata ora/);
  assert.doesNotMatch(await row1.innerText(), /Rispetto alla[^.]*Slap/); // il confronto non è più con la Slap del file
  const other = page.locator('#prove [data-pv-row="ib-heavy-balls"]');
  await other.locator('summary').click();
  assert.match(await other.innerText(), /Rispetto alla Toroline O-Toro Tour|Rispetto alla O-Toro Tour|In campo è simile alla/);
  const txt = await page.locator('#prove').innerText();
  assert.match(txt, /ORDINE ARRIVATO/i);
  assert.match(txt, /Le 22 mezze dell'ordine sono nelle corde in casa/);
  assert.doesNotMatch(txt, /È arrivato: metti/);
  assert.doesNotMatch(txt, BAD);
  await tab(page, 'oggi');
  assert.match(await page.locator('#oggi').innerText(), /prova n° 1 del piano[\s\S]*6,5 h su 12–16 h previste/i);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Oggi: la prossima prova sta sotto la montata e un tocco apre il dialogo per montarla; scorta chiusa, pulsanti con bordo', async () => {
  const { page, ctx, errors } = await openPage({ storage: MOUNTED_TOUR });
  const box = page.locator('#oggi .nextplan');
  const t = await box.innerText();
  assert.match(t, /PROSSIMA PROVA · N° 5/i); // M8, Tour/Snap e Tour/A5 non sono pronte (M8 e Snap non sono in questa scorta): si salta alla prima pronta
  assert.match(t, /O-Toro Octa 1,25, full bed/);
  assert.doesNotMatch(t, /Lynx/);
  assert.match(t, /Chiudi questa e monta/);
  assert.equal(await page.locator('#stock-box').evaluate((d) => d.open), false);
  assert.match(await page.locator('#stock-box summary').innerText(), /In casa\s+\d+ mezze · \d+ corde/);
  assert.notEqual(await page.locator('#kg-fix').evaluate((b) => getComputedStyle(b).borderTopColor), 'rgba(0, 0, 0, 0)'); // «Correggi» ha un bordo: si vede che è un pulsante
  assert.ok((await page.locator('#quick-add').boundingBox()).y + 60 < 844); // «+ Uscita» resta in vista
  await box.locator('[data-next-plan]').click();
  await page.waitForSelector('#pick-dialog[open]');
  assert.match(await page.locator('#pk-title').innerText(), /prova n° 5/);
  assert.equal(await page.locator('#pk-kgv').inputValue(), '22,0');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Prove: numeri di prova unici, ordine arrivato compatto, nessuna scheda tua → invito, scheda del file nascosta', async () => {
  const { page, ctx, errors } = await openPage({ hash: '#prove', storage: MOUNTED_TOUR });
  await page.waitForSelector('#prove:not([hidden])');
  const nums = await page.locator('#prove .pv-n').allInnerTexts();
  assert.equal(new Set(nums).size, nums.length, 'nessun numero ripetuto');
  assert.deepEqual(nums.map(Number), nums.map((_, i) => i + 1));
  assert.equal(await page.locator('#prove section.block details.more:has(.pv-bags)').evaluate((d) => d.open), false); // ordine arrivato: buste chiuse
  const txt = await page.locator('#prove').innerText();
  assert.match(txt, /Nessuna scheda tua/);
  assert.doesNotMatch(txt, /Prima che arrivi il pacco|Quando arriva il pacco/);
  assert.equal(await page.locator('#prove details.more:has-text("Schede dal file")').count(), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Corde tolte come doppioni: la mezza salvata come «Tour 1,20» diventa Tour 1,23 e la scorta del piano torna', async () => {
  const st = JSON.parse(MOUNTED_TOUR['banco-corde:state']);
  st.stock = [{ id: 'toroline-o-toro-tour-17', size: 'mezza', n: 1 }, { id: 'toroline-o-toro-tour-1-20', size: 'mezza', n: 1 }, { id: 'toroline-caviar-17', size: 'mezza', n: 1 }, { id: 'toroline-caviar-17l', size: 'mezza', n: 3 }];
  const { page, ctx, errors } = await openPage({ hash: '#prove', storage: { 'banco-corde:state': JSON.stringify(st) } });
  await page.waitForSelector('#prove:not([hidden])');
  // la scorta non si legge in Prove: se la mezza fosse andata persa, la Tour (2 mezze per Dreddy e onTour) e la Caviar 17L (4) risulterebbero mancanti
  const miss = (await page.locator('#prove .callout.warn').allInnerTexts()).join(' ');
  assert.doesNotMatch(miss, /Mancano in casa:[^.]*(O-Toro Tour 1,23|Caviar 17L? 1,23)/); // la Tour da procurarsi (terza mezza per Tour/Wasabi X) è un'altra riga
  assert.doesNotMatch(await page.locator('#prove').innerText(), /Tour 1,20|O-Toro Tour 1,2\b/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Prove: montata non in piano, ma con la corda di ibridi del piano → una domanda, «fuori piano» la spegne', async () => {
  const st = JSON.parse(MOUNTED_TOUR['banco-corde:state']);
  st.equipped = { id: 'toroline-o-toro-octa-16l', kg: [23, 22], since: '2026-12-03T10:00:00.000Z', hours0: 0 }; st.sessions = [];
  const { page, ctx, errors } = await openPage({ hash: '#prove', storage: { 'banco-corde:state': JSON.stringify(st) } });
  await page.waitForSelector('#prove:not([hidden])');
  const ask = page.locator('#pv-ask');
  assert.match(await ask.innerText(), /non è collegata a nessuna prova\. È una di queste\?/);
  assert.ok(await ask.locator('[data-pv-link]:not([data-pv-link="off"])').count() >= 1);
  await ask.locator('[data-pv-link="off"]').click();
  await page.waitForFunction(() => !document.querySelector('#pv-ask'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Prove: montare un ibrido del piano collega le uscite alla prova (ore, durata) e toglie una mezza per lato', async () => {
  const { page, ctx, errors } = await openPage({ claude: FAKE_CLAUDE(), hash: '#prove' });
  await page.waitForSelector('#prove:not([hidden])');
  await page.locator('#prove [data-pv-arrived], #pv-arrived').click();
  await page.waitForFunction(() => !document.querySelector('#pv-arrived'));
  let docs = await dbDocs(page);
  assert.deepEqual(docs['x-prove'].received, ['ordine-2026-12-15']);
  const octa0 = docs.prefs.stock.find((x) => x.id === 'toroline-o-toro-octa-16l' && x.size === 'mezza').n;
  const row = page.locator('#prove [data-pv-row="ib-heavy-balls"]');
  await row.locator('summary').click();
  await row.locator('[data-pv-mount]').click();
  await page.waitForSelector('#pick-dialog[open]');
  assert.match(await page.locator('#pk-title').innerText(), /prova n° 6/);
  assert.equal(await page.locator('#pk-kgv').inputValue(), '22,0');
  assert.ok(await page.locator('#pk-from-stock').isHidden());
  await page.locator('#pk-ok').click();
  await page.waitForSelector('#oggi:not([hidden])');
  assert.match(await page.locator('#oggi .hero').innerText(), /prova n° 6 del piano · ibrido, orizzontali Toroline O-Toro Snap 1,25/i);
  await page.locator('#quick-add').click();
  await page.waitForFunction(() => JSON.stringify(Object.keys(localStorage)).includes('fakedb:s-'));
  docs = await dbDocs(page);
  assert.equal(docs.state.equipped.id, 'toroline-o-toro-octa-16l');
  assert.equal(docs['x-prove'].links[docs.state.equipped.since], 'ib-heavy-balls');
  assert.equal(docs.prefs.stock.find((x) => x.id === 'toroline-o-toro-octa-16l' && x.size === 'mezza').n, octa0 - 1);
  await tab(page, 'prove');
  const hero = await page.locator('#prove .hero').innerText();
  assert.match(hero, /PROVA IN CORSO · N° 6/i);
  assert.match(hero, /1,5 h in 1 uscita · 0 giorni/);
  assert.match(hero, /ipotesi del piano 12–14 h in corso, 12,5 h al massimo dell'ipotesi/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Prove: scheda di campo con calo %, soglia e voti; si aggiorna, si toglie con Annulla e resta dopo il reload', async () => {
  const { page, ctx, errors } = await openPage({ claude: FAKE_CLAUDE(), hash: '#prove' });
  await page.waitForSelector('#prove:not([hidden])');
  await page.locator('#prove .hero [data-pv-show]').waitFor();
  await page.locator('#prove [data-pv-new=""]').click();
  await page.waitForSelector('#field-dialog[open]');
  await page.locator('#pvf-plan').selectOption('full-o-toro-tour');
  await page.locator('#pvf-dt-4h').fill('36');
  await page.locator('#pvf-save').click();
  assert.match(await page.locator('#pvf-err').innerText(), /appena montata \(0 h\)/);
  await page.locator('#pvf-dt-0h').fill('40');
  await page.locator('#pvf-dt-8h').fill('33');
  await page.locator('[data-pv-chips="feel-arm_comfort"] [data-pv-val="4"]').click();
  await page.locator('[data-pv-chips="verdict"] [data-pv-val="liked"]').click();
  await page.locator('#pvf-save').click();
  await page.waitForSelector('#field-dialog:not([open])', { state: 'attached' });
  const card = page.locator('#prove .pv-card').first();
  const t = await card.innerText();
  assert.match(t, /O-Toro Tour 1,23, full bed[\s\S]*mi piace/);
  assert.match(t, /calo 17,5%/);
  assert.match(t, /superata dopo circa 6,7 h di gioco/);
  assert.match(t, /Comfort del braccio\s*4\/5/);
  assert.match(t, /perdita di laboratorio del letto/);
  let docs = await dbDocs(page);
  const fid = Object.keys(docs).find((k) => k.startsWith('f-'));
  assert.equal(docs[fid].plan, 'full-o-toro-tour');
  assert.deepEqual(docs[fid].dt_log, { '0h': 40, '4h': 36, '8h': 33 });
  await page.locator('#prove details.more > summary', { hasText: 'Fatte (1)' }).click(); // le prove fatte stanno in un gruppo chiuso
  assert.match(await page.locator('#prove [data-pv-row="full-o-toro-tour"] summary').innerText(), /fatta/);
  // aggiorna: aggiunge la 12 h
  await card.locator('[data-pv-edit]').click();
  await page.locator('#pvf-dt-12h').fill('31');
  await page.locator('#pvf-save').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('fakedb:f-')))).dt_log['12h'] === 31);
  await page.waitForTimeout(300); // lascia finire il salvataggio in corso: un reload a metà dà a volte ERR_ABORTED
  await page.reload();
  await page.waitForFunction(() => window.__bancoReady === true);
  await page.waitForSelector('#prove .pv-card [data-pv-del]');
  await page.locator('#prove .pv-card [data-pv-del]').first().click();
  await page.waitForFunction(() => !Object.keys(localStorage).some((k) => k.startsWith('fakedb:f-')));
  await page.locator('#toast-undo').click();
  await page.waitForFunction(() => Object.keys(localStorage).some((k) => k.startsWith('fakedb:f-')));
  docs = await dbDocs(page);
  assert.equal(Object.values(docs).find((d) => d.fid).dt_log['12h'], 31);
  assert.deepEqual(errors, []);
  await ctx.close();
});
