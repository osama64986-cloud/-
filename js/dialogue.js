// Dialogue engine.
// Part 1 (pure, node-testable): game data indexing + node entry + transitions. Also used by tests/sim.mjs.
// Part 2: DialogueRunner, an async loop that drives a "view" (js/ui.js) through those transitions.
import { evalCond, applyEffects, grantClue } from './conditions.js';
import { forcedCopy, resolveEnding, ENDING_IDS, FINAL_CHAPTER } from './endings.js';
import { addLog, LIGHTS } from './state.js';

/* ------------------------------------------------------------------ data */

/**
 * Index all chapters and endings. Node ids are unique across the game, so one map holds them all.
 * raw: { index, chapters: {id: json}, endings, clues, characters, registry, scenes }
 */
export function buildData(raw) {
  const nodes = new Map();
  const home = new Map();          // node id -> { chapter } | { ending }
  const order = raw.index.order.filter((id) => raw.chapters[id]);
  for (const id of order) {
    for (const [nid, n] of Object.entries(raw.chapters[id].nodes || {})) { nodes.set(nid, n); home.set(nid, { chapter: id }); }
  }
  for (const eid of ENDING_IDS) {
    const e = raw.endings?.[eid];
    if (!e) continue;
    for (const [nid, n] of Object.entries(e.nodes || {})) { nodes.set(nid, n); home.set(nid, { ending: eid }); }
  }
  return { ...raw, order, nodes, home };
}

/** Data-aware lookups for save validation. */
export function knownFor(data) {
  return {
    nodes: data.nodes,
    scenes: data.registry.scenes,
    music: Object.keys(data.registry.music),
    speakers: data.registry.speakers,
  };
}

/** Replace {name} with the player's name (plain text; the UI renders it with textContent). */
export const fillName = (text, state) => String(text ?? '').split('{name}').join(state.name);

/* ------------------------------------------------------------ node entry */

/** Follow `if` / `else` until a node whose condition holds. */
export function resolveIf(data, state, id) {
  for (let i = 0; i < 100; i++) {
    const n = data.nodes.get(id);
    if (!n) throw new Error('missing node ' + id);
    if (n.if === undefined || evalCond(n.if, state)) return id;
    id = n.else;
  }
  throw new Error('if/else loop at ' + id);
}

/**
 * Enter a node: resolve its condition, update persistent presentation (scene, lights, music, stage),
 * and (when fresh) apply its effects and log its line.
 * mode: 'fresh' (normal), 'back' (return to an explore node: no if/effects/log), 'load' (restore: state already correct).
 */
export function enterNode(data, state, id, mode = 'fresh') {
  if (mode === 'fresh') id = resolveIf(data, state, id);
  const node = data.nodes.get(id);
  if (!node) throw new Error('missing node ' + id);
  state.node = id;
  const h = data.home.get(id) || {};
  if (h.chapter) { state.chapter = h.chapter; state.ending = null; }
  if (h.ending) state.ending = h.ending;
  let events = [];
  if (mode !== 'load') {
    if (node.scene) state.scene = node.scene;
    if (LIGHTS.includes(node.lights)) state.lights = node.lights;
    if (typeof node.music === 'string') state.music = node.music;
    if (Array.isArray(node.stage)) state.stage = node.stage.slice(0, 4);
  }
  if (node.explore) {
    state.exploreAt = id;
    if (!Array.isArray(state.explore[id])) state.explore[id] = [];
  }
  if (mode === 'fresh') {
    events = applyEffects(state, node.effects);
    if (node.text) addLog(state, { s: node.speaker || 'narrator', x: node.expr || 'neutral', t: fillName(node.text, state) });
  }
  return { id, node, events };
}

/* ---------------------------------------------------------- interactions */

/** Visible choices: hidden when `if` fails without locked_hint; disabled (with hint) when it has one. */
export function choicesView(node, state) {
  return (node.choices || []).map((c, index) => {
    const ok = evalCond(c.if, state);
    if (!ok && !c.locked_hint) return null;
    return { index, text: fillName(c.text, state), enabled: ok, hint: ok ? '' : fillName(c.locked_hint, state) };
  }).filter(Boolean);
}

