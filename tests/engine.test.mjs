// node --test tests/   — GameState, conditions, effects, EndingResolver, dialogue transitions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, sanitizeName, avgTrust, addLog, LOG_MAX, NAME_MAX } from '../js/state.js';
import { getVar, evalCond, applyEffects } from '../js/conditions.js';
import { resolveEnding, forcedCopy, canConvince, ENDING_IDS } from '../js/endings.js';
import { enterNode, transition, choicesView, exploreView, actionsFor, fillName } from '../js/dialogue.js';
import { loadData, simulate } from './sim.mjs';

const data = loadData('tests/fixtures');

test('GameState: fresh state', () => {
  const s = newState('ليلى');
  assert.equal(s.name, 'ليلى');
  for (const c of ['layla', 'karim', 'hashim', 'yusuf']) {
    assert.equal(s.trust[c], 50); assert.equal(s.suspicion[c], 0); assert.equal(s.alive[c], true);
  }
  assert.deepEqual(s.clues, []);
  assert.equal(s.oxygen, null);
  assert.equal(avgTrust(s), 50);
  assert.equal(newState('').name, 'آدم');
});

test('GameState: name sanitizing', () => {
  assert.equal(sanitizeName('  سـارة  '), 'سـارة');
  assert.equal(sanitizeName('a\u0000b‮c\n d'), 'abc d');
  assert.equal(sanitizeName('"><img src=x onerror=alert(1)>'), '"img src=x onerr');
  assert.equal([...sanitizeName('ح'.repeat(40))].length, NAME_MAX);
  assert.equal(sanitizeName('{name}'), 'name');
  assert.equal(sanitizeName(42), '');
});

test('GameState: log is capped', () => {
  const s = newState();
  for (let i = 0; i < LOG_MAX + 30; i++) addLog(s, { s: 'narrator', t: 'x' + i });
  assert.equal(s.log.length, LOG_MAX);
  assert.equal(s.log.at(-1).t, 'x' + (LOG_MAX + 29));
});

test('conditions: variables and operators', () => {
  const s = newState();
  s.trust.layla = 70; s.flags.first_ally = 'karim'; s.clues = [1, 4]; s.alive.karim = false; s.chapter = 'ch3';
  assert.equal(getVar(s, 'trust.layla'), 70);
  assert.equal(getVar(s, 'flags.missing'), false);
  assert.equal(getVar(s, 'clues'), 2);
  assert.equal(getVar(s, 'clue.4'), true);
  assert.equal(getVar(s, 'clue.5'), false);
  assert.equal(getVar(s, 'alive.karim'), false);
  assert.equal(getVar(s, 'chapter'), 'ch3');
  assert.equal(getVar(s, 'trust.nobody'), undefined);
  assert.equal(getVar(s, 'flags.__proto__'), false);
  const c = (v, op, value) => evalCond({ var: v, op, value }, s);
  assert.ok(c('trust.layla', '>=', 70)); assert.ok(!c('trust.layla', '>', 70)); assert.ok(c('trust.layla', '<=', 70));
  assert.ok(c('trust.layla', '!=', 71)); assert.ok(c('trust.karim', '<', 51)); assert.ok(c('flags.first_ally', '==', 'karim'));
  assert.ok(c('flags.missing', '==', false)); assert.ok(!c('trust.layla', '=~', 70));
  assert.ok(evalCond({ all: [{ var: 'clues', op: '==', value: 2 }, { not: { var: 'alive.karim', op: '==', value: true } }] }, s));
  assert.ok(evalCond({ any: [{ var: 'clues', op: '==', value: 9 }, { var: 'chapter', op: '==', value: 'ch3' }] }, s));
  assert.ok(!evalCond({ any: [] }, s));
  assert.ok(evalCond(undefined, s));
  assert.ok(!evalCond('nonsense', s));
  s.trust = { layla: 10, karim: 20, hashim: 30, yusuf: 40 };
  assert.equal(getVar(s, 'avg_trust'), 25);
});

