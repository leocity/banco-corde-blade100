// Stato dell'utente (montata, preferite, ore, corde finite): funzioni pure che restituiscono nuovi oggetti.
import { sanitizeDiary, emptyDiary } from './diary.js';
import { sanitizeFields, sanitizeProve } from './prove.js';

const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isDate = (v) => isStr(v) && !Number.isNaN(Date.parse(v));
const uniq = (xs) => [...new Set(xs)];
const okKg = (kg) => Array.isArray(kg) && kg.length === 2 && kg.every((v) => isNum(v) && v >= 15 && v <= 35);
const diaryOf = (raw) => { const d = sanitizeDiary(raw); return d ? { diary: d } : {}; };

export const STATE_VERSION = 2;
// v6: scorta (matasse intere o mezze), voto dell'uscita, domanda di «Prossima». Campi facoltativi: la versione resta 2.
export const SIZES = ['intera', 'mezza'];
// «intera» = matassina (set da 12 m, una racchetta intera); «mezza» = mezza matassina (circa 6 m, solo metà di un ibrido).
export const SIZE_LABEL = { intera: 'matassina', mezza: 'mezza matassina' };
const countOf = (state, id, size) => ((state.stock || []).find((x) => x.id === id && x.size === size) || { n: 0 }).n;
// Basta per una racchetta intera? Una matassina, oppure due mezze della stessa corda.
export const canStringFull = (state, id) => countOf(state, id, 'intera') >= 1 || countOf(state, id, 'mezza') >= 2;
export const canStringHalf = (state, id) => countOf(state, id, 'intera') >= 1 || countOf(state, id, 'mezza') >= 1;
export const NEXT_GOALS = ['same', 'softer', 'stiffer', 'lower', 'holds', 'spin'];
export const SESSION_TAGS = ['viva', 'pastosa', 'scivola', 'secca', 'vibra', 'spenta', 'precisa', 'lunga'];
const isFeel = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
const okStockItem = (x) => x && isStr(x.id) && SIZES.includes(x.size) && Number.isInteger(x.n) && x.n >= 1 && x.n <= 99;
// ID dei documenti db: lettere, cifre e _ - . ~ : @ + (nessuna barra né spazio)
const isDocPart = (v) => isStr(v) && /^[A-Za-z0-9_.~:@+-]{1,150}$/.test(v) && v !== '.' && v !== '..';

export function defaultState(defaults, now = new Date()) {
  return {
    v: STATE_VERSION,
    equipped: { id: defaults.equipped.id, kg: [...defaults.equipped.kg], since: now.toISOString(), hours0: 0 },
    liked: [...defaults.liked], disliked: [...defaults.disliked], sessions: [], lives: [],
  };
}

export function setPreference(state, id, pref) {
  const liked = state.liked.filter((x) => x !== id), disliked = state.disliked.filter((x) => x !== id);
  if (pref === 'liked') liked.push(id);
  if (pref === 'disliked') disliked.push(id);
  return { ...state, liked, disliked };
}

export function addStock(state, id, size) {
  if (!isStr(id) || !SIZES.includes(size)) return state;
  const stock = [...(state.stock || [])];
  const i = stock.findIndex((x) => x.id === id && x.size === size);
  if (i >= 0) stock[i] = { ...stock[i], n: Math.min(99, stock[i].n + 1) }; else stock.push({ id, size, n: 1 });
  return { ...state, stock };
}
export function setStockCount(state, id, size, n) {
  const stock = (state.stock || []).map((x) => (x.id === id && x.size === size ? { ...x, n } : x)).filter((x) => x.n >= 1);
  return { ...state, stock };
}
export function useStock(state, id, size) {
  if (size === 'due-mezze') { const n = countOf(state, id, 'mezza'); return n >= 2 ? setStockCount(state, id, 'mezza', n - 2) : state; }
  const it = (state.stock || []).find((x) => x.id === id && x.size === size);
  return it ? setStockCount(state, id, size, it.n - 1) : state;
}
// Voto (1–5) e un tag sull'uscita; null toglie il campo; valori non validi non cambiano nulla.
export function rateSession(state, ts, { feel, tag } = {}) {
  return { ...state, sessions: state.sessions.map((s) => {
    if (s.ts !== ts) return s;
    const out = { ...s };
    if (feel === null) delete out.feel; else if (isFeel(feel)) out.feel = feel;
    if (tag === null) delete out.tag; else if (isStr(tag) && tag.length <= 30) out.tag = tag;
    return out;
  }) };
}
export const setNextGoal = (state, goal) => (NEXT_GOALS.includes(goal) ? { ...state, nextGoal: goal } : state);

