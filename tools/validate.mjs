// Validates all game data against SPEC.md. Usage: node tools/validate.mjs [--partial]
// --partial: do not fail on missing chapter/ending files (useful while writing).
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const partial = process.argv.includes('--partial');
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const load = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

const reg = load('data/registry.json');
const scenes = load('data/scenes.json');
const index = load('data/chapters/index.json');
const MUSIC = new Set([...Object.keys(reg.music), 'stop']);
const SFX = new Set(Object.keys(reg.sfx));
const CHARS = new Set(reg.characters);
const OPS = new Set(['==', '!=', '>=', '<=', '>', '<']);
const ENDINGS = ['echo', 'guest', 'silence', 'last_human', 'copy'];
const NODE_KEYS = new Set(['if', 'else', 'scene', 'lights', 'music', 'sfx', 'stage', 'effects', 'speaker', 'expr', 'text',
  'next', 'choices', 'timer', 'puzzle', 'explore', 'back', 'slip', 'next_chapter', 'ending', 'end', '_comment']);

const allIds = new Map();      // id -> file
const cluesGranted = new Set();
const flagsSet = new Set();
let killSeen = false;

function checkCond(c, where) {
  if (!c || typeof c !== 'object') return err(`${where}: condition must be an object`);
  if ('all' in c || 'any' in c) {
    const arr = c.all ?? c.any;
    if (!Array.isArray(arr) || !arr.length) return err(`${where}: all/any needs a non-empty array`);
    return arr.forEach((x, i) => checkCond(x, `${where}[${i}]`));
  }
  if ('not' in c) return checkCond(c.not, `${where}.not`);
  if (typeof c.var !== 'string') return err(`${where}: condition needs var`);
  if (!OPS.has(c.op)) err(`${where}: bad op ${c.op}`);
  if (!('value' in c)) err(`${where}: condition needs value`);
  const [head, rest] = c.var.split(/\.(.*)/s);
  if (['trust', 'suspicion', 'alive'].includes(head)) { if (!CHARS.has(rest)) err(`${where}: unknown character in ${c.var}`); }
  else if (head === 'flags') { if (!rest) err(`${where}: empty flag name`); }
  else if (head === 'clue') { const n = +rest; if (!(n >= 1 && n <= 12)) err(`${where}: bad clue ${c.var}`); }
  else if (!['clues', 'avg_trust', 'chapter'].includes(c.var)) err(`${where}: unknown var ${c.var}`);
}

function checkEffects(list, where, ctx) {
  if (!Array.isArray(list)) return err(`${where}: effects must be an array`);
  list.forEach((e, i) => {
    const w = `${where}.effects[${i}]`;
    switch (e?.do) {
      case 'trust': case 'suspicion':
        if (!CHARS.has(e.who)) err(`${w}: bad who`);
        if (typeof e.by !== 'number') err(`${w}: by must be a number`);
        break;
      case 'clue':
        if (!(e.id >= 1 && e.id <= 12)) err(`${w}: clue id 1..12`); else cluesGranted.add(e.id);
        break;
      case 'flag':
        if (typeof e.name !== 'string') err(`${w}: flag needs name`);
        if (!('value' in e)) err(`${w}: flag needs value`);
        flagsSet.add(e.name);
        break;
      case 'kill': if (!CHARS.has(e.who)) err(`${w}: bad who`); killSeen = true; break;
      case 'oxygen':
        if (!(e.seconds > 0)) err(`${w}: oxygen seconds`);
        ctx.refs.push([e.expire, w + '.expire']);
        break;
      case 'oxygen_stop': break;
      case 'fx': if (!reg.fx.includes(e.name)) err(`${w}: bad fx ${e.name}`); break;
      default: err(`${w}: unknown effect ${e?.do}`);
    }
  });
}

function checkText(t, where) {
  if (typeof t !== 'string' || !t.trim()) return err(`${where}: empty text`);
  const stripped = t.replace(/\{name\}/g, '');
  if (/[A-Za-z]/.test(stripped)) err(`${where}: Latin letters in player-visible text: ${t.slice(0, 60)}`);
  if (/\{(?!name\})/.test(t)) err(`${where}: unknown placeholder`);
}

