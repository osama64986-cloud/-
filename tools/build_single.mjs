// Builds a single self-contained HTML file of the game (code, data, styles, font inlined),
// for hosts that cannot serve the separate files (e.g. a claude.ai artifact page).
// Usage: node tools/build_single.mjs <path-to-esbuild-binary> <out.html>
// Real audio files are not embedded: the procedural audio is used instead.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [esbuild, out] = process.argv.slice(2);
if (!esbuild || !out) { console.error('usage: node tools/build_single.mjs <esbuild> <out.html>'); process.exit(2); }
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

// 1) data files, keyed exactly as js/main.js requests them
const files = {};
const add = (p) => { files[p] = JSON.parse(read(p)); };
['data/registry.json', 'data/scenes.json', 'data/chapters/index.json', 'data/endings.json', 'data/clues.json', 'data/characters.json'].forEach(add);
for (const id of files['data/chapters/index.json'].order) add(`data/chapters/${id}.json`);

// 2) bundle entry: globals first, then the game
const tmp = mkdtempSync(join(tmpdir(), 'mirror-'));
writeFileSync(join(tmp, 'files.js'), `globalThis.__MIRROR_FILES = ${JSON.stringify(files)};\n`);
writeFileSync(join(tmp, 'mods.js'),
  `import * as art from ${JSON.stringify(join(ROOT, 'js/art.js'))};\n` +
  `import * as audio from ${JSON.stringify(join(ROOT, 'js/audio.js'))};\n` +
  `globalThis.__MIRROR_MODULES = { './art.js': art, './audio.js': audio };\n`);
writeFileSync(join(tmp, 'entry.js'),
  `import './files.js';\nimport './mods.js';\nimport ${JSON.stringify(join(ROOT, 'js/main.js'))};\n`);
const bundle = execFileSync(esbuild, [join(tmp, 'entry.js'), '--bundle', '--format=iife', '--minify',
  '--target=es2020', '--define:import.meta.url=document.baseURI'], { encoding: 'utf8', maxBuffer: 64 << 20 });

// 3) styles with the font inlined
const font = (f) => `url(data:font/woff2;base64,${readFileSync(join(ROOT, 'assets/fonts', f)).toString('base64')})`;
const css = read('css/style.css')
  .replace(/url\(\.\.\/assets\/fonts\/([^)]+\.woff2)\)/g, (_, f) => font(f)) + '\n' + read('css/art.css');

// 4) page: same markup, external references replaced by inline copies
let html = read('index.html')
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '')
  .replace(/<link rel="preload"[^>]*>\n?/, '')
  .replace(/<link rel="stylesheet" href="css\/style.css">/, () => `<style>${css}</style>`)
  .replace(/<script type="module" src="js\/main.js"><\/script>\n?/, '');
const safe = bundle.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
html = html.replace('</body>', () => `<script>${safe}</script>\n</body>`);
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);
