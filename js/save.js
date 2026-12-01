// Saves: autosave (every node), 3 manual slots, endings-seen registry, settings.
// Everything read back from localStorage is untrusted: parsed in try/catch and validated field by field.
import { CHARS, LIGHTS, LOG_MAX, newState, sanitizeName } from './state.js';
import { ENDING_IDS } from './endings.js';

const PREFIX = 'mirror.';
export const SLOT_IDS = ['auto', '1', '2', '3'];
const ID_RE = /^[A-Za-z0-9_\-]{1,64}$/;

/** Storage wrapper: works with localStorage or any {getItem,setItem,removeItem}; never throws. */
export function makeStore(storage) {
  const get = (k) => { try { return storage ? storage.getItem(PREFIX + k) : null; } catch { return null; } };
  const set = (k, v) => { try { storage && storage.setItem(PREFIX + k, v); return true; } catch { return false; } };
  const del = (k) => { try { storage && storage.removeItem(PREFIX + k); } catch { /* ignore */ } };
  const readJSON = (k) => { const raw = get(k); if (raw == null) return null; try { return JSON.parse(raw); } catch { return null; } };
  return { get, set, del, readJSON };
}

const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
const isId = (s) => typeof s === 'string' && ID_RE.test(s);
const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const shortStr = (s, max) => typeof s === 'string' && s.length <= max;

/**
 * Validate a raw (parsed) state object. Returns a clean new state or null.
 * `known` (optional): { nodes: Set|Map of node ids, scenes: [ids], music: [ids], speakers: [ids] } for data-aware checks.
 */
export function validateState(raw, known = {}) {
  if (!isObj(raw) || raw.v !== 1) return null;
  const s = newState();
  const name = sanitizeName(raw.name);
  if (!name) return null;
  s.name = name;
  if (!isId(raw.node)) return null;
  if (known.nodes && !known.nodes.has(raw.node)) return null;
  s.node = raw.node;
  if (!(raw.chapter === '' || isId(raw.chapter))) return null;
  s.chapter = raw.chapter;
  if (raw.ending !== null && !ENDING_IDS.includes(raw.ending)) return null;
  s.ending = raw.ending;

  for (const k of ['trust', 'suspicion']) {
    if (!isObj(raw[k])) return null;
    for (const c of CHARS) { const v = raw[k][c]; if (!isNum(v) || v < 0 || v > 100) return null; s[k][c] = v; }
  }
  if (!isObj(raw.alive)) return null;
  for (const c of CHARS) { if (typeof raw.alive[c] !== 'boolean') return null; s.alive[c] = raw.alive[c]; }

  if (!isObj(raw.flags)) return null;
  const flagKeys = Object.keys(raw.flags);
  if (flagKeys.length > 200) return null;
  for (const k of flagKeys) {
    const v = raw.flags[k];
    if (!isId(k) || k === '__proto__') return null;
    if (!(typeof v === 'boolean' || isNum(v) || (typeof v === 'string' && v.length <= 64))) return null;
    s.flags[k] = v;
  }
  if (!Array.isArray(raw.clues) || raw.clues.length > 12) return null;
  const clues = new Set();
  for (const n of raw.clues) { if (!Number.isInteger(n) || n < 1 || n > 12) return null; clues.add(n); }
  s.clues = [...clues].sort((a, b) => a - b);

  if (!isId(raw.scene) || (known.scenes && !known.scenes.includes(raw.scene))) return null;
  s.scene = raw.scene;
  if (!LIGHTS.includes(raw.lights)) return null;
  s.lights = raw.lights;
  if (!isId(raw.music) || (known.music && raw.music !== 'stop' && !known.music.includes(raw.music))) return null;
  s.music = raw.music;
  if (!Array.isArray(raw.stage) || raw.stage.length > 4 || !raw.stage.every((c) => CHARS.includes(c))) return null;
  s.stage = [...raw.stage];

  if (raw.oxygen !== null) {
    const o = raw.oxygen;
    if (!isObj(o) || !isNum(o.left) || !isNum(o.total) || o.total <= 0 || o.total > 3600 || o.left < 0 || o.left > o.total || !isId(o.expire)) return null;
    if (known.nodes && !known.nodes.has(o.expire)) return null;
    s.oxygen = { left: o.left, total: o.total, expire: o.expire };
  }
  if (!isObj(raw.explore)) return null;
  const exKeys = Object.keys(raw.explore);
  if (exKeys.length > 300) return null;
  for (const k of exKeys) {
    const list = raw.explore[k];
    if (!isId(k) || k === '__proto__' || !Array.isArray(list) || list.length > 20 || !list.every(isId)) return null;
    s.explore[k] = [...new Set(list)];
  }
  if (!(raw.exploreAt === null || isId(raw.exploreAt))) return null;
  if (raw.exploreAt && known.nodes && !known.nodes.has(raw.exploreAt)) return null;
  s.exploreAt = raw.exploreAt;

  if (!Array.isArray(raw.log) || raw.log.length > LOG_MAX) return null;
  for (const e of raw.log) {
    if (!isObj(e) || !isId(e.s) || !shortStr(e.t, 2000) || !(e.x === undefined || isId(e.x))) return null;
    if (known.speakers && e.s !== 'choice' && !known.speakers.includes(e.s)) return null;
    s.log.push(e.x === undefined ? { s: e.s, t: e.t } : { s: e.s, x: e.x, t: e.t });
  }
  return s;
}

/** Saves manager bound to a storage. */
export function makeSaves(storage, known = {}) {
  const store = makeStore(storage);
  return {
    /** slot: 'auto' | '1' | '2' | '3'. meta: { label } shown in the slot list. */
    save(slot, state, meta = {}) {
      if (!SLOT_IDS.includes(slot)) return false;
      const label = typeof meta.label === 'string' ? meta.label.slice(0, 80) : '';
      return store.set('save.' + slot, JSON.stringify({ time: Date.now(), label, state }));
    },
    /** Returns { time, label, state } or null when missing/corrupt. */
    load(slot) {
      if (!SLOT_IDS.includes(slot)) return null;
      const raw = store.readJSON('save.' + slot);
      if (!isObj(raw)) return null;
      const state = validateState(raw.state, known);
      if (!state) return null;
      return { time: isNum(raw.time) ? raw.time : 0, label: shortStr(raw.label, 80) ? raw.label : '', state };
    },
    remove(slot) { if (SLOT_IDS.includes(slot)) store.del('save.' + slot); },
    /** Endings seen: separate registry that survives new games. */
    endingsSeen() {
      const raw = store.readJSON('endings');
      return Array.isArray(raw) ? ENDING_IDS.filter((id) => raw.includes(id)) : [];
    },
    markEnding(id) {
      if (!ENDING_IDS.includes(id)) return this.endingsSeen();
      const seen = new Set(this.endingsSeen()); seen.add(id);
      const list = ENDING_IDS.filter((e) => seen.has(e));
      store.set('endings', JSON.stringify(list));
      return list;
    },
    loadSettings(defaults) {
      const raw = store.readJSON('settings');
      const out = { ...defaults };
      if (!isObj(raw)) return out;
      for (const k of ['master', 'music', 'sfx', 'voice']) if (isNum(raw[k]) && raw[k] >= 0 && raw[k] <= 1) out[k] = raw[k];
      if ([0, 1, 2].includes(raw.textSize)) out.textSize = raw.textSize;
      if ([0, 1, 2, 3].includes(raw.textSpeed)) out.textSpeed = raw.textSpeed;
      return out;
    },
    saveSettings(s) { store.set('settings', JSON.stringify(s)); },
  };
}
