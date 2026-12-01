// All DOM UI. Implements the "view" interface used by DialogueRunner (see js/dialogue.js).
// Security: every piece of text goes through textContent. innerHTML is used ONLY for SVG strings from js/art.js.
import { CANCELLED, fillName } from './dialogue.js';
import { openPuzzle, arNum } from './puzzles.js';
import { ENDING_IDS } from './endings.js';

const $ = (sel, root = document) => root.querySelector(sel);
const HEX = /^#[0-9a-fA-F]{3,8}$/;
const CPS = [22, 40, 75, Infinity];       // typewriter characters per second, by text-speed setting
const SPEAKER_FALLBACK = { narrator: '', guardian: 'الحارس', radio: 'اللاسلكي' };
const FX_MS = { shake: 700, flash: 600, glitch: 900, fade: 1200 };
const SCENE_W = 1600, SCENE_H = 900;

/**
 * Map a [x,y,w,h] rect in the 1600x900 viewBox to CSS pixels inside a box of size (bw,bh),
 * matching preserveAspectRatio="xMidYMid slice". Exported for tests.
 */
export function sliceMap(rect, bw, bh) {
  const s = Math.max(bw / SCENE_W, bh / SCENE_H);
  const ox = (bw - SCENE_W * s) / 2;
  const oy = (bh - SCENE_H * s) / 2;
  return { left: ox + rect[0] * s, top: oy + rect[1] * s, width: rect[2] * s, height: rect[3] * s };
}

/** A tiny pausable clock: one interval drives oxygen, choice timers and slip windows. */
class Clock {
  constructor() { this.timers = new Set(); this.paused = 0; this.last = performance.now(); setInterval(() => this.tick(), 100); }
  tick() {
    const now = performance.now();
    const dt = Math.min(0.5, (now - this.last) / 1000);
    this.last = now;
    if (this.paused > 0 || document.hidden) return;
    for (const t of [...this.timers]) t.step(dt);
  }
  /** add({ step(dt) }) -> remove function */
  add(t) { this.timers.add(t); return () => this.timers.delete(t); }
}

export class UI {
  constructor({ data, art, audio, saves, settings, onMenu, onLoad, onSaveSettings, onExpire }) {
    Object.assign(this, { data, art, audio, saves, settings, onMenu, onLoad, onSaveSettings, onExpire });
    this.clock = new Clock();
    this.pending = new Set();      // cleanup functions for prompts in flight
    this.overlays = [];            // stack of open overlay ids
    this.state = null;
    this.sceneId = null;
    this.musicId = null;
    this.portraitCache = new Map();
    this.advanceHandler = null;
    this.choiceKeys = null;
    this.bind();
    this.applySettings();
  }

  /* ------------------------------------------------------------ setup */

