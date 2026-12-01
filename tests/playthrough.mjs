// Real-browser playthrough (Playwright + Chromium). Plays the game through the actual UI to every ending,
// on a phone viewport and a desktop viewport (plus a small phone and a landscape phone), following example paths
// found by tests/sim.mjs. Fails on any console error, uncaught exception, failed request, or alert dialog.
//
// Usage: node tests/playthrough.mjs [dataPath] [--quick]
//   dataPath: 'tests/fixtures' (default while data/ has no story) or 'data'
//   --quick : one ending per viewport
// Screenshots: $SHOTS or /tmp/claude-0/-home-user-Tt/fe4e341e-2cbc-5e4e-bf89-83dd2056b156/scratchpad/shots/
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { loadData, simulate } from './sim.mjs';
import { ENDING_IDS } from '../js/endings.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const quick = args.includes('--quick');
const base = args.find((a) => !a.startsWith('--')) || (existsSync(join(ROOT, 'data/endings.json')) ? 'data' : 'tests/fixtures');
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-user-Tt/fe4e341e-2cbc-5e4e-bf89-83dd2056b156/scratchpad/shots';
const XSS = '"><img src=x onerror=alert(1)>';
// Files other builders may not have delivered yet: a 404 on these is allowed.
const OPTIONAL = [/^\/js\/art\.js$/, /^\/js\/audio\.js$/, /^\/css\/art\.css$/, /^\/assets\/audio\//];

/* ---------------- tiny static server (localhost only, no directory traversal) ---------------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.txt': 'text/plain' };
function serve() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      let p = decodeURIComponent(url.pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = normalize(join(ROOT, p));
      if (!file.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

/* ---------------- helpers ---------------- */
const data = loadData(base);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = [];

async function waitStep(page, after, timeout = 15000) {
  await page.waitForFunction((n) => Number(document.body.dataset.step || 0) > n, after, { timeout });
  return page.evaluate(() => ({ step: Number(document.body.dataset.step), wait: document.body.dataset.wait, node: document.body.dataset.node }));
}

async function shot(page, tag, name) {
  await page.screenshot({ path: join(SHOTS, `${tag}-${name}.png`) });
}

/** Solve or skip the open puzzle through the UI. */
async function doPuzzle(page, spec, result) {
  if (result === 'skip') {
    for (let i = 0; i < 3; i++) {
      if (spec.type === 'code') { await page.click('#puzzle .key[data-key="1"]'); await page.click('#puzzle .key[data-key="ok"]'); }
      else if (spec.type === 'wires') {
        const l = page.locator('#puzzle .wire-term[data-side="L"][data-wire="0"]');
        await l.click();
        await page.locator('#puzzle .wire-term[data-side="R"]:not([data-wire="0"])').first().click();
      } else {
        const n = spec.items.length;
        for (let k = n - 1; k >= 0; k--) await page.locator('#puzzle .order-pool .order-item', { hasText: spec.items[k] }).first().click();
        await page.click('#puzzle .order-check');
      }
    }
    await page.click('#puzzle .puzzle-skip');
    return;
  }
  if (spec.type === 'code') {
    for (const d of String(spec.answer)) await page.click(`#puzzle .key[data-key="${d}"]`);
    await page.click('#puzzle .key[data-key="ok"]');
  } else if (spec.type === 'wires') {
    const n = await page.locator('#puzzle .wire-term[data-side="L"]').count();
    for (let i = 0; i < n; i++) {
      await page.click(`#puzzle .wire-term[data-side="L"][data-wire="${i}"]`);
      await page.click(`#puzzle .wire-term[data-side="R"][data-wire="${i}"]`);
    }
  } else {
    for (const it of spec.items) await page.locator('#puzzle .order-pool .order-item', { hasText: it }).first().click();
    await page.click('#puzzle .order-check');
  }
}

/**
 * Play one path (from sim) in the UI, starting at the main menu. Returns the ending id shown.
 * opts: { name, tag, saveLoadAt, reloadAt, useHotspots, shots:Set }
 */
async function playPath(page, path, opts) {
  const { tag } = opts;
  const snap = async (name) => { if (!opts.shots.has(name)) { opts.shots.add(name); await shot(page, tag, name); } };
  let step = await page.evaluate(() => Number(document.body.dataset.step || 0));
  await page.click('#screen-menu [data-action="new"]');
  await page.fill('#name-input', opts.name);
  await snap('name');
  await page.click('#name-form button[type="submit"]');
  let p = 0;            // index into path
  let decisions = 0;
  for (let guard = 0; guard < 5000; guard++) {
    const st = await waitStep(page, step);
    step = st.step;
    const nodeId = st.node;
    const node = data.nodes.get(nodeId);
    const want = path[p];
    if (st.wait === 'ending') {
      const title = await page.textContent('#ending-title');
      const count = await page.textContent('#ending-count');
      await snap('ending');
      return { title, count };
    }
    if (st.wait === 'title') {
      await snap('titlecard');
      await sleep(700);
      await page.click('#title-card');
      continue;
    }
    // save/load or reload in the middle (exercises restore of the exact state)
    if (opts.saveLoadAt === decisions && st.wait !== 'title') {
      opts.saveLoadAt = -1;
      await page.click('#hud [data-action="pause"]');
      await snap('pause');
      await page.click('#ov-pause [data-action="save"]');
      await page.click('#saves-list [data-slot="1"]');
      const confirm = page.locator('#ov-confirm:not([hidden]) [data-action="yes"]');
      if (await confirm.count()) await confirm.click();
      await snap('saves');
      await page.click('#ov-saves [data-action="close"]');
      await page.click('#ov-pause [data-action="quit"]');
      await page.click('#ov-confirm [data-action="yes"]');
      await page.waitForSelector('#screen-menu:not([hidden])');
      await page.click('#screen-menu [data-action="load"]');
      await page.click('#saves-list [data-slot="1"]');
      continue;   // the restored node re-announces itself with a new step
    }
    if (opts.reloadAt === decisions) {
      opts.reloadAt = -1;
      await page.reload();
      await page.waitForSelector('body[data-ready="1"]');
      step = 0;
      await page.click('#screen-menu [data-action="continue"]');
      continue;
    }
    if (st.wait === 'say' || st.wait === 'slip') {
      const sayShot = st.wait === 'slip' ? 'slip' : node?.speaker === 'guardian' ? 'guardian' : 'say';
      if (!opts.shots.has(sayShot)) await sleep(900);     // let the scene fade in and some text type
      await snap(sayShot);
      if (await page.locator('#oxygen:not([hidden])').count()) await snap('oxygen');
      if (st.wait === 'slip') {
        if (!want || want.id !== nodeId || want.action.kind !== 'slip') throw new Error(`path mismatch at slip ${nodeId}`);
        if (want.action.caught) await page.click('#slip-tap');
        p++; decisions++;
        await page.click('#dialogue');                       // complete typing
        await page.waitForSelector('#advance-mark:not([hidden])', { timeout: 10000 });
        await page.click('#dialogue');
        continue;
      }
      await page.click('#dialogue');
      if (await page.locator('#advance-mark[hidden]').count()) await page.click('#dialogue');
      if (await page.evaluate((s) => Number(document.body.dataset.step) === s, step)) {
        // still on the same line: the first click only completed the typing
        await page.waitForSelector('#advance-mark:not([hidden])', { timeout: 5000 }).catch(() => {});
        if (await page.evaluate((s) => Number(document.body.dataset.step) === s, step)) await page.click('#dialogue');
      }
      continue;
    }
    if (!want || want.id !== nodeId) throw new Error(`path mismatch at ${nodeId} (${st.wait}); expected ${want && want.id}`);
    p++; decisions++;
    const a = want.action;
    if (a.kind === 'wait') {
      // let a timer act (timed choice default / oxygen running out)
      await snap('wait-' + st.wait);
      continue;
    }
    if (st.wait === 'choose') {
      await snap('choices');
      if (await page.locator('#choices .choice.locked').count()) await snap('choices-locked');
      if (await page.locator('#timer:not([hidden])').count()) await snap('timer');
      await page.click(`#choices .choice[data-index="${a.index}"]`);
    } else if (st.wait === 'puzzle') {
      await snap('puzzle-' + node.puzzle.type);
      await doPuzzle(page, node.puzzle, a.result);
    } else if (st.wait === 'explore') {
      await snap('explore');
      if (a.kind === 'exit') await page.click('#choices .choice.exit');
      else if (opts.useHotspots && await hotspotClickable(page, a.obj)) await page.click(`#hotspots .hotspot[data-obj="${a.obj}"]`);
      else {
        const name = data.scenes[node.scene].objects[a.obj].name;
        await page.locator('#choices .choice.spot', { hasText: name }).first().click();
      }
    } else throw new Error('unexpected wait ' + st.wait);
  }
  throw new Error('playthrough did not end');
}

/** True when the hotspot is shown and is the top element at its center (not covered by another hotspot/panel). */
function hotspotClickable(page, obj) {
  return page.evaluate((o) => {
    const h = document.querySelector(`#hotspots .hotspot[data-obj="${o}"]`);
    if (!h || h.hidden) return false;
    const r = h.getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!top && h.contains(top);
  }, obj);
}

async function checkLayout(page, tag) {
  // nothing may overflow the viewport horizontally
  const over = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const bad = [];
    document.querySelectorAll('#app *').forEach((el) => {
      if (el.closest('[hidden]') || el.closest('.scene-art') || el.closest('.title-art') || el.closest('.stage')) return;
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > w + 1 || r.left < -1)) bad.push(el.id || el.className || el.tagName);
    });
    return [...new Set(bad)].slice(0, 8);
  });
  if (over.length) failures.push(`${tag}: horizontal overflow: ${over.join(', ')}`);
}

