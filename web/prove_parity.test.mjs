// Prove (numeri calcolati da Python) e Prossima/Ibridi/AI (numeri calcolati da JS) devono dire la stessa cosa per la stessa coppia di corde.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bedOf } from './phys.js';
import { valueOf } from './cmp.js';

const rd = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const D = rd('../data/strings.json'), P = rd('../data/plan_page.json');
const B = Object.fromEntries(D.strings.map((r) => [r.id, r]));

test('ogni prova del piano: rigidità, calo, perdita e spin di JS = quelli di Python (anche con TWU contestato)', () => {
  const bad = [];
  for (const r of P.rows) {
    const b = bedOf(B[r.main], B[r.cross], r.kg_piano);
    const js = { k_now: b.kNow && b.kNow.v, k_after: b.kAfter && b.kAfter.v, loss: b.loss && b.loss.v, spin: b.spin && b.spin.v };
    const py = { k_now: r.k_now, k_after: r.k_after, loss: r.loss, spin: r.spin };
    for (const k of Object.keys(py)) if (js[k] === null || py[k] === null || Math.abs(js[k] - py[k]) > 0.15) bad.push(`${r.id}.${k}: JS ${js[k]} contro Python ${py[k]}`);
  }
  assert.deepEqual(bad, []);
});

test('TWU contestato: nessun calcolo lo usa, la misura resta nella scheda', () => {
  const flagged = D.strings.filter((r) => r.twu_flag && r.twu_flag.untrusted);
  assert.ok(flagged.length >= 3);
  for (const r of flagged) {
    for (const key of ['twu.stiffness', 'twu.loss', 'twu.spin']) {
      const v = valueOf(r, key);
      assert.ok(!v || v.est !== null, `${r.id} ${key} non deve essere una misura TWU`);
    }
  }
  const snap = B['toroline-o-toro-snap-16l'];
  assert.equal(snap.lab.twu.stiffness, 164.6); // la scheda continua a mostrarlo
  assert.equal(valueOf(snap, 'twu.stiffness').v, 206.3); // il calcolo usa il valore senza TWU
});
