// Node-only graph simulator: proves every ending is reachable using the REAL engine logic
// (js/dialogue.js transitions + conditions + EndingResolver), no DOM.
// Usage: node tests/sim.mjs [dataPath]     (default: data/ when chapters exist, else tests/fixtures)
// Explores choices, explore spots/exit, puzzle success/skip, slips caught/missed and oxygen expiry.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildData, enterNode, actionsFor, transition } from '../js/dialogue.js';
import { newState } from '../js/state.js';
import { ENDING_IDS } from '../js/endings.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Load game data from a folder (registry/scenes always from data/). */
export function loadData(base) {
  const read = (p, fb) => { const f = join(ROOT, p); if (!existsSync(f)) { if (fb !== undefined) return fb; throw new Error('missing ' + p); } return JSON.parse(readFileSync(f, 'utf8')); };
  const index = read(`${base}/chapters/index.json`);
  const chapters = {};
  for (const id of index.order) { const c = read(`${base}/chapters/${id}.json`, null); if (c) chapters[id] = c; }
  return buildData({
    index, chapters,
    endings: read(`${base}/endings.json`, {}), clues: read(`${base}/clues.json`, []), characters: read(`${base}/characters.json`, {}),
    registry: read('data/registry.json'), scenes: read('data/scenes.json'),
  });
}

const clone = (s) => JSON.parse(JSON.stringify(s));
// Everything that can influence future behavior (log and exact oxygen seconds do not).
/** Every condition variable the data (or the EndingResolver) can read. State nobody reads is left out of the dedupe key. */
function readVars(data) {
  const vars = new Set(['flags.final_choice', 'flags.wrong_vote_death', 'flags.betrayed', 'flags.read_all_logs', 'avg_trust', 'alive.layla', 'alive.hashim', 'clues']);
  const walk = (c) => { if (!c || typeof c !== 'object') return; if (c.var) vars.add(c.var); [].concat(c.all || [], c.any || []).forEach(walk); if (c.not) walk(c.not); };
  for (const n of data.nodes.values()) {
    walk(n.if);
    (n.choices || []).forEach((c) => walk(c.if));
    (n.explore?.spots || []).forEach((sp) => walk(sp.if));
  }
  return vars;
}

/** Dedupe key: node + only the state that can still change behavior (exact for flags/suspicion; explore keeps the current room only).
 * bucket > 1 groups trust/suspicion values (coarser search for big stories; found paths are still exact replays). */
function makeKey(data, bucket) {
  const b = (v) => (bucket > 1 ? Math.floor(v / bucket) : v);
  const per = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, b(v)]));
  const vars = readVars(data);
  const flagNames = [...vars].filter((v) => v.startsWith('flags.')).map((v) => v.slice(6)).sort();
  const susp = [...vars].some((v) => v.startsWith('suspicion.'));
  return (id, s) => id + '|' + JSON.stringify([
    per(s.trust), susp ? per(s.suspicion) : 0, s.alive, flagNames.map((f) => s.flags[f]), s.clues,
    s.exploreAt ? [s.exploreAt, [...(s.explore[s.exploreAt] || [])].sort()] : 0,
    s.oxygen && s.oxygen.expire, s.ending, s.chapter,
  ]);
}

function describe(data, id, a) {
  const n = data.nodes.get(id);
  switch (a.kind) {
    case 'choice': return `${id}: اختيار ${a.index + 1} «${n.choices[a.index].text}»`;
    case 'spot': return `${id}: فحص ${a.obj}`;
    case 'exit': return `${id}: خروج`;
    case 'puzzle': return `${id}: لغز ${a.result === 'success' ? 'حُلّ' : 'تُخطّي'}`;
    case 'slip': return `${id}: زلّة ${a.caught ? 'التُقطت' : 'فاتت'}`;
    case 'expire': return `${id}: نفد الأكسجين`;
    default: return null;
  }
}

/** Min-heap on `pri` (lower first). */
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(x) { const a = this.a; a.push(x); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].pri <= a[i].pri) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a; const top = a[0]; const last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l].pri < a[m].pri) m = l; if (r < a.length && a[r].pri < a[m].pri) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
}

/**
 * One search over play states. score(state) = null -> breadth-first; otherwise best-first on the score (higher first),
 * keeping at most `perNode` distinct states per node so big stories stay finite.
 */
