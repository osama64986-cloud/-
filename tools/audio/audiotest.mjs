import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire('/usr/lib/node_modules/');
let playwright; try { playwright = require('playwright'); } catch { playwright = (await import('playwright')).default; }
const ROOT = '/home/user/-';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
const srv = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
}).listen(0);
const port = srv.address().port;
const browser = await playwright.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [], warns = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warns.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
page.on('dialog', (d) => { errors.push('dialog'); d.dismiss(); });
await page.goto(`http://localhost:${port}/tools/audio-preview.html`);
await page.waitForSelector('#sfx button');
await page.click('#unlock');
const res = await page.evaluate(async () => {
  const { audio, audioDebug } = await import('../js/audio.js');
  const out = { state: null, calls: 0 };
  await audio.unlock();
  out.state = audioDebug.state();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const id of audioDebug.ids.music) { audio.music(id); await sleep(250); out.calls++; }
  await sleep(1500); out.lastMusic = audioDebug.state();
  audio.music('menu'); await sleep(1500); out.menu = audioDebug.state();
  audio.music('stop');
  for (const id of audioDebug.ids.sfx) { audio.sfx(id); await sleep(60); out.calls++; }
  for (const sp of audioDebug.ids.speakers) { audio.line(sp, 'نص تجريبي للاختبار', 'fear'); for (let i = 0; i < 5; i++) { audio.blip(sp); await sleep(50); } out.calls++; }
  audio.setVolumes({ master: 0.5, music: 0.2, sfx: 1, voice: 0.3 });
  audio.oxygen(0.8); await sleep(300); audio.oxygen(0.1); await sleep(600); audio.oxygen(null);
  // unknown ids must only warn
  audio.music('nope'); audio.sfx('nope'); audio.blip('nope'); audio.line('nope', 'x');
  audio.setVolumes(null); audio.oxygen('bad');
  await sleep(2500);
  out.files = await audioDebug.checkFiles();
  out.render = {};
  const jobs = [];
  for (const id of audioDebug.ids.music) jobs.push(['music', id, 8]);
  for (const id of audioDebug.ids.sfx) jobs.push(['sfx', id, 4.5]);
  for (const sp of ['layla', 'karim', 'hashim', 'yusuf', 'player', 'radio']) jobs.push(['blip', sp, 1]);
  jobs.push(['guardian', 'أنا أسمعكم جميعاً. لا مكان تختبئون فيه.', 4]);
  jobs.push(['oxygen', '0.9', 4]); jobs.push(['oxygen', '0.1', 4]);
  for (const [k, id, s] of jobs) { try { out.render[k + ':' + id.slice(0, 12)] = await audioDebug.render(k, id, s); } catch (e) { out.render[k + ':' + id] = { error: String(e) }; } }
  return out;
});
console.log('state', JSON.stringify(res.state), 'menu', JSON.stringify(res.menu), 'calls', res.calls);
const bad = res.files.filter((f) => f.status !== 200 || !f.ok);
console.log('files checked', res.files.length, 'failed', bad.length, bad.map((b) => b.path + ' ' + b.status + ' ' + b.error).join('; '));
let renderBad = 0;
for (const [k, v] of Object.entries(res.render)) {
  const flag = v.error ? 'ERROR ' + v.error : v.peak >= 1 ? 'CLIP' : (v.peak < 0.02 || v.rms < 0.0008) ? 'SILENT' : 'ok';
  if (flag !== 'ok') renderBad++;
  console.log(k.padEnd(22), flag.padEnd(6), 'peak', v.peak?.toFixed(3), 'rms', v.rms?.toFixed(4));
}
console.log('console errors:', errors.length, errors.slice(0, 5));
console.log('warnings:', warns);
await browser.close(); srv.close();
process.exit(errors.length || bad.length || renderBad ? 1 : 0);