/** What an explore node offers right now. */
export function exploreView(data, state, id) {
  const node = data.nodes.get(id);
  const x = node.explore;
  const seen = state.explore[id] || [];
  const objs = data.scenes[node.scene || state.scene]?.objects || {};
  const all = (x.spots || []).filter((s) => seen.includes(s.obj) || evalCond(s.if, state));
  const spots = all
    .filter((s) => !(s.once && seen.includes(s.obj)))
    .map((s) => ({ obj: s.obj, name: objs[s.obj]?.name || '', rect: objs[s.obj]?.rect || null, seen: seen.includes(s.obj) }));
  const distinct = new Set(seen.filter((o) => (x.spots || []).some((s) => s.obj === o))).size;
  // min_seen defaults to "all spots"; clamp to what can actually be visited so the player never gets stuck.
  const need = Math.min(Number.isInteger(x.exit?.min_seen) ? x.exit.min_seen : all.length, all.length);
  const exitVisible = !!x.exit && (distinct >= need || spots.every((s) => s.seen));
  return { prompt: fillName(x.prompt, state), spots, exit: exitVisible ? { label: fillName(x.exit.label, state) } : null };
}

/** All actions possible at a node (used by the simulator; the UI offers the same ones). */
export function actionsFor(data, state, id) {
  const node = data.nodes.get(id);
  const out = [];
  if (node.slip) out.push({ kind: 'slip', caught: true }, { kind: 'slip', caught: false });
  else if (node.choices) choicesView(node, state).filter((c) => c.enabled).forEach((c) => out.push({ kind: 'choice', index: c.index }));
  else if (node.puzzle) out.push({ kind: 'puzzle', result: 'success' }, { kind: 'puzzle', result: 'skip' });
  else if (node.explore) {
    const v = exploreView(data, state, id);
    v.spots.forEach((s) => out.push({ kind: 'spot', obj: s.obj }));
    if (v.exit) out.push({ kind: 'exit' });
  } else out.push({ kind: 'next' });
  if (state.oxygen && !node.end) out.push({ kind: 'expire' });
  return out;
}

/**
 * Apply a player action at node `id`. Returns
 * { to, mode?, events, title?: {chapter id} } to continue, or { end: endingId } when the ending screen should show,
 * or { stop: true } when the data leads nowhere.
 */
export function transition(data, state, id, action) {
  const node = data.nodes.get(id);
  const events = [];
  switch (action.kind) {
    case 'expire': {
      const to = state.oxygen?.expire;
      state.oxygen = null;
      events.push({ type: 'oxygen_stop' });
      return to ? { to, events } : { stop: true, events };
    }
    case 'slip': {
      if (action.caught) { const ev = grantClue(state, node.slip.clue); if (ev) events.push(ev); }
      return { to: action.caught ? node.slip.caught : node.slip.missed, events };
    }
    case 'choice': {
      const c = node.choices[action.index];
      if (!c || !evalCond(c.if, state)) throw new Error('choice not available');
      addLog(state, { s: 'choice', t: fillName(c.text, state) });
      events.push(...applyEffects(state, c.effects));
      return { to: c.next, events };
    }
    case 'puzzle':
      return { to: action.result === 'success' ? node.puzzle.success : node.puzzle.skip, events };
    case 'spot': {
      const spot = node.explore.spots.find((s) => s.obj === action.obj);
      const seen = state.explore[id] || (state.explore[id] = []);
      if (!seen.includes(spot.obj)) seen.push(spot.obj);
      return { to: spot.next, events };
    }
    case 'exit':
      state.exploreAt = null;
      return { to: node.explore.exit.next, events };
    default: break;
  }
  // kind 'next': a plain node
  if (node.back) {
    if (state.exploreAt && data.nodes.has(state.exploreAt)) return { to: state.exploreAt, mode: 'back', events };
    if (node.next) return { to: node.next, events };
    return { stop: true, events };
  }
  if (node.next_chapter) {
    const i = data.order.indexOf(state.chapter);
    const nextId = data.order[i + 1];
    if (nextId === FINAL_CHAPTER && forcedCopy(state)) return startEnding(data, state, 'copy', events);
    if (!nextId) return startEnding(data, state, resolveEnding(state), events);
    const ch = data.chapters[nextId];
    state.exploreAt = null;
    return { to: ch.start, events, title: nextId };
  }
  if (node.ending === 'resolve') return startEnding(data, state, resolveEnding(state), events);
  if (node.end) return { end: state.ending || 'copy', events };
  if (node.next) return { to: node.next, events };
  return { stop: true, events };
}