function checkFile(file, nodes, start, opts = {}) {
  const ctx = { refs: [] };
  if (!nodes || typeof nodes !== 'object') return err(`${file}: nodes missing`);
  if (!nodes[start]) err(`${file}: start node ${start} missing`);
  for (const [id, n] of Object.entries(nodes)) {
    const w = `${file}:${id}`;
    if (allIds.has(id)) err(`${w}: duplicate id (also in ${allIds.get(id)})`);
    allIds.set(id, file);
    for (const k of Object.keys(n)) if (!NODE_KEYS.has(k)) err(`${w}: unknown field ${k}`);
    if (n.if !== undefined) { checkCond(n.if, w + '.if'); ctx.refs.push([n.else, w + '.else']); }
    if (n.scene !== undefined && !reg.scenes.includes(n.scene)) err(`${w}: bad scene ${n.scene}`);
    if (n.lights !== undefined && !reg.lights.includes(n.lights)) err(`${w}: bad lights`);
    if (n.music !== undefined && !MUSIC.has(n.music)) err(`${w}: bad music ${n.music}`);
    if (n.sfx !== undefined) [].concat(n.sfx).forEach((s) => { if (!SFX.has(s)) err(`${w}: bad sfx ${s}`); });
    if (n.stage !== undefined) { if (!Array.isArray(n.stage)) err(`${w}: stage array`); else n.stage.forEach((c) => { if (!CHARS.has(c)) err(`${w}: bad stage char ${c}`); }); }
    if (n.effects) checkEffects(n.effects, w, ctx);
    if (n.speaker !== undefined && !reg.speakers.includes(n.speaker)) err(`${w}: bad speaker ${n.speaker}`);
    if (n.expr !== undefined && !reg.expressions.includes(n.expr)) err(`${w}: bad expr ${n.expr}`);
    if (n.text !== undefined) { checkText(n.text, w); if (!n.speaker) err(`${w}: text without speaker`); }
    let leads = false;
    if (n.next) { ctx.refs.push([n.next, w + '.next']); leads = true; }
    if (n.choices) {
      leads = true;
      if (!Array.isArray(n.choices) || n.choices.length < 1 || n.choices.length > 4) err(`${w}: 1..4 choices`);
      else n.choices.forEach((c, i) => {
        const cw = `${w}.choices[${i}]`;
        checkText(c.text, cw);
        ctx.refs.push([c.next, cw + '.next']);
        if (c.if) checkCond(c.if, cw + '.if');
        if (c.locked_hint !== undefined) checkText(c.locked_hint, cw + '.locked_hint');
        if (c.effects) checkEffects(c.effects, cw, ctx);
      });
      if (n.timer) {
        if (!(n.timer.seconds > 0)) err(`${w}: timer.seconds`);
        if (!(n.timer.default >= 0 && n.timer.default < n.choices.length)) err(`${w}: timer.default out of range`);
        const d = n.choices[n.timer.default];
        if (d && d.if) err(`${w}: timer default choice must be unconditional`);
      }
    } else if (n.timer) err(`${w}: timer without choices`);
    if (n.puzzle) {
      leads = true;
      const p = n.puzzle;
      if (!['code', 'wires', 'order'].includes(p.type)) err(`${w}: bad puzzle type`);
      if (p.type === 'code' && !/^[0-9]{3,6}$/.test(String(p.answer))) err(`${w}: code answer 3..6 digits`);
      if (p.type === 'wires' && !(p.pairs >= 3 && p.pairs <= 6)) err(`${w}: wires pairs 3..6`);
      if (p.type === 'order') { if (!Array.isArray(p.items) || p.items.length < 3 || p.items.length > 6) err(`${w}: order items 3..6`); else p.items.forEach((t, i) => checkText(t, `${w}.items[${i}]`)); }
      checkText(p.prompt, w + '.puzzle.prompt');
      if (p.hint !== undefined) checkText(p.hint, w + '.puzzle.hint');
      ctx.refs.push([p.success, w + '.success'], [p.skip, w + '.skip']);
    }
    if (n.explore) {
      leads = true;
      const x = n.explore;
      if (!n.scene) err(`${w}: explore nodes must set scene explicitly`);
      const objs = scenes[n.scene]?.objects ?? {};
      checkText(x.prompt, w + '.explore.prompt');
      if (!Array.isArray(x.spots) || !x.spots.length) err(`${w}: explore.spots`);
      else x.spots.forEach((s, i) => {
        if (!objs[s.obj]) err(`${w}: spot obj ${s.obj} not in scene ${n.scene}`);
        ctx.refs.push([s.next, `${w}.spots[${i}]`]);
        if (s.if) checkCond(s.if, `${w}.spots[${i}].if`);
      });
      if (!x.exit) err(`${w}: explore.exit missing`);
      else { checkText(x.exit.label, w + '.exit.label'); ctx.refs.push([x.exit.next, w + '.exit']); }
    }
    if (n.slip) {
      if (n.speaker !== 'yusuf') err(`${w}: slip only on yusuf lines`);
      if (!(n.slip.clue >= 1 && n.slip.clue <= 12)) err(`${w}: slip clue`); else cluesGranted.add(n.slip.clue);
      if (!(n.slip.window > 0)) err(`${w}: slip window`);
      ctx.refs.push([n.slip.caught, w + '.caught'], [n.slip.missed, w + '.missed']);
      leads = true;
    }
    if (n.back) leads = true;
    if (n.next_chapter) { leads = true; if (opts.ending) err(`${w}: next_chapter inside an ending`); }
    if (n.ending !== undefined) { leads = true; if (n.ending !== 'resolve') err(`${w}: ending must be "resolve"`); }
    if (n.end) { leads = true; if (!opts.ending) err(`${w}: end only inside endings`); }
    if (n.if !== undefined) leads = true;
    if (!leads) err(`${w}: dead end (no next/choices/puzzle/explore/back/slip/next_chapter/ending/end)`);
  }
  for (const [ref, w] of ctx.refs) {
    if (typeof ref !== 'string') err(`${w}: missing target`);
    else if (!nodes[ref]) err(`${w}: target ${ref} not in ${file}`);
  }
  // reachability
  const seen = new Set();
  const stack = [start];
  const edges = (n) => {
    const out = [n.next, n.else];
    (n.choices || []).forEach((c) => out.push(c.next));
    if (n.puzzle) out.push(n.puzzle.success, n.puzzle.skip);
    if (n.explore) { n.explore.spots?.forEach((s) => out.push(s.next)); out.push(n.explore.exit?.next); }
    if (n.slip) out.push(n.slip.caught, n.slip.missed);
    (n.effects || []).forEach((e) => e.do === 'oxygen' && out.push(e.expire));
    (n.choices || []).forEach((c) => (c.effects || []).forEach((e) => e.do === 'oxygen' && out.push(e.expire)));
    return out.filter(Boolean);
  };
  while (stack.length) { const id = stack.pop(); if (seen.has(id) || !nodes[id]) continue; seen.add(id); edges(nodes[id]).forEach((x) => stack.push(x)); }
  for (const id of Object.keys(nodes)) if (!seen.has(id)) err(`${file}:${id}: unreachable from ${start}`);
  return Object.keys(nodes).length;
}