test('effects: trust/suspicion clamp, clue, flag, kill, oxygen, fx', () => {
  const s = newState();
  applyEffects(s, [{ do: 'trust', who: 'layla', by: 80 }, { do: 'suspicion', who: 'karim', by: -20 }, { do: 'trust', who: 'nobody', by: 5 }]);
  assert.equal(s.trust.layla, 100);
  assert.equal(s.suspicion.karim, 0);
  let ev = applyEffects(s, [{ do: 'clue', id: 4 }, { do: 'clue', id: 4 }, { do: 'clue', id: 13 }, { do: 'clue', id: 1 }]);
  assert.deepEqual(s.clues, [1, 4]);
  assert.deepEqual(ev.map((e) => e.isNew), [true, false, true]);
  applyEffects(s, [{ do: 'flag', name: 'door_opened', value: true }, { do: 'kill', who: 'karim' }]);
  assert.equal(s.flags.door_opened, true);
  assert.equal(s.alive.karim, false);
  ev = applyEffects(s, [{ do: 'oxygen', seconds: 150, expire: 'c2_090' }, { do: 'fx', name: 'shake' }]);
  assert.deepEqual(s.oxygen, { left: 150, total: 150, expire: 'c2_090' });
  assert.deepEqual(ev.map((e) => e.type), ['oxygen', 'fx']);
  applyEffects(s, [{ do: 'oxygen_stop' }, { do: 'unknown' }, null]);
  assert.equal(s.oxygen, null);
});

test('EndingResolver: every rule', () => {
  const mk = (choice, f = {}) => { const s = newState(); s.flags.final_choice = choice; Object.assign(s.trust, f); return s; };
  assert.equal(resolveEnding(mk('destroy')), 'echo');
  assert.equal(resolveEnding(mk('escape')), 'silence');
  assert.equal(resolveEnding(mk('convince')), 'last_human');
  const ally = mk('ally', { yusuf: 40 });
  assert.equal(resolveEnding(ally), 'guest');
  assert.equal(ally.flags.betrayed, undefined);
  const betray = mk('ally', { yusuf: 39 });
  assert.equal(resolveEnding(betray), 'copy');
  assert.equal(betray.flags.betrayed, true);
  assert.equal(resolveEnding(mk(undefined)), 'silence');
  assert.deepEqual(ENDING_IDS, ['echo', 'guest', 'silence', 'last_human', 'copy']);
});

test('EndingResolver: forced copy before ch6', () => {
  const s = newState();
  s.flags.wrong_vote_death = true;
  s.trust = { layla: 20, karim: 30, hashim: 30, yusuf: 30 };     // avg 27.5
  assert.equal(forcedCopy(s), true);
  s.trust.layla = 50;                                            // avg 35
  assert.equal(forcedCopy(s), false);
  s.trust = { layla: 30, karim: 30, hashim: 30, yusuf: 30 };     // avg exactly 30 -> not < 30
  assert.equal(forcedCopy(s), false);
  s.trust.layla = 0; s.flags.wrong_vote_death = false;
  assert.equal(forcedCopy(s), false);
});

test('EndingResolver: convince unlock condition', () => {
  const s = newState();
  s.clues = [...Array(12).keys()].map((i) => i + 1);
  s.trust.layla = 70; s.trust.hashim = 60; s.flags.read_all_logs = true;
  assert.equal(canConvince(s), true);
  for (const breakIt of [(x) => x.clues.pop(), (x) => { x.alive.layla = false; }, (x) => { x.alive.hashim = false; },
    (x) => { x.trust.layla = 69; }, (x) => { x.trust.hashim = 59; }, (x) => { x.flags.read_all_logs = false; }]) {
    const t = JSON.parse(JSON.stringify(s)); breakIt(t); assert.equal(canConvince(t), false);
  }
});

/** Walk the fixture with a scripted list of actions; returns the final transition. */
function play(state, actions) {
  let id = data.chapters.ch1.start;
  let mode = 'fresh';
  const queue = [...actions];
  for (let guard = 0; guard < 500; guard++) {
    const { id: nid } = enterNode(data, state, id, mode);
    const opts = actionsFor(data, state, nid).filter((a) => a.kind !== 'expire');
    let a = opts.length === 1 && opts[0].kind === 'next' ? opts[0] : queue.shift();
    if (!a) throw new Error('script ran out at ' + nid);
    if (typeof a === 'function') a = a(nid, state);
    const r = transition(data, state, nid, a);
    if (r.end || r.stop) return r;
    id = r.to; mode = r.mode || 'fresh';
  }
  throw new Error('too long');
}
const C = (index) => ({ kind: 'choice', index });