function startEnding(data, state, endingId, events) {
  const e = data.endings?.[endingId];
  if (!e) return { stop: true, events };
  state.ending = endingId;
  state.exploreAt = null;
  return { to: e.start, events };
}

/* ---------------------------------------------------------------- runner */

export const CANCELLED = Symbol('cancelled');

/**
 * Drives the game through a view. The view returns promises (resolving to CANCELLED when cancel() is called):
 *   present(state, node, mode)       scene, lights, music, stage, sfx (sfx only when mode === 'fresh')
 *   event(ev)                        clue toast, fx, oxygen start/stop, kill
 *   say(node, text, {slip})          -> { caught } once the player dismisses the line
 *   choose(choices, timer)           -> index
 *   puzzle(spec)                     -> 'success' | 'skip'
 *   explore(view, nodeId)            -> { obj } | { exit: true }
 *   titleCard(chapterId)             -> void
 *   endingScreen(endingId)           -> void
 *   cancel()                         resolve every pending prompt with CANCELLED
 *   saved(state)                     autosave hook
 */
export class DialogueRunner {
  constructor(data, state, view) {
    this.data = data;
    this.state = state;
    this.view = view;
    this.gen = 0;
    this.running = false;
  }

  /** Start (or jump) the loop at `id`. mode: 'fresh' | 'back' | 'load'. */
  async play(id, mode = 'fresh') {
    const gen = ++this.gen;
    this.view.cancel();
    const live = () => gen === this.gen;
    let guard = 0;
    while (live()) {
      if (++guard > 5000) throw new Error('runaway node loop');
      const { id: nid, node, events } = enterNode(this.data, this.state, id, mode);
      await this.view.present(this.state, node, mode);
      if (!live()) return;
      events.forEach((ev) => this.view.event(ev));
      this.view.saved(this.state);
      const step = await this.interact(nid, node, mode, live);
      if (!live() || !step) return;
      step.events?.forEach((ev) => this.view.event(ev));
      if (step.end) { await this.view.endingScreen(step.end); return; }
      if (step.stop) { console.warn('story stops at', nid); return; }
      if (step.title) { await this.view.titleCard(step.title); if (!live()) return; }
      id = step.to;
      mode = step.mode || 'fresh';
    }
  }

  /** Show the node's text, then ask for its interaction. Returns a transition result, or null if cancelled. */
  async interact(id, node, mode, live) {
    const { data, state, view } = this;
    let slipCaught = false;
    if (node.text && mode !== 'back') {
      const r = await view.say(node, fillName(node.text, state), { slip: node.slip || null });
      if (r === CANCELLED || !live()) return null;
      slipCaught = !!r?.caught;
    }
    let action = { kind: 'next' };
    if (node.slip) action = { kind: 'slip', caught: slipCaught };
    else if (node.choices) {
      const i = await view.choose(choicesView(node, state), node.timer || null);
      if (i === CANCELLED || !live()) return null;
      action = { kind: 'choice', index: i };
    } else if (node.puzzle) {
      const r = await view.puzzle(node.puzzle);
      if (r === CANCELLED || !live()) return null;
      action = { kind: 'puzzle', result: r };
    } else if (node.explore) {
      const r = await view.explore(exploreView(data, state, id), id);
      if (r === CANCELLED || !live()) return null;
      action = r.exit ? { kind: 'exit' } : { kind: 'spot', obj: r.obj };
    }
    return transition(data, state, id, action);
  }

  /** Oxygen ran out: drop whatever is on screen and jump to the expire node. */
  expire() {
    const step = transition(this.data, this.state, this.state.node, { kind: 'expire' });
    step.events.forEach((ev) => this.view.event(ev));
    if (step.to) this.play(step.to).catch((e) => this.view.fatal?.(e));
  }

  stop() { this.gen++; this.view.cancel(); }
}