export function equippedHours(state) {
  return state.equipped.hours0 + state.sessions.filter((s) => s.life === state.equipped.since).reduce((a, s) => a + s.hours, 0);
}

export function addSession(state, { date, hours, note = '', ts }) {
  const session = { ts: ts ?? `${Date.now()}-${state.sessions.length}`, date, hours, note, life: state.equipped.since };
  return { ...state, sessions: [...state.sessions, session] };
}
export const removeSession = (state, ts) => ({ ...state, sessions: state.sessions.filter((s) => s.ts !== ts) });
// Rimette un'uscita tolta (annulla): solo se non c'è già.
export const restoreSession = (state, session) => (state.sessions.some((s) => s.ts === session.ts) ? state : { ...state, sessions: [...state.sessions, { ...session }] });
export const editSession = (state, ts, patch) => ({ ...state, sessions: state.sessions.map((s) => (s.ts === ts ? { ...s, ...patch } : s)) });

export function changeString(state, { id, kg, date, endReason, endHours, note = '', lid = String(Date.now()), fromStock = null }) {
  const life = { lid, id: state.equipped.id, kg: [...state.equipped.kg], from: state.equipped.since, to: date, hours: endHours ?? equippedHours(state), reason: endReason, note, ...(state.equipped.diary ? { diary: state.equipped.diary } : {}) };
  const next = { ...state, equipped: { id, kg: [...kg], since: date, hours0: 0 }, lives: [...state.lives, life] };
  return fromStock ? useStock(next, id, fromStock) : next;
}

