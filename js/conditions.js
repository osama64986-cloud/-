// Condition evaluator + effect applier (SPEC §5, §6). Pure: no DOM, node-testable.
import { CHARS, clamp100, avgTrust } from './state.js';

/** Read a condition variable from the state. Unknown vars read as undefined. */
export function getVar(state, name) {
  if (typeof name !== 'string') return undefined;
  const dot = name.indexOf('.');
  const head = dot < 0 ? name : name.slice(0, dot);
  const rest = dot < 0 ? '' : name.slice(dot + 1);
  switch (head) {
    case 'trust': case 'suspicion':
      return CHARS.includes(rest) ? state[head][rest] : undefined;
    case 'alive':
      return CHARS.includes(rest) ? state.alive[rest] === true : undefined;
    case 'flags':
      // missing flag = false
      return Object.prototype.hasOwnProperty.call(state.flags, rest) ? state.flags[rest] : false;
    case 'clues': return state.clues.length;
    case 'clue': return state.clues.includes(Number(rest));
    case 'avg_trust': return avgTrust(state);
    case 'chapter': return state.chapter;
    default: return undefined;
  }
}

function compare(a, op, b) {
  switch (op) {
    case '==': return a === b;
    case '!=': return a !== b;
    case '>=': return a >= b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '<': return a < b;
    default: return false;
  }
}

/** Evaluate a condition object. A missing condition is true; malformed ones are false. */
export function evalCond(cond, state) {
  if (cond === undefined || cond === null) return true;
  if (typeof cond !== 'object') return false;
  if (Array.isArray(cond.all)) return cond.all.every((c) => evalCond(c, state));
  if (Array.isArray(cond.any)) return cond.any.some((c) => evalCond(c, state));
  if ('not' in cond) return !evalCond(cond.not, state);
  return compare(getVar(state, cond.var), cond.op, cond.value);
}

/**
 * Apply a list of effects to the state. Returns "events" for the UI/runner to react to:
 * { type: 'clue', id, isNew } | { type: 'oxygen', seconds, expire } | { type: 'oxygen_stop' } | { type: 'fx', name } | { type: 'kill', who }
 */
export function applyEffects(state, effects) {
  const events = [];
  if (!Array.isArray(effects)) return events;
  for (const e of effects) {
    if (!e || typeof e !== 'object') continue;
    switch (e.do) {
      case 'trust': case 'suspicion':
        if (CHARS.includes(e.who) && typeof e.by === 'number') state[e.do][e.who] = clamp100(state[e.do][e.who] + e.by);
        break;
      case 'clue': {
        const ev = grantClue(state, e.id);
        if (ev) events.push(ev);
        break;
      }
      case 'flag':
        if (typeof e.name === 'string' && e.name) state.flags[e.name] = e.value;
        break;
      case 'kill':
        if (CHARS.includes(e.who)) { state.alive[e.who] = false; events.push({ type: 'kill', who: e.who }); }
        break;
      case 'oxygen':
        if (e.seconds > 0) {
          state.oxygen = { left: e.seconds, total: e.seconds, expire: e.expire };
          events.push({ type: 'oxygen', seconds: e.seconds, expire: e.expire });
        }
        break;
      case 'oxygen_stop':
        state.oxygen = null;
        events.push({ type: 'oxygen_stop' });
        break;
      case 'fx':
        events.push({ type: 'fx', name: e.name });
        break;
      default: break;
    }
  }
  return events;
}

/** Add a clue id (1..12) to the state. Returns an event, or null for an invalid id. */
export function grantClue(state, id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1 || n > 12) return null;
  const isNew = !state.clues.includes(n);
  if (isNew) { state.clues.push(n); state.clues.sort((a, b) => a - b); }
  return { type: 'clue', id: n, isNew };
}