// chapters
for (const id of index.order) {
  const p = `data/chapters/${id}.json`;
  if (!existsSync(join(ROOT, p))) { (partial ? warn : err)(`missing ${p}`); continue; }
  let ch;
  try { ch = load(p); } catch (e) { err(`${p}: invalid JSON: ${e.message}`); continue; }
  if (ch.id !== id) err(`${p}: id must be ${id}`);
  checkText(ch.title, `${p}.title`); checkText(ch.subtitle, `${p}.subtitle`);
  const count = checkFile(p, ch.nodes, ch.start);
  const textNodes = Object.values(ch.nodes || {}).filter((n) => n.text).length;
  if (id.startsWith('ch') && textNodes < 60) err(`${p}: only ${textNodes} text nodes (need >= 60)`);
  const ends = Object.values(ch.nodes || {}).filter((n) => n.next_chapter || n.ending);
  if (!ends.length) err(`${p}: no node ends the chapter`);
  if (id === 'ch6' && !Object.values(ch.nodes || {}).some((n) => n.ending === 'resolve')) err(`${p}: ch6 must end with ending:"resolve"`);
  console.log(`  ${id}: ${count} nodes, ${textNodes} with text`);
}

// endings
if (existsSync(join(ROOT, 'data/endings.json'))) {
  const en = load('data/endings.json');
  for (const k of ENDINGS) {
    if (!en[k]) { err(`endings.json: missing ${k}`); continue; }
    checkText(en[k].title, `endings.${k}.title`);
    const c = checkFile(`endings.${k}`, en[k].nodes, en[k].start, { ending: true });
    if (!Object.values(en[k].nodes || {}).some((n) => n.end)) err(`endings.${k}: no end node`);
    console.log(`  ending ${k}: ${c} nodes`);
  }
} else (partial ? warn : err)('missing data/endings.json');

// clues & characters
if (existsSync(join(ROOT, 'data/clues.json'))) {
  const cl = load('data/clues.json');
  if (!Array.isArray(cl) || cl.length !== 12) err('clues.json: must be an array of 12');
  else cl.forEach((c, i) => { if (c.id !== i + 1) err(`clues[${i}].id`); checkText(c.title, `clue ${c.id}.title`); checkText(c.text, `clue ${c.id}.text`); checkText(c.hint, `clue ${c.id}.hint`); });
} else (partial ? warn : err)('missing data/clues.json');
if (existsSync(join(ROOT, 'data/characters.json'))) {
  const chars = load('data/characters.json');
  for (const c of reg.characters) { if (!chars[c]) err(`characters.json: missing ${c}`); else { checkText(chars[c].name, `characters.${c}.name`); checkText(chars[c].role, `characters.${c}.role`); } }
} else (partial ? warn : err)('missing data/characters.json');

if (!partial) {
  for (let i = 1; i <= 12; i++) if (!cluesGranted.has(i)) err(`clue ${i} is never granted`);
  for (const f of ['first_ally', 'layla_secret_public', 'oxygen_for_layla', 'door_opened', 'accused_karim', 'voted', 'wrong_vote_death', 'read_all_logs', 'final_choice', 'yusuf_self_aware'])
    if (!flagsSet.has(f)) err(`flag ${f} is never set`);
  if (!killSeen) err('no kill effect anywhere (the vote must be able to kill)');
}

warnings.forEach((w) => console.log('WARN ' + w));
if (errors.length) { errors.slice(0, 200).forEach((e) => console.log('ERROR ' + e)); console.log(`${errors.length} error(s)`); process.exit(1); }
console.log('OK');
