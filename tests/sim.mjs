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
const keyOf = (id, s) => id + '|' + JSON.stringify([s.trust, s.suspicion, s.alive, s.flags, s.clues, s.explore, s.exploreAt, s.oxygen && s.oxygen.expire, s.ending, s.chapter]);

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

/**
 * Breadth-first search over play states. Returns { found: {ending: [steps]}, visited, deadEnds, unvisitedNodes, capped }.
 */
export function simulate(data, { maxStates = 400000 } = {}) {
  const first = data.order[0];
  const s0 = newState('اختبار');
  const queue = [{ st: s0, id: data.chapters[first].start, mode: 'fresh', parent: null, label: null }];
  const seen = new Set();
  const nodesSeen = new Set();
  const found = {};
  const deadEnds = new Set();
  let head = 0;
  const pathOf = (item) => { const out = []; for (let x = item; x; x = x.parent) if (x.label) out.push(x.label); return out.reverse(); };
  while (head < queue.length && seen.size < maxStates) {
    const item = queue[head];
    queue[head++] = undefined;            // let finished items be collected (parents keep what paths need)
    const st = clone(item.st);
    let entered;
    try { entered = enterNode(data, st, item.id, item.mode); } catch (e) { deadEnds.add(`${item.id}: ${e.message}`); continue; }
    st.log = [];
    const { id } = entered;
    nodesSeen.add(id);
    const key = keyOf(id, st);
    if (seen.has(key)) continue;
    seen.add(key);
    const here = { parent: item.parent, label: item.label };
    for (const a of actionsFor(data, st, id)) {
      const st2 = clone(st);
      let r;
      try { r = transition(data, st2, id, a); } catch (e) { deadEnds.add(`${id}: ${e.message}`); continue; }
      const label = describe(data, id, a);
      const node = { parent: here, label };
      if (r.end) {
        if (!found[r.end]) found[r.end] = pathOf(node);
        continue;
      }
      if (r.stop) { deadEnds.add(id); continue; }
      if (r.to && data.nodes.has(r.to)) nodesSeen.add(r.to);
      queue.push({ st: st2, id: r.to, mode: r.mode || 'fresh', parent: label ? node : here, label: null });
    }
  }
  const unvisitedNodes = [...data.nodes.keys()].filter((id) => !nodesSeen.has(id));
  return { found, visited: seen.size, deadEnds: [...deadEnds], unvisitedNodes, capped: seen.size >= maxStates };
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
      r.found[e].forEach((s) => console.log('   ' + s));
    } else console.log(`\nUNREACHABLE ${e}`);
  }
  if (r.deadEnds.length) console.log('\nDEAD ENDS:', r.deadEnds.join(', '));
  if (r.unvisitedNodes.length) console.log('\nNEVER VISITED:', r.unvisitedNodes.slice(0, 50).join(', '));
  const ok = ENDING_IDS.every((e) => r.found[e]);
  console.log(ok ? '\nSIM OK: all 5 endings reachable' : '\nSIM FAIL');
  process.exit(ok ? 0 : 1);
}
