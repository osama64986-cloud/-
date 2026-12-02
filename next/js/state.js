// GameState: the whole mutable game state. Plain JSON so it can be saved and cloned.
// Pure module (no DOM) so node tests can import it.

export const CHARS = ['layla', 'karim', 'hashim', 'yusuf'];
export const LIGHTS = ['normal', 'alarm', 'dark', 'flicker'];
export const TRUST_START = 50;
export const SUSPICION_START = 0;
export const LOG_MAX = 150;
export const NAME_MAX = 16;
export const DEFAULT_NAME = 'آدم';

const perChar = (v) => Object.fromEntries(CHARS.map((c) => [c, v]));

/** Fresh state for a new game. */
export function newState(name = DEFAULT_NAME) {
  return {
    v: 1,
    name: sanitizeName(name) || DEFAULT_NAME,
    chapter: '',          // current chapter id (stays set inside endings)
    ending: null,         // ending id while an ending plays
    node: '',             // current node id (effects of this node are already applied)
    trust: perChar(TRUST_START),
    suspicion: perChar(SUSPICION_START),
    alive: perChar(true),
    flags: {},
    clues: [],            // sorted list of found clue ids (1..12)
    scene: 'black',
    lights: 'normal',
    music: 'stop',
    stage: [],
    oxygen: null,         // { left: seconds, total: seconds, expire: nodeId }
    explore: {},          // exploreNodeId -> [obj ids visited]
    exploreAt: null,      // most recent explore node (target of `back`)
    log: [],              // [{ s: speaker id, x: expr, t: text }]  (choices: s = 'choice')
  };
}

/**
 * Sanitize a player name: drop control chars and bidi overrides, collapse spaces,
 * cut to NAME_MAX code points. The result is still only ever shown with textContent.
 */
export function sanitizeName(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069\u200B\u2028\u2029\uFEFF]/gu, '')
    .replace(/[<>{}]/g, '')   // keep the {name} placeholder and markup-looking text out
    .replace(/\s+/gu, ' ')
    .trim();
  return [...cleaned].slice(0, NAME_MAX).join('').trim();
}

/** Deep copy (state is plain JSON). */
export const cloneState = (s) => JSON.parse(JSON.stringify(s));

export function addLog(state, entry) {
  state.log.push(entry);
  if (state.log.length > LOG_MAX) state.log.splice(0, state.log.length - LOG_MAX);
}

export const clamp100 = (n) => Math.max(0, Math.min(100, Math.round(n)));

export function avgTrust(state) {
  return CHARS.reduce((a, c) => a + state.trust[c], 0) / CHARS.length;
}