// Prova passata (prima dell'app): una vita chiusa con tensione, date approssimate e ore. Dati non validi: lo stato non cambia.
const PAST_DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayIso = (d) => (isStr(d) && PAST_DAY.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00.000Z`)) && new Date(`${d}T12:00:00.000Z`).toISOString().slice(0, 10) === d ? `${d}T12:00:00.000Z` : null);
export const PAST_REASONS = ['consumata', 'rotta', 'cambiata per prova'];
export function addPastLife(state, { id, kg, from, to, hours, reason = 'consumata', note = '', lid = String(Date.now()) }) {
  const f = dayIso(from), t = dayIso(to);
  const ok = isStr(id) && id !== '' && Array.isArray(kg) && kg.length === 2 && kg.every((v) => isNum(v) && v >= 15 && v <= 35)
    && f && t && t >= f && isNum(hours) && hours >= 0 && hours <= 500 && PAST_REASONS.includes(reason) && isDocPart(lid);
  if (!ok) return state;
  return { ...state, lives: [...state.lives, { lid, id, kg: [...kg], from: f, to: t, hours, reason, note: isStr(note) ? note : '' }] };
}

export function parseHours(input) {
  const s = typeof input === 'number' ? String(input) : isStr(input) ? input.trim() : '';
  if (!/^\d+([.,]\d+)?$/.test(s)) return { ok: false, reason: 'Scrivi le ore come numero, per esempio 1,5.' };
  const value = Number(s.replace(',', '.'));
  if (!(value > 0)) return { ok: false, reason: 'Le ore devono essere più di 0.' };
  if (value > 24) return { ok: false, reason: 'Al massimo 24 ore per sessione.' };
  return { ok: true, value };
}

// Rigidità usata per correggere la tensione: solo dati di laboratorio, non le stime dal solo calibro.
export const kgToLbs = (kg) => Math.round(kg * 2.2046 * 2) / 2;

// Le vite salvate prima dell'introduzione di `lid` ne ricevono uno stabile dalla data di inizio.
const legacyLid = (from) => (Number.isFinite(Date.parse(from)) ? String(Date.parse(from)) : `x${String(from).replace(/[^A-Za-z0-9]/g, '').slice(0, 40)}`);

// Corde tolte dal banco come doppioni (defaults.id_alias, da catalog_extra.json): gli id già salvati passano al record che resta,
// senza perdere scorta, preferite, vite e schede. Mezze o matassine dello stesso tipo si sommano.
export function remapIds(obj, alias) {
  if (!alias || !Object.keys(alias).length) return obj;
  const m = (id) => (isStr(id) && Object.prototype.hasOwnProperty.call(alias, id) ? alias[id] : id);
  const out = { ...obj };
  if (obj.equipped && typeof obj.equipped === 'object') out.equipped = { ...obj.equipped, id: m(obj.equipped.id) };
  if (Array.isArray(obj.liked)) out.liked = obj.liked.map(m);
  if (Array.isArray(obj.disliked)) out.disliked = obj.disliked.map(m);
  if (Array.isArray(obj.lives)) out.lives = obj.lives.map((l) => (l && typeof l === 'object' ? { ...l, id: m(l.id) } : l));
  if (Array.isArray(obj.fieldTests)) out.fieldTests = obj.fieldTests.map((t) => (t && typeof t === 'object' ? { ...t, mains: m(t.mains), cross: m(t.cross) } : t));
  if (Array.isArray(obj.stock)) {
    const st = [];
    for (const x of obj.stock) {
      if (!x || typeof x !== 'object') { st.push(x); continue; }
      const id = m(x.id), i = st.findIndex((y) => y && y.id === id && y.size === x.size);
      if (i >= 0 && isNum(st[i].n) && isNum(x.n)) st[i] = { ...st[i], n: Math.min(99, st[i].n + x.n) }; else st.push({ ...x, id });
    }
    out.stock = st;
  }
  return out;
}

export function sanitizeState(raw, defaults, knownIds) {
  const warnings = [], known = new Set(knownIds), base = defaultState(defaults);
  if (raw === null || raw === undefined) return { state: base, warnings };
  let obj = raw;
  if (isStr(raw)) { try { obj = JSON.parse(raw); } catch { obj = null; } }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { state: base, warnings: ['Lo stato salvato non è leggibile: riparto dalle impostazioni iniziali.'] };
  obj = remapIds(obj, defaults && defaults.id_alias);
  const e = obj.equipped;
  let equipped = base.equipped;
  if (e !== undefined) {
    if (e && isStr(e.id) && known.has(e.id) && Array.isArray(e.kg) && e.kg.length === 2 && e.kg.every(isNum) && isDate(e.since)) {
      const kgOk = okKg(e.kg);
      if (!kgOk) warnings.push('La tensione salvata della corda montata non è valida (15–35 kg): ho rimesso quella iniziale.');
      equipped = { id: e.id, kg: kgOk ? [...e.kg] : [...base.equipped.kg], since: e.since, hours0: isNum(e.hours0) && e.hours0 >= 0 && e.hours0 <= 500 ? e.hours0 : 0, ...diaryOf(e.diary) };
    } else warnings.push('La corda montata salvata non esiste più o non è valida: ho ripristinato quella iniziale.');
  }
  const ids = (v, dflt) => (Array.isArray(v) ? uniq(v.filter((x) => isStr(x) && known.has(x))) : dflt);
  const liked = ids(obj.liked, base.liked);
  const disliked = ids(obj.disliked, base.disliked).filter((x) => !liked.includes(x));
  const sessions = (Array.isArray(obj.sessions) ? obj.sessions : []).filter((s) => s && isDocPart(s.ts) && isDate(s.date) && isNum(s.hours) && s.hours > 0 && s.hours <= 24 && isStr(s.life))
    .map((s) => ({ ts: s.ts, date: s.date, hours: s.hours, note: isStr(s.note) ? s.note : '', life: s.life,
      ...(isFeel(s.feel) ? { feel: s.feel } : {}), ...(isStr(s.tag) && s.tag.length <= 30 ? { tag: s.tag } : {}) }));
  const rawLives = Array.isArray(obj.lives) ? obj.lives : [];
  const lives = rawLives.filter((l) => l && isStr(l.id) && isNum(l.hours) && l.hours >= 0 && l.hours <= 500 && isStr(l.from) && isStr(l.to) && okKg(l.kg))
    .map((l) => ({ lid: isDocPart(l.lid) ? l.lid : legacyLid(l.from), id: l.id, kg: [...l.kg], from: l.from, to: l.to, hours: l.hours, reason: !isStr(l.reason) ? 'consumata' : PAST_REASONS.includes(l.reason) ? l.reason : 'cambiata per prova', note: isStr(l.note) ? l.note : '', ...diaryOf(l.diary) }));
  if (lives.length < rawLives.length) warnings.push(`${rawLives.length - lives.length} corda/e finita/e con dati non validi sono state ignorate.`);
  const stock = [];
  for (const x of Array.isArray(obj.stock) ? obj.stock : []) if (okStockItem(x) && known.has(x.id) && !stock.some((y) => y.id === x.id && y.size === x.size)) stock.push({ id: x.id, size: x.size, n: x.n });
  // Prove: schede di campo e collegamenti uscite <-> piano. Campi facoltativi, solo se presenti.
  const fieldTests = sanitizeFields(obj.fieldTests, known);
  const prove = sanitizeProve(obj.prove);
  const hasProve = Object.keys(prove.links).length || prove.received.length;
  const extra = { ...(stock.length ? { stock } : {}), ...(NEXT_GOALS.includes(obj.nextGoal) ? { nextGoal: obj.nextGoal } : {}),
    ...(fieldTests.length ? { fieldTests } : {}), ...(hasProve ? { prove } : {}) };
  return { state: { v: STATE_VERSION, equipped, liked, disliked, sessions, lives, ...extra }, warnings };
}

// ---------- stato <-> documenti db ----------
// Chiavi ordinate: due stati uguali danno lo stesso testo, qualunque sia l'ordine con cui db restituisce i campi.
export const stableJson = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
const byTs = (a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0);
const byFrom = (a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.lid < b.lid ? -1 : a.lid > b.lid ? 1 : 0);
export const sameState = (a, b) => stableJson({ ...a, sessions: [...a.sessions].sort(byTs), lives: [...a.lives].sort(byFrom) }) === stableJson({ ...b, sessions: [...b.sessions].sort(byTs), lives: [...b.lives].sort(byFrom) });

// v6: scorta e domanda vanno nel documento `prefs`, voto e parola delle uscite nei documenti `r-<ts>`.
// Una pagina v5 ancora aperta altrove legge e riscrive solo `state`, `s-*` e `l-*`: così non cancella i dati v6.
export function splitState(state) {
  const sessions = {}, lives = {}, rates = {};
  for (const s of state.sessions) {
    const { feel, tag, ...base } = s;
    sessions[`s-${s.ts}`] = base;
    if (feel !== undefined || tag !== undefined) rates[`r-${s.ts}`] = { ts: s.ts, ...(feel !== undefined ? { feel } : {}), ...(tag !== undefined ? { tag } : {}) };
  }
  for (const l of state.lives) lives[`l-${l.lid}`] = l;
  const prefs = { ...(state.stock && state.stock.length ? { stock: state.stock } : {}), ...(state.nextGoal ? { nextGoal: state.nextGoal } : {}) };
  // Prove (dalla v6.4): schede `f-<fid>` e documento `x-prove` (collegamenti e ordini ricevuti). Le pagine più vecchie non li leggono e non li cancellano.
  const fields = {};
  for (const t of state.fieldTests || []) fields[`f-${t.fid}`] = t;
  const p = state.prove || {};
  const prove = (p.links && Object.keys(p.links).length) || (p.received && p.received.length) ? { links: p.links || {}, received: p.received || [] } : {};
  return { core: { v: STATE_VERSION, equipped: state.equipped, liked: state.liked, disliked: state.disliked }, sessions, lives, prefs, rates, fields, prove };
}

// Stato grezzo da passare a sanitizeState. Se il documento `state` è ancora quello v1 (con gli array), li unisce agli elementi.
export function joinState(core, sessions, lives, prefs = null, rates = {}, fields = {}, prove = null) {
  const old = (k) => (core && Array.isArray(core[k]) ? core[k] : []);
  const merge = (legacy, items, key) => { const seen = new Set(Object.values(items).map((x) => x[key])); return [...legacy.filter((x) => x && !seen.has(x[key])), ...Object.values(items)]; };
  const { sessions: _s, lives: _l, ...rest } = core || {};
  const rateOf = Object.fromEntries(Object.values(rates || {}).filter((r) => r && isStr(r.ts)).map((r) => [r.ts, r]));
  const withRates = merge(old('sessions'), sessions, 'ts').map((x) => { const r = x && rateOf[x.ts]; return r ? { ...x, ...(r.feel !== undefined ? { feel: r.feel } : {}), ...(r.tag !== undefined ? { tag: r.tag } : {}) } : x; });
  const p = prefs && typeof prefs === 'object' ? prefs : {};
  return { ...rest, ...(p.stock !== undefined ? { stock: p.stock } : {}), ...(p.nextGoal !== undefined ? { nextGoal: p.nextGoal } : {}),
    sessions: withRates.sort(byTs), lives: merge(old('lives'), lives, 'from').sort(byFrom),
    ...(fields && Object.keys(fields).length ? { fieldTests: Object.values(fields) } : {}), ...(prove && typeof prove === 'object' && Object.keys(prove).length ? { prove } : {}) };
}

// ---------- diario: prove e verdetto ----------
// Cambia il diario della montata ('current') o di una vita chiusa (lid); una vita sconosciuta non cambia nulla.
export function updateDiary(state, target, fn) {
  if (target === 'current') return { ...state, equipped: { ...state.equipped, diary: fn(state.equipped.diary || emptyDiary()) } };
  if (!state.lives.some((l) => l.lid === target)) return state;
  return { ...state, lives: state.lives.map((l) => (l.lid === target ? { ...l, diary: fn(l.diary || emptyDiary()) } : l)) };
}

// Le prove dell'utente: la montata per prima, poi le corde finite dalla più recente.
export function trialsOf(state) {
  const cur = { lid: 'current', id: state.equipped.id, kg: state.equipped.kg, from: state.equipped.since, to: '', hours: equippedHours(state), reason: '', diary: state.equipped.diary };
  const past = [...state.lives].sort(byFrom).reverse().map((l) => ({ lid: l.lid, id: l.id, kg: l.kg, from: l.from, to: l.to, hours: l.hours, reason: l.reason, diary: l.diary }));
  return [cur, ...past];
}

// «Ricomprerei»: sì -> preferita, no -> non gradita; forse e nessun verdetto non cambiano nulla. I voti per categoria non toccano mai le preferite.
export function applyVerdict(state, stringId, verdict) {
  return verdict === 'si' ? setPreference(state, stringId, 'liked') : verdict === 'no' ? setPreference(state, stringId, 'disliked') : state;
}

// Tensione della corda montata (kg verticali/orizzontali), tra 15 e 35 kg; altrimenti non cambia nulla.
export function setEquippedKg(state, kg) {
  const ok = Array.isArray(kg) && kg.length === 2 && kg.every((v) => isNum(v) && v >= 15 && v <= 35);
  return ok ? { ...state, equipped: { ...state.equipped, kg: [...kg] } } : state;
}