function search(data, { maxStates, exclude, bucket, score, perNode }, acc) {
  const first = data.order[0];
  const heap = new Heap();
  let seq = 0;
  heap.push({ pri: 0, st: newState('اختبار'), id: data.chapters[first].start, mode: 'fresh', parent: null, depth: 0 });
  const seen = new Set();
  const perCount = new Map();
  const keyOf = makeKey(data, bucket);
  const pathOf = (item) => { const out = []; for (let x = item; x; x = x.parent) if (x.label) out.push(x.step); return out.reverse(); };
  while (heap.size && seen.size < maxStates) {
    const item = heap.pop();
    const st = clone(item.st);
    let entered;
    try { entered = enterNode(data, st, item.id, item.mode); } catch (e) { acc.deadEnds.add(`${item.id}: ${e.message}`); continue; }
    st.log = [];
    const { id, node: nodeObj } = entered;
    acc.nodesSeen.add(id);
    const key = keyOf(id, st);
    if (seen.has(key)) continue;
    if (perNode) { const c = perCount.get(id) || 0; if (c >= perNode) continue; perCount.set(id, c + 1); }
    seen.add(key);
    const here = item.parent;
    for (const a of actionsFor(data, st, id)) {
      if (exclude.includes(a.kind)) continue;
      // oxygen can run out anywhere in the UI; for reachability it is enough to try it at interactive nodes
      if (a.kind === 'expire' && !(nodeObj.choices || nodeObj.puzzle || nodeObj.explore)) continue;
      const st2 = clone(st);
      let r;
      try { r = transition(data, st2, id, a); } catch (e) { acc.deadEnds.add(`${id}: ${e.message}`); continue; }
      const label = describe(data, id, a);
      const link = { parent: here, label, step: { id, action: a, label } };
      if (r.end) {
        if (!acc.found[r.end]) acc.found[r.end] = pathOf(link);
        if (r.end === 'copy' && st2.flags.betrayed === true && !acc.variants.copy_betrayed) acc.variants.copy_betrayed = pathOf(link);
        if (r.end === 'copy' && st2.flags.betrayed !== true && !acc.variants.copy_forced) acc.variants.copy_forced = pathOf(link);
        continue;
      }
      if (r.stop) { acc.deadEnds.add(id); continue; }
      if (r.to && data.nodes.has(r.to)) acc.nodesSeen.add(r.to);
      const depth = item.depth + 1;
      const pri = score ? -(score(st2) + depth * 0.05) : ++seq;
      heap.push({ pri, st: st2, id: r.to, mode: r.mode || 'fresh', parent: label ? link : here, depth });
    }
  }
  acc.visited += seen.size;
  acc.capped = acc.capped || seen.size >= maxStates;
}

// Objectives for the guided searches (used when exhaustive search is too big for the story).
const OBJECTIVES = [
  (s) => s.clues.length * 12 + s.trust.layla + s.trust.hashim + (s.alive.layla ? 60 : 0) + (s.alive.hashim ? 60 : 0) + (s.flags.read_all_logs === true ? 80 : 0) + s.trust.yusuf * 0.3,
  (s) => s.trust.yusuf * 2 + s.clues.length * 3,
  (s) => -(s.trust.layla + s.trust.karim + s.trust.hashim + s.trust.yusuf) + (s.flags.wrong_vote_death === true ? 200 : 0),
  (s) => -s.trust.yusuf * 2 - s.clues.length,
];

/**
 * Find an example play path to each ending. Small stories: exhaustive breadth-first search.
 * Big stories: then guided best-first searches (exact replays, pruned per node).
 * Returns { found: {ending: [{id, action, label}]}, visited, deadEnds, unvisitedNodes, capped }.
 * exclude: action kinds to skip (the UI playthrough excludes 'expire' to avoid waiting for real oxygen timers).
 */
export function simulate(data, { maxStates = 150000, exclude = [], perNode = 40 } = {}) {
  const acc = { found: {}, variants: {}, nodesSeen: new Set(), deadEnds: new Set(), visited: 0, capped: false };
  const done = () => ENDING_IDS.every((e) => acc.found[e]) && acc.variants.copy_betrayed && acc.variants.copy_forced;
  search(data, { maxStates, exclude, bucket: 1, score: null, perNode: 0 }, acc);
  if (!done() && acc.capped) {
    for (const score of OBJECTIVES) {
      for (const bucket of [1, 10]) {
        search(data, { maxStates, exclude, bucket, score, perNode }, acc);
        if (done()) break;
      }
      if (done()) break;
    }
    // coverage passes: breadth, then seeded random priorities for variety
    search(data, { maxStates, exclude, bucket: 10, score: null, perNode: 8 }, acc);
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let i = 0; i < 3; i++) search(data, { maxStates: maxStates / 3, exclude, bucket: 10, score: () => rnd() * 1000, perNode: 12 }, acc);
  }
  const unvisitedNodes = [...data.nodes.keys()].filter((id) => !acc.nodesSeen.has(id));
  return { found: acc.found, variants: acc.variants, visited: acc.visited, deadEnds: [...acc.deadEnds], unvisitedNodes, capped: acc.capped };
}

// CLI
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2] || (existsSync(join(ROOT, 'data/chapters/ch1.json')) ? 'data' : 'tests/fixtures');
  const data = loadData(base);
  console.log(`البيانات: ${base} — ${data.nodes.size} عقدة`);
  const t = Date.now();
  const r = simulate(data);
  console.log(`حالات مفحوصة: ${r.visited}${r.capped ? ' (وصل الحد الأقصى)' : ''} في ${((Date.now() - t) / 1000).toFixed(1)} ث`);
  for (const e of ENDING_IDS) {
    if (r.found[e]) {
      console.log(`\nREACHABLE ${e} (${r.found[e].length} قرار):`);
      r.found[e].forEach((s) => console.log('   ' + s.label));
    } else console.log(`\nUNREACHABLE ${e}`);
  }
  for (const v of ['copy_forced', 'copy_betrayed']) {
    if (r.variants[v]) { console.log(`\nREACHABLE ${v} (${r.variants[v].length} قرار), آخر القرارات:`); r.variants[v].slice(-3).forEach((s) => console.log('   ' + s.label)); }
    else console.log(`\nWARN ${v} not found`);
  }
  if (r.deadEnds.length) console.log('\nDEAD ENDS:', r.deadEnds.join(', '));
  if (r.unvisitedNodes.length) console.log('\nNEVER VISITED:', r.unvisitedNodes.slice(0, 50).join(', '));
  const ok = ENDING_IDS.every((e) => r.found[e]);
  console.log(ok ? '\nSIM OK: all 5 endings reachable' : '\nSIM FAIL');
  process.exit(ok ? 0 : 1);
}