  bind() {
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-action]');
      if (!b || b.disabled) return;
      this.action(b.dataset.action, b);
    });
    $('#dialogue').addEventListener('click', () => this.advance());
    $('#scene').addEventListener('click', (e) => { if (e.target === $('#scene') || e.target.closest('#scene-art, #stage')) this.advance(); });
    document.addEventListener('keydown', (e) => this.onKey(e));
    new ResizeObserver(() => this.layoutHotspots()).observe($('#scene'));
    // settings controls
    document.querySelectorAll('[data-vol]').forEach((r) => r.addEventListener('input', () => {
      this.settings[r.dataset.vol] = Number(r.value) / 100;
      this.applySettings(); this.onSaveSettings(this.settings);
    }));
    document.querySelectorAll('.seg').forEach((seg) => seg.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-val]');
      if (!b) return;
      this.settings[seg.dataset.set] = Number(b.dataset.val);
      this.sfx('ui_select');
      this.applySettings(); this.onSaveSettings(this.settings);
    }));
    $('#slip-tap').addEventListener('click', (e) => { e.stopPropagation(); this.slipTap?.(); });
    $('#title-card').addEventListener('click', () => this.titleDone?.());
    // autosave the live oxygen countdown when the tab is hidden or closed
    const flush = () => { if (this.state && !$('#screen-game').hidden) this.saved(this.state); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    window.addEventListener('pagehide', flush);
  }

  applySettings() {
    const s = this.settings;
    document.body.classList.remove('text-size-0', 'text-size-1', 'text-size-2');
    document.body.classList.add('text-size-' + s.textSize);
    document.querySelectorAll('[data-vol]').forEach((r) => { r.value = String(Math.round(s[r.dataset.vol] * 100)); });
    document.querySelectorAll('.seg').forEach((seg) => seg.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', Number(b.dataset.val) === s[seg.dataset.set]);
      b.setAttribute('aria-pressed', String(Number(b.dataset.val) === s[seg.dataset.set]));
    }));
    this.audioCall('setVolumes', { master: s.master, music: s.music, sfx: s.sfx, voice: s.voice });
  }

  /** Audio calls never break the game. */
  audioCall(fn, ...args) {
    try { this.audio?.[fn]?.(...args); } catch (e) { console.warn('audio', fn, e); }
  }
  sfx(id) { this.audioCall('sfx', id); }

  /* ---------------------------------------------------------- screens */

  show(screenId) {
    document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== screenId; });
    if (screenId !== 'screen-game') this.closeAllOverlays();
  }

  showMenu(hasContinue) {
    this.show('screen-menu');
    $('[data-action="continue"]', $('#screen-menu')).disabled = !hasContinue;
    const art = $('#title-art');
    if (this.art?.titleSVG && !art.firstChild) { try { art.innerHTML = this.art.titleSVG(); } catch (e) { console.warn(e); } }
    this.audioCall('music', 'menu');
    this.musicId = 'menu';
    this.audioCall('oxygen', null);
    $('[data-action="new"]', $('#screen-menu')).focus({ preventScroll: true });
  }

  showNameEntry() {
    this.show('screen-name');
    const inp = $('#name-input');
    inp.value = '';
    inp.focus({ preventScroll: true });
  }

  /** Enter the game screen for a (new or loaded) state. */
  startGame(state) {
    this.state = state;
    this.sceneId = null;
    this.musicId = null;
    this.portraitCache.clear();
    $('#stage').replaceChildren();
    this.show('screen-game');
    this.oxygenUI();
  }

  /* ------------------------------------------------------- the view API */

  cancel() {
    for (const c of [...this.pending]) c();
    this.pending.clear();
  }

  /** Register a prompt; returns { promise, settle(value) }. cancel() settles it with CANCELLED. */
  prompt(cleanup) {
    let res;
    const promise = new Promise((r) => { res = r; });
    let done = false;
    const settle = (v) => {
      if (done) return;
      done = true;
      this.pending.delete(cancel);
      cleanup?.();
      res(v);
    };
    const cancel = () => settle(CANCELLED);
    this.pending.add(cancel);
    return { promise, settle };
  }

  /** Marks the UI as waiting for the player (read by tests/playthrough.mjs; harmless otherwise). */
  ready(kind) {
    const b = document.body.dataset;
    b.wait = kind;
    // while exploring, fade the characters out so they don't cover the clickable objects
    document.getElementById('scene')?.classList.toggle('exploring', kind === 'explore');
    b.step = String((Number(b.step) || 0) + 1);
  }

  saved(state) {
    document.body.dataset.node = state.node;   // read by tests/playthrough.mjs
    if (state.ending && this.data.nodes.get(state.node)?.end) return;
    this.saves.save('auto', state, { label: this.placeLabel(state) });
  }

  placeLabel(state) {
    const ch = this.data.chapters[state.chapter];
    const scene = this.data.scenes[state.scene]?.name || '';
    return [ch ? ch.title : '', scene].filter(Boolean).join(' — ');
  }

  async present(state, node, mode) {
    this.state = state;
    this.clearInteraction();
    // scene
    if (state.scene !== this.sceneId) this.renderScene(state.scene);
    // lights
    const scene = $('#scene');
    ['normal', 'alarm', 'dark', 'flicker'].forEach((l) => scene.classList.toggle('lights-' + l, state.lights === l));
    // music
    if (state.music !== this.musicId) { this.musicId = state.music; this.audioCall('music', state.music); }
    // stage + speaker
    this.renderStage(state, node);
    if (mode === 'fresh' && node.sfx) [].concat(node.sfx).forEach((id) => this.sfx(id));
    this.oxygenUI();
  }

  event(ev) {
    switch (ev.type) {
      case 'clue': {
        if (!ev.isNew) break;
        const c = (this.data.clues || []).find((x) => x.id === ev.id);
        this.sfx('clue');
        this.toast('وجدتَ دليلاً: ' + (c ? c.title : arNum(ev.id)));
        break;
      }
      case 'fx': this.fx(ev.name); break;
      case 'oxygen': case 'oxygen_stop': this.oxygenUI(); break;
      default: break;
    }
  }

  /** Typewriter line. Resolves { caught } when the player dismisses it. */
  say(node, text, { slip }) {
    const speaker = node.speaker || 'narrator';
    const box = $('#dialogue');
    const nameEl = $('#speaker-name');
    const shown = $('#line .shown');
    const rest = $('#line .rest');
    const mark = $('#advance-mark');
    box.classList.toggle('is-narrator', speaker === 'narrator');
    box.classList.toggle('is-guardian', speaker === 'guardian');
    const name = this.speakerName(speaker);
    nameEl.textContent = name;
    nameEl.hidden = !name;
    const color = this.data.characters?.[speaker]?.color;
    nameEl.style.color = typeof color === 'string' && HEX.test(color) ? color : '';
    $('#guardian').classList.toggle('speaking', speaker === 'guardian');
    this.audioCall('line', speaker, text, node.expr || 'neutral');

    const chars = [...text];
    let i = 0;
    let typing = true;
    let slipOpen = !!slip;
    let caught = false;
    shown.textContent = '';
    rest.textContent = text;
    mark.hidden = true;
    const cps = CPS[this.settings.textSpeed] ?? 40;
    const render = () => { shown.textContent = chars.slice(0, i).join(''); rest.textContent = chars.slice(i).join(''); };
    const finishTyping = () => { i = chars.length; typing = false; render(); mark.hidden = slipOpen; };

    let acc = 0;
    const typer = {
      step: (dt) => {
        if (!typing) return;
        if (cps === Infinity) return finishTyping();
        acc += dt * cps;
        const before = i;
        while (acc >= 1 && i < chars.length) { i++; acc--; }
        for (let k = before; k < i; k++) if (k % 3 === 0 && chars[k].trim()) this.audioCall('blip', speaker);
        render();
        if (i >= chars.length) finishTyping();
      },
    };
    // the shared clock ticks every 100ms; a faster local interval keeps typing smooth
    const fast = setInterval(() => { if (!this.isPaused()) typer.step(0.03); }, 30);
    if (cps === Infinity) finishTyping();

    // slip: a short window where Yusuf's portrait glitches and can be tapped
    let removeSlip = () => {};
    if (slip) {
      const portrait = this.portraitEl(speaker);
      const tap = $('#slip-tap');
      portrait?.classList.add('slip-glitch');
      this.positionSlip(portrait);
      tap.hidden = false;
      let left = Number(slip.window) > 0 ? Number(slip.window) : 2.5;
      const close = () => {
        slipOpen = false;
        tap.hidden = true;
        portrait?.classList.remove('slip-glitch');
        this.slipTap = null;
        removeTimer();
        if (!typing) mark.hidden = false;
      };
      const removeTimer = this.clock.add({ step: (dt) => { left -= dt; if (left <= 0) close(); } });
      this.slipTap = () => {
        if (!slipOpen) return;
        caught = true;
        this.sfx('glitch');
        tap.classList.add('caught');
        setTimeout(() => tap.classList.remove('caught'), 400);
        close();
      };
      removeSlip = close;
    }

    const p = this.prompt(() => { clearInterval(fast); removeSlip(); this.advanceHandler = null; mark.hidden = true; });
    this.advanceHandler = () => {
      if (typing) { finishTyping(); return; }
      if (slipOpen) return;            // the line stays until the slip window closes
      this.sfx('ui_select');
      p.settle({ caught });
    };
    box.focus({ preventScroll: true });
    this.ready(slip ? 'slip' : 'say');
    return p.promise;
  }

  /** Choice buttons; optional timer picks `default` when it runs out. Resolves the choice index. */
  choose(choices, timer) {
    const wrap = $('#choices');
    wrap.replaceChildren();
    let removeTimer = () => {};
    const p = this.prompt(() => { wrap.replaceChildren(); removeTimer(); $('#timer').hidden = true; this.choiceKeys = null; });
    const enabled = [];
    choices.forEach((c, n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn choice';
      const num = document.createElement('span');
      num.className = 'choice-num';
      num.textContent = arNum(n + 1);
      const txt = document.createElement('span');
      txt.className = 'choice-text';
      txt.textContent = c.text;
      b.append(num, txt);
      if (!c.enabled) {
        b.disabled = true;
        b.classList.add('locked');
        const hint = document.createElement('span');
        hint.className = 'choice-hint';
        hint.textContent = c.hint;
        b.append(hint);
      } else {
        b.addEventListener('click', () => { this.sfx('ui_select'); p.settle(c.index); });
      }
      b.dataset.index = String(c.index);
      enabled[n] = c.enabled ? c.index : null;
      wrap.append(b);
    });
    this.choiceKeys = (n) => { if (enabled[n] != null) { this.sfx('ui_select'); p.settle(enabled[n]); } };
    if (timer && timer.seconds > 0) {
      const bar = $('#timer');
      const fill = $('#timer-fill');
      bar.hidden = false;
      let left = timer.seconds;
      fill.style.transform = 'scaleX(1)';
      removeTimer = this.clock.add({
        step: (dt) => {
          left -= dt;
          fill.style.transform = `scaleX(${Math.max(0, left / timer.seconds)})`;
          if (left <= 0) p.settle(timer.default | 0);
        },
      });
    }
    wrap.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
    this.ready('choose');
    return p.promise;
  }

  puzzle(spec) {
    const handle = openPuzzle($('#puzzle'), spec, { sfx: (id) => this.sfx(id) });
    const p = this.prompt(() => handle.close());
    handle.promise.then((r) => p.settle(r));
    this.ready('puzzle');
    return p.promise;
  }

  /** Explore: hotspots over the scene + a list of the same spots as buttons. */
  explore(view) {
    const box = $('#dialogue');
    box.classList.add('is-narrator');
    box.classList.remove('is-guardian');
    $('#speaker-name').hidden = true;
    $('#line .shown').textContent = view.prompt;
    $('#line .rest').textContent = '';
    $('#advance-mark').hidden = true;
    const wrap = $('#choices');
    const hs = $('#hotspots');
    wrap.replaceChildren();
    hs.replaceChildren();
    const p = this.prompt(() => { wrap.replaceChildren(); hs.replaceChildren(); this.choiceKeys = null; this.spots = null; });
    const pick = (r) => { this.sfx('ui_select'); p.settle(r); };
    const keyed = [];
    view.spots.forEach((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn choice spot' + (s.seen ? ' seen' : '');
      b.textContent = s.name;
      b.addEventListener('click', () => pick({ obj: s.obj }));
      wrap.append(b);
      keyed.push({ obj: s.obj });
      if (s.rect) {
        const h = document.createElement('button');
        h.type = 'button';
        h.className = 'hotspot' + (s.seen ? ' seen' : '');
        h.dataset.obj = s.obj;
        h.setAttribute('aria-label', s.name);
        const label = document.createElement('span');
        label.className = 'hotspot-label';
        label.textContent = s.name;
        h.append(label);
        h.addEventListener('click', (e) => { e.stopPropagation(); pick({ obj: s.obj }); });
        hs.append(h);
      }
    });
    if (view.exit) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn choice exit';
      b.textContent = view.exit.label;
      b.addEventListener('click', () => pick({ exit: true }));
      wrap.append(b);
      keyed.push({ exit: true });
    }
    this.spots = view.spots;
    this.choiceKeys = (n) => { if (keyed[n]) pick(keyed[n]); };
    this.layoutHotspots();
    this.ready('explore');
    return p.promise;
  }

  titleCard(chapterId) {
    const ch = this.data.chapters[chapterId];
    if (!ch) return Promise.resolve();
    return this.showTitle(ch.title, ch.subtitle);
  }

  showTitle(title, sub) {
    const card = $('#title-card');
    $('#title-card-title').textContent = title || '';
    $('#title-card-sub').textContent = sub || '';
    card.hidden = false;
    card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
    this.clock.paused++;
    let removeTimer = () => {};
    const p = this.prompt(() => { card.hidden = true; this.titleDone = null; removeTimer(); this.clock.paused--; });
    let left = 3.2;
    // runs on its own interval since the clock is paused during the card
    const iv = setInterval(() => { if (this.overlays.length === 0) { left -= 0.1; if (left <= 0) p.settle(); } }, 100);
    removeTimer = () => clearInterval(iv);
    this.titleDone = () => { if (left < 2.6) p.settle(); };
    this.advanceHandler = this.titleDone;
    this.ready('title');
    return p.promise;
  }

  endingScreen(endingId) {
    const e = this.data.endings?.[endingId] || {};
    const seen = this.saves.markEnding(endingId);
    this.saves.remove('auto');
    this.audioCall('oxygen', null);
    $('#ending-title').textContent = e.title || '';
    $('#ending-sub').textContent = e.subtitle || '';
    $('#ending-count').textContent = `وصلت إلى ${arNum(seen.length)} من ${arNum(ENDING_IDS.length)} نهايات`;
    this.show('screen-ending');
    $('#screen-ending .btn-primary').focus({ preventScroll: true });
    this.ready('ending');
    return Promise.resolve();
  }

  fatal(err) {
    console.error(err);
    this.openOverlay('ov-error');
  }

  /* --------------------------------------------------------- rendering */

  renderScene(id) {
    this.sceneId = id;
    const art = $('#scene-art');
    let svg = '';
    if (this.art?.sceneSVG) { try { svg = this.art.sceneSVG(id) || ''; } catch (e) { console.warn('art', e); } }
    art.className = 'scene-art scene-' + id + (svg ? '' : ' fallback');
    if (svg) art.innerHTML = svg;      // trusted: our own procedural SVG from js/art.js
    else art.replaceChildren();
    const s = art.querySelector('svg');
    if (s) { s.setAttribute('preserveAspectRatio', 'xMidYMid slice'); s.setAttribute('width', '100%'); s.setAttribute('height', '100%'); }
    $('#scene').classList.remove('scene-in'); void art.offsetWidth; $('#scene').classList.add('scene-in');
  }

  speakerName(speaker) {
    if (speaker === 'player') return this.state?.name || '';
    const c = this.data.characters?.[speaker];
    if (c && typeof c.name === 'string') return c.name;
    return SPEAKER_FALLBACK[speaker] ?? '';
  }

  /** Stage characters (dimmed) + the current speaker (lit). */
  renderStage(state, node) {
    const stage = $('#stage');
    // a node without text (e.g. a bare choice) keeps the previous speaker lit, matching the line still on screen
    const speaker = node.text ? (node.speaker || 'narrator') : (node.speaker || this.lastSpeaker);
    this.lastSpeaker = speaker;
    const expr0 = node.text || node.speaker ? node.expr : this.lastExpr;
    this.lastExpr = expr0;
    const chars = this.data.registry.characters;
    const list = state.stage.filter((c) => chars.includes(c));
    const speaking = chars.includes(speaker) ? speaker : null;
    if (speaking && !list.includes(speaking)) list.push(speaking);
    const want = new Set(list);
    for (const elx of [...stage.children]) if (!want.has(elx.dataset.char)) elx.remove();
    list.forEach((c, i) => {
      let p = stage.querySelector(`[data-char="${c}"]`);
      const dim = c !== speaking;
      const expr = c === speaking ? (expr0 || 'neutral') : 'neutral';
      const key = c + '|' + expr + '|' + dim;
      if (!p) { p = document.createElement('div'); p.className = 'portrait'; p.dataset.char = c; stage.append(p); }
      if (p.dataset.key !== key) {
        p.dataset.key = key;
        let svg = '';
        if (this.art?.portraitSVG) { try { svg = this.art.portraitSVG(c, expr, { dim }) || ''; } catch (e) { console.warn('art', e); } }
        if (svg) p.innerHTML = svg;     // trusted: js/art.js
        else {
          p.replaceChildren();
          const f = document.createElement('div');
          f.className = 'portrait-fallback';
          const col = this.data.characters?.[c]?.color;
          if (typeof col === 'string' && HEX.test(col)) f.style.setProperty('--pc', col);
          p.append(f);
        }
      }
      p.classList.toggle('dim', dim);
      p.classList.toggle('speaking', !dim);
      p.style.order = String(i);
    });
    stage.dataset.count = String(list.length);
    // guardian icon
    const g = $('#guardian');
    if (speaker === 'guardian') {
      if (!g.dataset.ready && this.art?.guardianSVG) { try { g.innerHTML = this.art.guardianSVG('speaking'); g.dataset.ready = '1'; } catch (e) { console.warn(e); } }
      if (!g.dataset.ready) g.classList.add('fallback');
      g.hidden = false;
    } else g.hidden = true;
  }

  portraitEl(charId) { return $(`#stage [data-char="${charId}"]`); }

  positionSlip(portrait) {
    const tap = $('#slip-tap');
    const scene = $('#scene').getBoundingClientRect();
    if (!portrait) { Object.assign(tap.style, { left: '30%', top: '20%', width: '40%', height: '70%' }); return; }
    const r = portrait.getBoundingClientRect();
    Object.assign(tap.style, {
      left: (r.left - scene.left) + 'px', top: (r.top - scene.top) + 'px', width: r.width + 'px', height: r.height + 'px',
    });
  }

  /**
   * Position hotspots with the same slice scaling as the SVG. Objects cropped mostly off-screen (narrow phones)
   * are hidden: the spot list under the dialogue always offers every spot. Smaller rects sit on top of bigger ones
   * (e.g. a door window inside a door).
   */
  layoutHotspots() {
    if (!this.spots) return;
    const scene = $('#scene');
    const bw = scene.clientWidth, bh = scene.clientHeight;
    if (!bw || !bh) return;
    $('#hotspots').querySelectorAll('.hotspot').forEach((h) => {
      const s = this.spots.find((x) => x.obj === h.dataset.obj);
      if (!s?.rect) return;
      const { left, top, width, height } = sliceMap(s.rect, bw, bh);
      const l = Math.max(0, left), t = Math.max(0, top);
      const w = Math.min(bw, left + width) - l, hgt = Math.min(bh, top + height) - t;
      const visible = w > 0 && hgt > 0 ? (w * hgt) / (width * height) : 0;
      h.hidden = visible < 0.4 || w < 24 || hgt < 24;
      Object.assign(h.style, { left: l + 'px', top: t + 'px', width: w + 'px', height: hgt + 'px',
        zIndex: String(Math.max(1, 1000 - Math.round(Math.sqrt(s.rect[2] * s.rect[3]) / 2))) });
    });
  }

  clearInteraction() {
    $('#choices').replaceChildren();
    $('#hotspots').replaceChildren();
    $('#timer').hidden = true;
    this.spots = null;
  }

  fx(name) {
    const scene = $('#scene');
    const cls = 'fx-' + name;
    scene.classList.remove(cls); void scene.offsetWidth; scene.classList.add(cls);
    setTimeout(() => scene.classList.remove(cls), FX_MS[name] || 800);
  }

  toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.hidden = false;
    t.classList.remove('in'); void t.offsetWidth; t.classList.add('in');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }

  /* ----------------------------------------------------------- oxygen */

  /** Show/hide the oxygen bar for state.oxygen and run its countdown on the pausable clock. */
  oxygenUI() {
    const o = this.state?.oxygen;
    const box = $('#oxygen');
    if (!o) {
      box.hidden = true;
      if (this.oxyTimer) { this.oxyTimer(); this.oxyTimer = null; this.audioCall('oxygen', null); }
      return;
    }
    box.hidden = false;
    const paint = () => {
      const lvl = Math.max(0, o.left / o.total);
      $('#oxygen-fill').style.transform = `scaleX(${lvl})`;
      box.classList.toggle('low', lvl < 0.3);
      $('#oxygen-time').textContent = arNum(Math.ceil(o.left));
    };
    paint();
    if (this.oxyTimer && this.oxyFor === o) return;
    if (this.oxyTimer) this.oxyTimer();
    this.oxyFor = o;
    let sent = -1;
    this.oxyTimer = this.clock.add({
      step: (dt) => {
        if (this.state?.oxygen !== o) return;
        o.left = Math.max(0, o.left - dt);
        paint();
        const lvl = Math.round((o.left / o.total) * 50) / 50;
        if (lvl !== sent) { sent = lvl; this.audioCall('oxygen', lvl); }
        if (o.left <= 0) { this.oxyTimer(); this.oxyTimer = null; this.audioCall('oxygen', null); this.onExpire(); }
      },
    });
  }

  /* ---------------------------------------------------------- input */

  isPaused() { return this.overlays.length > 0; }

  advance() {
    if (this.isPaused()) return;
    this.advanceHandler?.();
  }

  onKey(e) {
    if (e.target instanceof HTMLInputElement) return;
    const inGame = !$('#screen-game').hidden;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.overlays.length) this.closeOverlay();
      else if (inGame) this.action('pause');
      return;
    }
    if (!inGame || this.isPaused()) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === ' ' || k === 'Enter') {
      if (e.target instanceof HTMLButtonElement && e.target.closest('#choices, #puzzle, #hud')) return;
      e.preventDefault();
      this.advance();
    } else if (/^[1-4١-٤]$/.test(k)) {
      const n = '1234'.includes(k) ? Number(k) - 1 : '١٢٣٤'.indexOf(k);
      this.choiceKeys?.(n);
    } else if (k === 'j' || k === 'ت') { this.action('journal'); }
    else if (k === 'l' || k === 'م') { this.action('log'); }
  }

  /* --------------------------------------------------------- overlays */

  openOverlay(id) {
    const ov = document.getElementById(id);
    if (!ov) return;
    if (!this.overlays.includes(id)) { this.overlays.push(id); this.clock.paused++; }
    ov.hidden = false;
    ov.querySelector('button')?.focus({ preventScroll: true });
    if (this.state && !$('#screen-game').hidden) this.saved(this.state);
  }

  closeOverlay(id = this.overlays[this.overlays.length - 1]) {
    const i = this.overlays.indexOf(id);
    if (i < 0) return;
    this.overlays.splice(i, 1);
    this.clock.paused--;
    document.getElementById(id).hidden = true;
    this.sfx('ui_back');
    if (!this.overlays.length && !$('#screen-game').hidden) $('#dialogue').focus({ preventScroll: true });
  }

  closeAllOverlays() { while (this.overlays.length) this.closeOverlay(); }

  confirm(text) {
    $('#confirm-text').textContent = text;
    this.openOverlay('ov-confirm');
    return new Promise((res) => { this.confirmCb = (v) => { this.confirmCb = null; this.closeOverlay('ov-confirm'); res(v); }; });
  }

  action(name, btn) {
    const top = this.overlays[this.overlays.length - 1];
    switch (name) {
      case 'close': this.closeOverlay(btn?.closest('.overlay')?.id || top); break;
      case 'pause': if (!$('#screen-game').hidden) { this.sfx('ui_select'); this.openOverlay('ov-pause'); } break;
      case 'journal': this.renderJournal(); this.openOverlay('ov-journal'); this.sfx('page'); break;
      case 'log': this.renderLog(); this.openOverlay('ov-log'); this.sfx('page'); break;
      case 'settings': this.openOverlay('ov-settings'); break;
      case 'gallery': this.renderGallery(); this.openOverlay('ov-gallery'); break;
      case 'save': this.renderSaves('save'); this.openOverlay('ov-saves'); break;
      case 'load': this.renderSaves('load'); this.openOverlay('ov-saves'); break;
      case 'yes': this.confirmCb?.(true); break;
      case 'no': this.confirmCb?.(false); break;
      case 'quit':
        this.confirm('العودة إلى القائمة الرئيسية؟ يُحفظ تقدّمك تلقائياً.').then((ok) => { if (ok) this.onMenu(); });
        break;
      case 'menu': this.onMenu(); break;
      default: this.onAction?.(name); break;
    }
  }

  renderJournal() {
    const list = $('#journal-list');
    list.replaceChildren();
    const found = this.state?.clues || [];
    const clues = this.data.clues || [];
    $('#journal-count').textContent = `الأدلة: ${arNum(found.length)} من ${arNum(12)}`;
    for (let id = 1; id <= 12; id++) {
      const c = clues.find((x) => x.id === id) || {};
      const li = document.createElement('li');
      const h = document.createElement('p');
      h.className = 'clue-title';
      const body = document.createElement('p');
      body.className = 'clue-text';
      if (found.includes(id)) { h.textContent = c.title || arNum(id); body.textContent = c.text || ''; }
      else { li.classList.add('unfound'); h.textContent = '؟'; body.textContent = c.hint || ''; }
      li.append(h, body);
      list.append(li);
    }
  }

  renderLog() {
    const list = $('#log-list');
    list.replaceChildren();
    for (const e of this.state?.log || []) {
      const row = document.createElement('div');
      row.className = 'log-row' + (e.s === 'choice' ? ' log-choice' : '') + (e.s === 'narrator' ? ' log-narrator' : '');
      if (e.s !== 'choice' && e.s !== 'narrator') {
        const n = document.createElement('span');
        n.className = 'log-name';
        n.textContent = this.speakerName(e.s);
        const col = this.data.characters?.[e.s]?.color;
        if (typeof col === 'string' && HEX.test(col)) n.style.color = col;
        row.append(n);
      }
      const t = document.createElement('span');
      t.className = 'log-text';
      t.textContent = e.s === 'choice' ? '« ' + e.t + ' »' : e.t;
      row.append(t);
      list.append(row);
    }
    requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  }

  renderGallery() {
    const seen = this.saves.endingsSeen();
    $('#gallery-count').textContent = `وصلت إلى ${arNum(seen.length)} من ${arNum(ENDING_IDS.length)} نهايات`;
    const list = $('#gallery-list');
    list.replaceChildren();
    ENDING_IDS.forEach((id) => {
      const e = this.data.endings?.[id] || {};
      const li = document.createElement('li');
      const t = document.createElement('p');
      t.className = 'gal-title';
      const s = document.createElement('p');
      s.className = 'gal-sub';
      if (seen.includes(id)) { t.textContent = e.title || ''; s.textContent = e.subtitle || ''; }
      else { li.classList.add('locked'); t.textContent = '؟؟؟'; s.textContent = 'نهاية لم تصل إليها بعد.'; }
      li.append(t, s);
      list.append(li);
    });
  }

  renderSaves(mode) {
    $('#saves-title').textContent = mode === 'save' ? 'حفظ' : 'تحميل';
    const list = $('#saves-list');
    list.replaceChildren();
    const slots = mode === 'save' ? ['1', '2', '3'] : ['auto', '1', '2', '3'];
    for (const slot of slots) {
      const info = this.saves.load(slot);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-big slot';
      b.dataset.slot = slot;
      const t = document.createElement('span');
      t.className = 'slot-name';
      t.textContent = slot === 'auto' ? 'الحفظ التلقائي' : 'الخانة ' + arNum(slot);
      const d = document.createElement('span');
      d.className = 'slot-info';
      d.textContent = info ? `${info.label || ''} · ${fmtTime(info.time)}` : 'فارغة';
      b.append(t, d);
      if (mode === 'load' && !info) b.disabled = true;
      b.addEventListener('click', async () => {
        if (mode === 'save') {
          if (info && !(await this.confirm('الكتابة فوق هذا الحفظ؟'))) return;
          this.saves.save(slot, this.state, { label: this.placeLabel(this.state) });
          this.sfx('beep');
          this.renderSaves('save');
          this.toast('تم الحفظ');
        } else {
          const fresh = this.saves.load(slot);
          if (!fresh) return;
          this.closeAllOverlays();
          this.onLoad(fresh.state);
        }
      });
      list.append(b);
    }
  }
}

function fmtTime(t) {
  if (!t) return '';
  try { return new Date(t).toLocaleString('ar-IQ', { dateStyle: 'short', timeStyle: 'short' }); } catch { return ''; }
}

export { fillName };