async function runViewport(browser, origin, { tag, viewport, isMobile, hasTouch, endings, xssRun, saveLoad, reload, hotspots, extra = [] }) {
  const ctx = await browser.newContext({ viewport, isMobile, hasTouch, deviceScaleFactor: 1, locale: 'ar' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('dialog', async (d) => { errors.push('DIALOG FIRED: ' + d.message()); await d.dismiss(); });
  page.on('response', (r) => {
    const u = new URL(r.url());
    if (r.status() >= 400 && !OPTIONAL.some((re) => re.test(u.pathname))) errors.push(`HTTP ${r.status()} ${u.pathname}`);
  });
  const url = `${origin}/index.html${base === 'data' ? '' : '?data=' + encodeURIComponent(base)}`;
  await page.goto(url);
  await page.waitForSelector('body[data-ready="1"]');
  await shot(page, tag, 'menu');
  await checkLayout(page, tag + ' menu');
  // settings + gallery screens
  await page.click('#screen-menu [data-action="settings"]');
  await page.click('#ov-settings .seg[data-set="textSpeed"] [data-val="2"]');
  await shot(page, tag, 'settings');
  await checkLayout(page, tag + ' settings');
  await page.click('#ov-settings [data-action="close"]');

  const shots = new Set();
  const results = [];
  for (let i = 0; i < endings.length; i++) {
    const e = endings[i];
    const path = paths[e];
    const name = xssRun === i ? XSS : 'سارة';
    const res = await playPath(page, path, {
      tag, name, shots, useHotspots: hotspots,
      saveLoadAt: saveLoad === i ? Math.min(4, path.length - 1) : -1,
      reloadAt: reload === i ? Math.min(2, path.length - 1) : -1,
    });
    const expect = data.endings[e].title;
    if (res.title !== expect) failures.push(`${tag}: expected ending «${expect}» got «${res.title}»`);
    results.push(`${e}:${res.count}`);
    if (xssRun === i) {
      const imgs = await page.locator('img').count();
      if (imgs) failures.push(`${tag}: XSS name produced ${imgs} <img> element(s)`);
      const logged = await page.evaluate(() => document.body.innerHTML.includes('<img src=x'));
      if (logged) failures.push(`${tag}: raw markup found in DOM`);
    }
    if (i === 0) {
      // journal + log during a finished run are visible from the ending screen's gallery only; check gallery
      await page.click('#screen-ending [data-action="gallery"]');
      await shot(page, tag, 'gallery');
      await page.click('#ov-gallery [data-action="close"]');
    }
    await page.click('#screen-ending [data-action="menu"]');
    await page.waitForSelector('#screen-menu:not([hidden])');
  }
  // extra scripted paths (fixtures only): order puzzle, puzzle skip, timed-choice default, oxygen expiry
  for (const x of extra) {
    const res = await playPath(page, x.path, { tag, name: 'سارة', shots, useHotspots: hotspots, saveLoadAt: -1, reloadAt: -1 });
    if (res.title !== data.endings[x.ending].title) failures.push(`${tag}: extra path ${x.name}: got «${res.title}»`);
    results.push(`${x.name}:ok`);
    await page.click('#screen-ending [data-action="menu"]');
    await page.waitForSelector('#screen-menu:not([hidden])');
  }
  // in-game overlays: journal, log (start a game and open them)
  await page.click('#screen-menu [data-action="new"]');
  await page.fill('#name-input', 'سارة');
  await page.click('#name-form button[type="submit"]');
  await page.waitForFunction(() => document.body.dataset.wait === 'say', null, { timeout: 15000 });
  await checkLayout(page, tag + ' game');
  await page.keyboard.press('j');
  await page.waitForSelector('#ov-journal:not([hidden])');
  await shot(page, tag, 'journal');
  await page.keyboard.press('Escape');
  await page.keyboard.press('l');
  await page.waitForSelector('#ov-log:not([hidden])');
  await shot(page, tag, 'log');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#ov-pause:not([hidden])');
  await page.keyboard.press('Escape');
  failures.push(...errors.map((e) => `${tag}: ${e}`));
  console.log(`${errors.length ? 'FAIL' : 'ok  '} ${tag} ${viewport.width}x${viewport.height}: ${results.join('  ')}`);
  await ctx.close();
}

/* ---------------- main ---------------- */
const sim = simulate(data, { exclude: ['expire'] });
const paths = sim.found;
const missing = ENDING_IDS.filter((e) => !paths[e]);
if (missing.length) { console.log('SIM could not find paths for: ' + missing.join(', ')); process.exitCode = 1; }
const endings = ENDING_IDS.filter((e) => paths[e]);
const A = (id, action) => ({ id, action });
const C = (id, index) => A(id, { kind: 'choice', index });
// Hand-written fixture paths for features the shortest paths do not touch.
const FIXTURE_EXTRA = base !== 'tests/fixtures' ? [] : [
  { name: 'order+skip', ending: 'silence', path: [A('c1_003', { kind: 'slip', caught: false }), C('c1_006', 0), A('c1_010', { kind: 'spot', obj: 'wall_panel' }),
    A('c1_012', { kind: 'puzzle', result: 'skip' }), A('c1_010', { kind: 'spot', obj: 'my_pod' }), A('c1_010', { kind: 'exit' }), C('c1_021', 1),
    A('c1_023', { kind: 'puzzle', result: 'success' }), C('c1_031', 2), C('c5_002', 1), C('c6_002', 2)] },
  { name: 'timer+oxygen-expiry', ending: 'silence', path: [A('c1_003', { kind: 'slip', caught: false }), C('c1_006', 0), A('c1_010', { kind: 'spot', obj: 'wall_panel' }),
    A('c1_012', { kind: 'puzzle', result: 'success' }), A('c1_010', { kind: 'spot', obj: 'my_pod' }), A('c1_010', { kind: 'exit' }), A('c1_021', { kind: 'wait' }),
    A('c1_023', { kind: 'wait' }), C('c1_031', 2), C('c5_002', 1), C('c6_002', 2)] },
];
await mkdir(SHOTS, { recursive: true });
const server = await serve();
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
console.log(`data: ${base}   shots: ${SHOTS}`);
try {
  await runViewport(browser, origin, { tag: 'phone', viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true,
    endings: quick ? endings.slice(0, 1) : endings, xssRun: 0, saveLoad: 1 % endings.length, reload: 2 % endings.length, hotspots: true });
  await runViewport(browser, origin, { tag: 'desktop', viewport: { width: 1366, height: 800 }, isMobile: false, hasTouch: false,
    endings: quick ? endings.slice(-1) : [...endings].reverse(), xssRun: 1, saveLoad: 0, reload: -1, hotspots: true, extra: quick ? [] : FIXTURE_EXTRA });
  await runViewport(browser, origin, { tag: 'small', viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true,
    endings: endings.slice(0, 1), xssRun: -1, saveLoad: -1, reload: -1, hotspots: false });
  await runViewport(browser, origin, { tag: 'landscape', viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true,
    endings: endings.slice(-1), xssRun: -1, saveLoad: -1, reload: -1, hotspots: true });
} catch (e) {
  failures.push('exception: ' + (e.stack || e.message));
} finally {
  await browser.close();
  server.close();
}
if (failures.length) { failures.forEach((f) => console.log('FAIL ' + f)); console.log('PLAYTHROUGH FAIL'); process.exit(1); }
console.log(`PLAYTHROUGH OK: ${endings.length} endings reachable${quick ? " (quick: one per viewport)" : ""}, no console errors, no dialogs`);
