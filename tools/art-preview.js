// Art preview (dev tool). Renders every scene, portrait, guardian state, title art, lights and fx.
import { sceneSVG, portraitSVG, guardianSVG, titleSVG, SCENES, CHARACTERS, EXPRESSIONS } from '../js/art.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// Our own trusted SVG strings only (from js/art.js).
const svgEl = (markup) => { const t = document.createElement('template'); t.innerHTML = markup; return t.content.firstElementChild; };

const NS = 'http://www.w3.org/2000/svg';
function rectsOverlay(objects) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 1600 900'); s.setAttribute('preserveAspectRatio', 'xMidYMid slice'); s.setAttribute('class', 'rects');
  for (const [id, o] of Object.entries(objects || {})) {
    const [x, y, w, h] = o.rect;
    const r = document.createElementNS(NS, 'rect');
    for (const [k, v] of Object.entries({ x, y, width: w, height: h, fill: 'rgba(255,220,0,.08)', stroke: '#ffd400', 'stroke-width': 3, 'stroke-dasharray': '10 6' })) r.setAttribute(k, v);
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x + 6); t.setAttribute('y', y + 26); t.setAttribute('fill', '#ffd400'); t.setAttribute('font-size', '24');
    t.textContent = id;
    s.append(r, t);
  }
  return s;
}

async function main() {
  let data = {};
  try { data = await (await fetch('../data/scenes.json')).json(); } catch (e) { console.warn('scenes.json not loaded', e); }
  for (const id of SCENES) {
    const fig = el('figure'); fig.id = `scene-${id}`;
    const box = el('div', 'box');
    box.append(svgEl(sceneSVG(id)), rectsOverlay(data[id] && data[id].objects));
    fig.append(box, el('figcaption', '', `${id} — ${data[id] ? data[id].name : ''}`));
    $('scenes').append(fig);
  }
  const pg = $('portraits');
  pg.append(el('div', 'hd', ''));
  for (const ex of EXPRESSIONS) pg.append(el('div', 'hd', ex));
  for (const c of CHARACTERS) {
    pg.append(el('div', 'hd', c));
    for (const ex of EXPRESSIONS) { const cell = el('div', 'cell'); cell.id = `p-${c}-${ex}`; cell.append(svgEl(portraitSVG(c, ex))); pg.append(cell); }
  }
  pg.append(el('div', 'hd', 'dim'));
  for (const c of CHARACTERS) { const cell = el('div', 'cell'); cell.append(svgEl(portraitSVG(c, 'neutral', { dim: true }))); pg.append(cell); }
  for (const st of ['idle', 'speaking']) { const cell = el('div', 'cell'); cell.id = `g-${st}`; cell.append(svgEl(guardianSVG(st))); $('guardian').append(cell); }
  const tb = el('div', 'box'); tb.id = 'title-art'; tb.append(svgEl(titleSVG())); $('title').append(tb);

  const modes = ['lights-normal', 'lights-alarm', 'lights-dark', 'lights-flicker', 'fx-shake', 'fx-flash', 'fx-glitch', 'fx-fade'];
  const demos = [];
  for (const m of modes) {
    const fig = el('figure'); const box = el('div', 'box'); box.id = `demo-${m}`;
    box.classList.add(m.startsWith('lights') ? m : 'lights-normal');
    box.append(svgEl(sceneSVG(m === 'lights-dark' ? 'corridor' : 'hall')));
    fig.append(box, el('figcaption', '', m)); $('lights').append(fig);
    demos.push([m, box]);
    if (m.startsWith('fx')) {
      const b = el('button', '', `شغّل ${m}`); b.type = 'button';
      b.addEventListener('click', () => { box.classList.remove(m); void box.offsetWidth; box.classList.add(m); });
      $('fxbar').append(b);
    }
  }
  const p = el('div', 'cell'); p.style.width = '160px'; p.style.aspectRatio = '2/3'; p.id = 'demo-portrait';
  p.append(svgEl(portraitSVG('yusuf', 'smile')));
  const pb = el('button', '', 'غلتش على يوسف'); pb.type = 'button';
  pb.addEventListener('click', () => { p.classList.remove('fx-glitch'); void p.offsetWidth; p.classList.add('fx-glitch'); });
  $('fxbar').append(pb); $('lights').append(p);

  $('toggleRects').addEventListener('click', () => document.body.classList.toggle('show-rects'));
  if (location.hash.includes('rects')) document.body.classList.add('show-rects');
  document.body.dataset.ready = '1';
}
main();
