// Save round-trip + corrupted/hostile save handling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newState } from '../js/state.js';
import { makeSaves, validateState } from '../js/save.js';
import { knownFor, enterNode } from '../js/dialogue.js';
import { applyEffects } from '../js/conditions.js';
import { loadData } from './sim.mjs';

const data = loadData('tests/fixtures');
const known = knownFor(data);

/** In-memory localStorage stand-in. */
function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

function richState() {
  const s = newState('نور');
  enterNode(data, s, 'c1_001');
  enterNode(data, s, 'c1_010');
  s.explore.c1_010.push('my_pod');
  enterNode(data, s, 'c1_020');
  s.oxygen.left = 13.4;
  applyEffects(s, [{ do: 'clue', id: 2 }, { do: 'flag', name: 'first_ally', value: 'karim' }, { do: 'trust', who: 'layla', by: 7 }, { do: 'kill', who: 'karim' }]);
  return s;
}

test('save: round trip restores exact state', () => {
  const st = memStorage();
  const saves = makeSaves(st, known);
  const s = richState();
  assert.ok(saves.save('2', s, { label: 'الفصل الأول' }));
  const back = saves.load('2');
  assert.deepEqual(back.state, s);
  assert.equal(back.label, 'الفصل الأول');
  assert.equal(back.state.scene, 'oxygen');
  assert.equal(back.state.lights, 'alarm');
  assert.equal(back.state.music, 'oxygen');
  assert.deepEqual(back.state.stage, ['layla', 'hashim']);
  assert.deepEqual(back.state.oxygen, { left: 13.4, total: 25, expire: 'c1_090' });
  assert.deepEqual(back.state.explore, { c1_010: ['my_pod'] });
  assert.ok(back.state.log.length >= 3);
  assert.equal(saves.load('3'), null);
  assert.equal(saves.save('9', s), false);
});

test('save: corrupted and hostile saves are rejected', () => {
  const st = memStorage();
  const saves = makeSaves(st, known);
  const good = JSON.parse(JSON.stringify(richState()));
  const put = (state) => st.setItem('mirror.save.1', JSON.stringify({ time: 1, label: 'x', state }));
  const bad = [
    (s) => { s.v = 2; }, (s) => { s.node = 'nope_404'; }, (s) => { s.node = '<img>'; }, (s) => { s.trust.layla = 101; },
    (s) => { s.trust.layla = '50'; }, (s) => { s.alive.karim = 'no'; }, (s) => { s.clues = [0]; }, (s) => { s.clues = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1]; },
    (s) => { s.scene = 'moon'; }, (s) => { s.lights = 'disco'; }, (s) => { s.music = 'x'; }, (s) => { s.stage = ['evil']; },
    (s) => { s.oxygen = { left: 99, total: 25, expire: 'c1_090' }; }, (s) => { s.oxygen.expire = 'zzz'; }, (s) => { s.flags = []; },
    (s) => { s.flags['bad key'] = 1; }, (s) => { s.flags.x = { a: 1 }; }, (s) => { s.log = [{ s: 'hacker', t: 'x' }]; },
    (s) => { s.log = 'x'; }, (s) => { s.explore = { c1_010: [1] }; }, (s) => { s.name = ''; }, (s) => { s.ending = 'secret'; },
    (s) => { s.exploreAt = 'nope_404'; }, (s) => { delete s.suspicion; },
  ];
  for (const mutate of bad) {
    const s = JSON.parse(JSON.stringify(good));
    mutate(s);
    put(s);
    assert.equal(saves.load('1'), null, 'accepted: ' + mutate.toString());
  }
  for (const raw of ['{', 'null', '[]', '"x"', '{"state":null}', '{"state":{"__proto__":{"v":1}}}']) {
    st.setItem('mirror.save.1', raw);
    assert.equal(saves.load('1'), null, raw);
  }
  // __proto__ pollution through JSON does not leak
  st.setItem('mirror.save.1', JSON.stringify({ state: good }).replace('"flags":{', '"flags":{"__proto__":{"polluted":true},'));
  saves.load('1');
  assert.equal({}.polluted, undefined);
  // a name containing markup survives only as plain sanitized text
  const s = JSON.parse(JSON.stringify(good)); s.name = '"><img src=x onerror=alert(1)>';
  const v = validateState(s, known);
  assert.ok(v && !v.name.includes('<'));
});

test('save: storage that throws never crashes', () => {
  const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('x'); } };
  const saves = makeSaves(boom, known);
  assert.equal(saves.save('auto', newState()), false);
  assert.equal(saves.load('auto'), null);
  assert.deepEqual(saves.endingsSeen(), []);
  saves.remove('1');
  const none = makeSaves(null, known);
  assert.equal(none.load('1'), null);
});

test('save: endings registry and settings', () => {
  const st = memStorage();
  const saves = makeSaves(st, known);
  assert.deepEqual(saves.endingsSeen(), []);
  saves.markEnding('copy'); saves.markEnding('echo'); saves.markEnding('copy'); saves.markEnding('fake');
  assert.deepEqual(saves.endingsSeen(), ['echo', 'copy']);
  st.setItem('mirror.endings', '["echo","<script>",5]');
  assert.deepEqual(saves.endingsSeen(), ['echo']);
  st.setItem('mirror.endings', '{bad');
  assert.deepEqual(saves.endingsSeen(), []);
  const def = { master: 0.8, music: 0.7, sfx: 0.8, voice: 0.7, textSize: 1, textSpeed: 1 };
  st.setItem('mirror.settings', JSON.stringify({ master: 5, music: 0.2, textSize: 9, textSpeed: 3 }));
  assert.deepEqual(saves.loadSettings(def), { ...def, music: 0.2, textSpeed: 3 });
});
