// Boot: load data, optional art/audio modules, wire UI + DialogueRunner, route screens.
import { buildData, knownFor, DialogueRunner } from './dialogue.js';
import { newState, sanitizeName, DEFAULT_NAME } from './state.js';
import { makeSaves } from './save.js';
import { UI } from './ui.js';

// Only these data folders may be chosen with ?data= (tests run on fixtures).
const DATA_PATHS = ['data', 'tests/fixtures'];
const DEFAULT_SETTINGS = { master: 0.8, music: 0.7, sfx: 0.8, voice: 0.7, textSize: 1, textSpeed: 1 };

/** Silent stand-in when js/audio.js is missing or broken. */
const SILENT = { unlock() {}, music() {}, sfx() {}, blip() {}, line() {}, setVolumes() {}, oxygen() {} };

function dataBase() {
  try {
    const p = new URLSearchParams(location.search).get('data');
    return DATA_PATHS.includes(p) ? p : 'data';
  } catch { return 'data'; }
}

async function getJSON(path, fallback) {
  // single-file build (tools/build_single.mjs) embeds the data files
  const pre = globalThis.__MIRROR_FILES;
  if (pre && Object.prototype.hasOwnProperty.call(pre, path)) return structuredClone(pre[path]);
  try {
    const r = await fetch(path, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status + ' ' + path);
    return await r.json();
  } catch (e) {
    if (fallback !== undefined) return fallback;
    throw e;
  }
}

async function loadData(base) {
  const [registry, scenes, index] = await Promise.all([
    getJSON('data/registry.json'), getJSON('data/scenes.json'), getJSON(base + '/chapters/index.json'),
  ]);
  const ids = (index.order || []).filter((id) => /^[A-Za-z0-9_]+$/.test(id));
  const chapterList = await Promise.all(ids.map((id) => getJSON(`${base}/chapters/${id}.json`, null)));
  const chapters = {};
  ids.forEach((id, i) => { if (chapterList[i]) chapters[id] = chapterList[i]; });
  const [endings, clues, characters] = await Promise.all([
    getJSON(base + '/endings.json', {}), getJSON(base + '/clues.json', []), getJSON(base + '/characters.json', {}),
  ]);
  return buildData({ index: { order: ids }, chapters, endings, clues: Array.isArray(clues) ? clues : [], characters, registry, scenes });
}

/** Optional modules from other builders: never let them crash the game. */
async function optional(path) {
  const pre = globalThis.__MIRROR_MODULES;
  if (pre) return pre[path] || null;
  try { return await import(path); } catch (e) { console.warn('optional module missing', path); return null; }
}

function addStylesheet(href) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = href;
  document.head.append(l);
}

async function boot() {
  const data = await loadData(dataBase());
  const [art, audioMod] = await Promise.all([optional('./art.js'), optional('./audio.js')]);
  if (art && !globalThis.__MIRROR_MODULES) addStylesheet('css/art.css');
  const audio = audioMod?.audio || SILENT;

  let storage = null;
  try { storage = window.localStorage; } catch { storage = null; }
  const saves = makeSaves(storage, knownFor(data));
  const settings = saves.loadSettings(DEFAULT_SETTINGS);
  let runner = null;

  const ui = new UI({
    data, art, audio, saves, settings,
    onSaveSettings: (s) => saves.saveSettings(s),
    onMenu: () => { runner?.stop(); runner = null; ui.showMenu(!!saves.load('auto')); },
    onLoad: (state) => start(state, 'load'),
    onExpire: () => runner?.expire(),
  });

  function start(state, mode, title) {
    runner?.stop();
    ui.startGame(state);
    runner = new DialogueRunner(data, state, ui);
    const r = runner;
    const go = async () => {
      if (title) { await ui.titleCard(title); if (runner !== r) return; }
      await r.play(state.node, mode);
    };
    go().catch((e) => ui.fatal(e));
  }

  ui.onAction = (name) => {
    if (name === 'new') {
      if (!data.order.length) return;
      ui.showNameEntry();
    } else if (name === 'continue') {
      const s = saves.load('auto');
      if (s) start(s.state, 'load');
    }
  };

  document.getElementById('name-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = sanitizeName(document.getElementById('name-input').value) || DEFAULT_NAME;
    const state = newState(name);
    const first = data.order[0];
    state.chapter = first;
    state.node = data.chapters[first].start;
    start(state, 'fresh', first);
  });

  // mobile autoplay rules: unlock audio on the first gesture
  const unlock = () => {
    try { audio.unlock(); } catch (e) { console.warn(e); }
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  window.addEventListener('unhandledrejection', (e) => ui.fatal(e.reason));

  ui.showMenu(!!saves.load('auto'));
  document.body.dataset.ready = '1';
}

boot().catch((e) => {
  console.error(e);
  const p = document.querySelector('.loading-text');
  if (p) p.textContent = 'تعذّر تحميل اللعبة. أعد تحميل الصفحة.';
});
