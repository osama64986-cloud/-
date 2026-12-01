// EndingResolver (SPEC §10), implemented literally. Pure, node-testable.
import { getVar } from './conditions.js';

export const ENDING_IDS = ['echo', 'guest', 'silence', 'last_human', 'copy'];
export const FINAL_CHAPTER = 'ch6';

/** Rule 1: checked on `next_chapter` from ch5 (i.e. before entering ch6). */
export function forcedCopy(state) {
  return state.flags.wrong_vote_death === true && getVar(state, 'avg_trust') < 30;
}

/** The exact unlock condition of the "convince" choice (rule 5), for tests and the simulator. */
export function canConvince(state) {
  return getVar(state, 'clues') === 12 && state.alive.layla === true && state.alive.hashim === true
    && state.trust.layla >= 70 && state.trust.hashim >= 60 && state.flags.read_all_logs === true;
}

/**
 * Rules 2–5. Returns the ending id and may set flags.betrayed (rule 3).
 * An unknown/missing final_choice falls back to 'silence' (see DECISIONS.md).
 */
export function resolveEnding(state) {
  switch (state.flags.final_choice) {
    case 'destroy': return 'echo';
    case 'ally':
      if (state.trust.yusuf >= 40) return 'guest';
      state.flags.betrayed = true;
      return 'copy';
    case 'escape': return 'silence';
    case 'convince': return 'last_human';
    default: return 'silence';
  }
}