test('dialogue: if/else, slip, explore/back, locked choices, timers data', () => {
  const s = newState('سارة');
  let r = enterNode(data, s, 'c1_001');
  assert.equal(s.scene, 'pods'); assert.equal(s.music, 'ambient'); assert.equal(s.chapter, 'ch1');
  assert.equal(fillName('مرحباً {name}', s), 'مرحباً سارة');
  r = transition(data, s, 'c1_003', { kind: 'slip', caught: true });
  assert.equal(r.to, 'c1_004'); assert.deepEqual(s.clues, [1]);
  const view = choicesView(data.nodes.get('c1_006'), s);
  assert.equal(view.length, 3);                       // hidden one removed
  assert.equal(view[2].enabled, false); assert.equal(view[2].hint, 'تحتاج إلى كل الأدلة.');
  assert.throws(() => transition(data, s, 'c1_006', C(2)));
  // explore
  enterNode(data, s, 'c1_010');
  let ex = exploreView(data, s, 'c1_010');
  assert.deepEqual(ex.spots.map((x) => x.obj), ['my_pod', 'wall_panel']);   // pod_seven needs first_ally karim
  assert.equal(ex.exit, null);
  assert.equal(ex.spots[0].name, 'كبسولتي');
  r = transition(data, s, 'c1_010', { kind: 'spot', obj: 'my_pod' });
  enterNode(data, s, r.to);
  r = transition(data, s, r.to, { kind: 'next' });
  assert.deepEqual(r, { to: 'c1_010', mode: 'back', events: [] });
  const before = JSON.stringify(s.clues);
  enterNode(data, s, 'c1_010', 'back');
  assert.equal(JSON.stringify(s.clues), before);
  ex = exploreView(data, s, 'c1_010');
  assert.deepEqual(ex.spots.map((x) => x.obj), ['wall_panel']);              // once: gone
  assert.equal(ex.exit, null);                                               // min_seen 2
  transition(data, s, 'c1_010', { kind: 'spot', obj: 'wall_panel' });
  ex = exploreView(data, s, 'c1_010');
  assert.ok(ex.exit);
  // if/else
  const t = newState();
  assert.equal(enterNode(data, t, 'c1_040').id, 'c1_042');
  t.flags.wrong_vote_death = true;
  assert.equal(enterNode(data, t, 'c1_040').id, 'c1_040');
  // oxygen expiry
  enterNode(data, t, 'c1_020');
  assert.equal(t.oxygen.expire, 'c1_090');
  assert.ok(actionsFor(data, t, 'c1_020').some((a) => a.kind === 'expire'));
  r = transition(data, t, 'c1_020', { kind: 'expire' });
  assert.equal(r.to, 'c1_090'); assert.equal(t.oxygen, null);
});

test('dialogue: full scripted runs reach the expected endings', () => {
  // forced copy: wrong vote + collapsed trust
  let s = newState();
  let r = play(s, [{ kind: 'slip', caught: false }, C(0), { kind: 'spot', obj: 'my_pod' }, { kind: 'spot', obj: 'wall_panel' },
    { kind: 'puzzle', result: 'skip' }, { kind: 'exit' }, C(1), { kind: 'puzzle', result: 'success' }, C(0), C(1)]);
  assert.equal(s.ending, 'copy'); assert.equal(r.end, 'copy'); assert.equal(s.flags.betrayed, undefined); assert.equal(s.chapter, 'ch5');
  // betrayal: ally with low yusuf trust
  s = newState();
  r = play(s, [{ kind: 'slip', caught: false }, C(1), { kind: 'spot', obj: 'my_pod' }, { kind: 'spot', obj: 'wall_panel' },
    { kind: 'puzzle', result: 'skip' }, { kind: 'exit' }, C(1), { kind: 'puzzle', result: 'skip' }, C(2), C(2), C(1)]);
  assert.equal(r.end, 'copy'); assert.equal(s.flags.betrayed, true); assert.equal(s.trust.yusuf, 30);
  // last human
  s = newState();
  r = play(s, [{ kind: 'slip', caught: true }, C(1), { kind: 'spot', obj: 'my_pod' }, { kind: 'spot', obj: 'wall_panel' },
    { kind: 'puzzle', result: 'success' }, { kind: 'spot', obj: 'pod_seven' }, { kind: 'exit' }, C(0), { kind: 'puzzle', result: 'success' },
    C(2), C(0), C(3)]);
  assert.equal(r.end, 'last_human'); assert.equal(s.clues.length, 12);
});

test('simulator: all 5 endings reachable on fixtures', () => {
  const r = simulate(data);
  for (const e of ENDING_IDS) assert.ok(r.found[e], 'unreachable ' + e);
  assert.deepEqual(r.deadEnds, []);
  assert.deepEqual(r.unvisitedNodes, []);
});
