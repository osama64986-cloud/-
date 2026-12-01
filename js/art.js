// js/art.js — procedural SVG art for «مرآة» (visual builder).
// Pure functions returning SVG markup strings built ONLY from our own constants (never user input).
// Scenes: 1600x900 viewBox (objects drawn inside the rects of data/scenes.json).
// Portraits / guardian: 400x600 viewBox, bust bottom-anchored.
// Every SVG gets a unique id prefix so gradients / clipPaths never collide on the page.

export const SCENES = ['black', 'pods', 'hall', 'corridor', 'lab', 'control', 'oxygen', 'door', 'dark',
  'mirror_room', 'tunnel', 'surface', 'city'];
export const CHARACTERS = ['layla', 'karim', 'hashim', 'yusuf'];
export const EXPRESSIONS = ['neutral', 'smile', 'sad', 'fear', 'anger', 'blank'];

// ---------------------------------------------------------------- palette
const C = {
  abyss: '#03070d', deep: '#06101b', navy: '#0a1a2a', blue: '#10283d', steel: '#1a3a52', mist: '#2c5670',
  green: '#3d6b5e', sage: '#5f8f7e', pale: '#9cc4b4', glow: '#bfe6d6', white: '#e4efe9',
  rust: '#6e4630', rust2: '#8c5a3a', red: '#c8322b', redGlow: '#ff4a3d', amber: '#d9a441',
};

// ---------------------------------------------------------------- utils
let SEQ = 0;
const pref = (k) => `m${k}${(++SEQ).toString(36)}_`;
const f = (n) => Math.round(n * 10) / 10;

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stops(list) {
  return list.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
}
const lg = (id, x1, y1, x2, y2, s) =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
const lgU = (id, x1, y1, x2, y2, s) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
const rg = (id, cx, cy, r, s, fx, fy) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${fx != null ? ` fx="${fx}" fy="${fy}"` : ''}>${stops(s)}</radialGradient>`;
const rgU = (id, cx, cy, r, s) =>
  `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops(s)}</radialGradient>`;

// Shared glitch filters (only rendered while an ancestor has .fx-glitch).
function glitchDefs(P) {
  return `<filter id="${P}gr" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"/></filter>` +
    `<filter id="${P}gb" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"/></filter>`;
}
function glitchLayer(P) {
  return `<g class="art-glitch-layer" aria-hidden="true"><use href="#${P}c" class="art-glitch-r" filter="url(#${P}gr)"/><use href="#${P}c" class="art-glitch-b" filter="url(#${P}gb)"/></g>`;
}

function svgWrap(P, w, h, cls, defs, body, after = '', aspect = 'xMidYMid slice') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="${aspect}" class="${cls}" aria-hidden="true" focusable="false">` +
    `<defs>${defs}${glitchDefs(P)}</defs><g id="${P}c">${body}</g>${glitchLayer(P)}${after}</svg>`;
}

// ---------------------------------------------------------------- scene context + helpers
function ctx(id) {
  const P = pref('s');
  const S = { P, r: rng(hashStr(id)), defs: [] };
  S.d = (s) => { S.defs.push(s); };
  S.rand = (a, b) => a + (b - a) * S.r();
  S.pick = (arr) => arr[Math.floor(S.r() * arr.length)];
  // common defs
  S.d(lg(`${P}pipeH`, 0, 0, 0, 1, [[0, '#4f6f78'], [0.25, '#9fb8b6'], [0.45, '#3e5a64'], [1, '#0c1820']]));
  S.d(lg(`${P}pipeV`, 0, 0, 1, 0, [[0, '#0c1820'], [0.35, '#4f6f78'], [0.55, '#9fb8b6'], [0.75, '#3e5a64'], [1, '#0c1820']]));
  S.d(lg(`${P}cone`, 0, 0, 0, 1, [[0, C.glow, 0.32], [0.55, C.pale, 0.08], [1, C.pale, 0]]));
  S.d(lg(`${P}coneR`, 0, 0, 0, 1, [[0, C.redGlow, 0.35], [1, C.red, 0]]));
  S.d(rg(`${P}vig`, 0.5, 0.5, 0.75, [[0.45, '#000', 0], [0.85, '#000', 0.55], [1, '#000', 0.85]]));
  S.d(rg(`${P}glowG`, 0.5, 0.5, 0.5, [[0, C.glow, 0.7], [0.4, C.sage, 0.25], [1, C.sage, 0]]));
  S.d(rg(`${P}glowR`, 0.5, 0.5, 0.5, [[0, C.redGlow, 0.85], [0.35, C.red, 0.35], [1, C.red, 0]]));
  S.d(rg(`${P}glowW`, 0.5, 0.5, 0.5, [[0, '#ffffff', 0.9], [0.3, C.glow, 0.35], [1, C.glow, 0]]));
  S.d(rg(`${P}glowA`, 0.5, 0.5, 0.5, [[0, '#ffd88a', 0.8], [0.4, C.amber, 0.25], [1, C.amber, 0]]));
  S.d(rg(`${P}water`, 0.45, 0.35, 0.7, [[0, '#1d5a6a'], [0.45, '#0b2a3a'], [1, '#020a12']]));
  S.d(lg(`${P}glass`, 0, 0, 1, 1, [[0, '#cfe8e0', 0.22], [0.4, '#9cc4b4', 0.05], [0.6, '#9cc4b4', 0.02], [1, '#cfe8e0', 0.14]]));
  S.d(lg(`${P}metal`, 0, 0, 1, 0, [[0, '#1b2f3d'], [0.5, '#2f4b5b'], [1, '#142430']]));
  S.d(lg(`${P}shadowB`, 0, 0, 0, 1, [[0, '#000', 0], [1, '#000', 0.6]]));
  return S;
}

const vignette = (S) => `<rect width="1600" height="900" fill="url(#${S.P}vig)"/>`;

function grimeStreaks(S, x, y, w, h, n, color = C.rust2, op = 0.22) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const sx = x + S.r() * w, sy = y + S.r() * h * 0.5, len = 30 + S.r() * h * 0.6;
    const wob = S.rand(-6, 6), wd = S.rand(1.5, 5);
    o += `<path d="M${f(sx)},${f(sy)} q${f(wob)},${f(len * 0.5)} ${f(wob * 0.4)},${f(len)}" stroke="${color}" stroke-width="${f(wd)}" stroke-linecap="round" fill="none" opacity="${f(op * S.rand(0.4, 1) * 100) / 100}"/>`;
  }
  return o;
}
function stains(S, x, y, w, h, n, color = '#000', op = 0.18) {
  let o = '';
  for (let i = 0; i < n; i++) {
    o += `<ellipse cx="${f(x + S.r() * w)}" cy="${f(y + S.r() * h)}" rx="${f(S.rand(8, 60))}" ry="${f(S.rand(4, 26))}" fill="${color}" opacity="${f(op * S.rand(0.3, 1) * 100) / 100}"/>`;
  }
  return o;
}
function condensation(S, x, y, w, h, n) {
  let o = '<g fill="#cfe8e0">';
  for (let i = 0; i < n; i++) {
    const cx = x + S.r() * w, cy = y + S.r() * h, r = S.rand(0.8, 2.6);
    o += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" opacity="${f(S.rand(0.12, 0.4) * 100) / 100}"/>`;
    if (S.r() < 0.12) o += `<rect x="${f(cx - 0.6)}" y="${f(cy)}" width="1.2" height="${f(S.rand(10, 40))}" opacity="0.15"/>`;
  }
  return o + '</g>';
}
function rivetsRow(x1, y, x2, step, fill = '#0a141c', hl = '#4f6f78') {
  let o = '';
  for (let x = x1; x <= x2; x += step) o += `<circle cx="${f(x)}" cy="${f(y)}" r="3" fill="${fill}"/><circle cx="${f(x - 0.8)}" cy="${f(y - 0.8)}" r="1.2" fill="${hl}" opacity=".7"/>`;
  return o;
}
function panels(S, x, y, w, h, cols, rows, base = C.blue, seam = '#050c13') {
  let o = '';
  const pw = w / cols, ph = h / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const px = x + i * pw, py = y + j * ph;
    o += `<rect x="${f(px + 2)}" y="${f(py + 2)}" width="${f(pw - 4)}" height="${f(ph - 4)}" fill="${base}" opacity="${f(S.rand(0.55, 1) * 100) / 100}"/>`;
    o += `<path d="M${f(px + 3)},${f(py + ph - 3)} V${f(py + 3)} H${f(px + pw - 3)}" stroke="#7fa8a0" stroke-opacity=".12" fill="none"/>`;
    o += rivetsRow(px + 10, py + 10, px + pw - 9, pw - 20, seam);
  }
  for (let i = 0; i <= cols; i++) o += `<rect x="${f(x + i * pw - 2)}" y="${y}" width="4" height="${h}" fill="${seam}" opacity=".8"/>`;
  for (let j = 0; j <= rows; j++) o += `<rect x="${x}" y="${f(y + j * ph - 2)}" width="${w}" height="4" fill="${seam}" opacity=".8"/>`;
  return o;
}
function pipeH(S, x1, x2, y, r) {
  let o = `<rect x="${x1}" y="${f(y - r)}" width="${x2 - x1}" height="${2 * r}" fill="url(#${S.P}pipeH)"/>`;
  for (let x = x1 + 60 + S.r() * 80; x < x2 - 20; x += 180 + S.r() * 160) {
    o += `<rect x="${f(x)}" y="${f(y - r - 4)}" width="14" height="${2 * r + 8}" rx="2" fill="url(#${S.P}pipeH)" stroke="#050c13" stroke-width="1.5"/>`;
  }
  return o;
}
function pipeV(S, x, y1, y2, r) {
  let o = `<rect x="${f(x - r)}" y="${y1}" width="${2 * r}" height="${y2 - y1}" fill="url(#${S.P}pipeV)"/>`;
  for (let y = y1 + 50 + S.r() * 60; y < y2 - 20; y += 160 + S.r() * 140) {
    o += `<rect x="${f(x - r - 4)}" y="${f(y)}" width="${2 * r + 8}" height="12" rx="2" fill="url(#${S.P}pipeV)" stroke="#050c13" stroke-width="1.5"/>`;
  }
  return o;
}
// ceiling lamp + volumetric cone
function lamp(S, x, y, w, coneW, coneH, cls = 'art-flick', red = false) {
  const g = red ? `${S.P}coneR` : `${S.P}cone`;
  return `<g class="${cls}"><path d="M${f(x - w / 2)},${y} L${f(x + w / 2)},${y} L${f(x + coneW / 2)},${y + coneH} L${f(x - coneW / 2)},${y + coneH} Z" fill="url(#${g})"/>` +
    `<ellipse cx="${x}" cy="${y + 2}" rx="${f(w * 0.9)}" ry="${f(w * 0.35)}" fill="url(#${S.P}${red ? 'glowR' : 'glowW'})"/>` +
    `<rect x="${f(x - w / 2)}" y="${y - 8}" width="${w}" height="10" rx="3" fill="${red ? '#ffb0a0' : '#e6fff5'}" opacity=".85"/></g>` +
    `<rect x="${f(x - w / 2 - 6)}" y="${y - 14}" width="${w + 12}" height="8" rx="2" fill="#0d1a24"/>`;
}
function particles(S, x, y, w, h, n, cls = 'art-drift', color = '#bfe6d6', rmax = 2.2) {
  let o = `<g class="${cls}">`;
  for (let i = 0; i < n; i++) {
    o += `<circle cx="${f(x + S.r() * w)}" cy="${f(y + S.r() * h)}" r="${f(S.rand(0.6, rmax))}" fill="${color}" opacity="${f(S.rand(0.15, 0.55) * 100) / 100}"/>`;
  }
  return o + '</g>';
}
function bubbles(S, x, y, w, h, n) {
  let o = '';
  for (let k = 0; k < 2; k++) {
    o += `<g class="art-bubbles" style="animation-delay:${-k * 4}s">`;
    for (let i = 0; i < n; i++) {
      const r = S.rand(1.5, 5);
      o += `<circle cx="${f(x + S.r() * w)}" cy="${f(y + S.r() * h)}" r="${f(r)}" fill="none" stroke="#cfe8e0" stroke-width="1" opacity="${f(S.rand(0.2, 0.5) * 100) / 100}"/>`;
    }
    o += '</g>';
  }
  return o;
}
// wavy caustic lines (drawn into a region, animated by CSS)
function caustics(S, x, y, w, h, n, op = 0.12) {
  let o = `<g class="art-caustic" opacity="${op}" fill="none" stroke="#bfe6d6" stroke-linecap="round">`;
  for (let i = 0; i < n; i++) {
    const sx = x + S.r() * w, sy = y + S.r() * h, l = S.rand(40, 120);
    o += `<path d="M${f(sx)},${f(sy)} q${f(l / 4)},${f(S.rand(-14, 14))} ${f(l / 2)},0 t${f(l / 2)},0" stroke-width="${f(S.rand(1, 3))}"/>`;
  }
  return o + '</g>';
}
// porthole looking into the dark sea
function porthole(S, cx, cy, r, opt = {}) {
  const id = `${S.P}ph${f(cx)}_${f(cy)}`.replace(/\./g, '');
  S.d(`<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`);
  let o = `<circle cx="${cx}" cy="${cy}" r="${r + r * 0.22}" fill="#0d1a24"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r + r * 0.22}" fill="none" stroke="#3e5a64" stroke-width="${f(r * 0.06)}" opacity=".7"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r + r * 0.08}" fill="#1a2d3a"/>`;
  for (let a = 0; a < 12; a++) {
    const t = (a / 12) * Math.PI * 2;
    o += `<circle cx="${f(cx + Math.cos(t) * r * 1.13)}" cy="${f(cy + Math.sin(t) * r * 1.13)}" r="${f(r * 0.03 + 1)}" fill="#05090d"/>`;
  }
  o += `<g clip-path="url(#${id})"><rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="url(#${S.P}water)"/>`;
  // light shafts from far above
  o += `<g class="art-caustic" opacity=".5"><path d="M${f(cx - r * 0.4)},${cy - r} l${f(r * 0.25)},0 l${f(r * 0.5)},${f(r * 2)} l${f(-r * 0.5)},0 Z" fill="#9cc4b4" opacity=".12"/>` +
    `<path d="M${f(cx + r * 0.1)},${cy - r} l${f(r * 0.12)},0 l${f(r * 0.4)},${f(r * 2)} l${f(-r * 0.3)},0 Z" fill="#9cc4b4" opacity=".08"/></g>`;
  if (opt.fish) {
    o += `<path d="M${f(cx + r * 0.2)},${f(cy + r * 0.15)} q${f(r * 0.18)},${f(-r * 0.1)} ${f(r * 0.4)},0 l${f(r * 0.1)},${f(-r * 0.06)} l0,${f(r * 0.12)} l${f(-r * 0.1)},${f(-r * 0.06)} q${f(-r * 0.22)},${f(r * 0.1)} ${f(-r * 0.4)},0 Z" fill="#020609" opacity=".75"/>`;
  }
  if (opt.shape) { // something huge and vague passing by
    o += `<ellipse cx="${f(cx - r * 0.3)}" cy="${f(cy + r * 0.55)}" rx="${f(r * 0.9)}" ry="${f(r * 0.3)}" fill="#010407" opacity=".6"/>`;
  }
  o += particles(S, cx - r, cy - r, 2 * r, 2 * r, Math.round(r / 4), 'art-drift', '#cfe8e0', 1.8);
  o += `<rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" fill="url(#${S.P}glass)"/>`;
  o += condensation(S, cx - r, cy - r, 2 * r, 2 * r, Math.round(r / 2.5));
  o += `<path d="M${f(cx - r * 0.75)},${f(cy - r * 0.2)} A${f(r * 0.8)},${f(r * 0.8)} 0 0 1 ${f(cx - r * 0.1)},${f(cy - r * 0.78)}" stroke="#e4efe9" stroke-opacity=".22" stroke-width="${f(r * 0.05)}" fill="none" stroke-linecap="round"/>`;
  o += `</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#05090d" stroke-width="${f(r * 0.05)}"/>`;
  return o;
}
// a glowing screen with fake text lines
function screen(S, x, y, w, h, opt = {}) {
  const col = opt.color || C.pale;
  let o = `<rect x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="5" fill="#0a141c" stroke="#24404e" stroke-width="2"/>`;
  o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${opt.bg || '#0b2228'}"/>`;
  o += `<g class="art-glow" style="animation-delay:${f(-S.r() * 4)}s">`;
  o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${col}" opacity=".07"/>`;
  if (opt.content) o += opt.content;
  else {
    const lines = Math.max(2, Math.floor((h - 16) / 12));
    for (let i = 0; i < lines; i++) {
      const lw = (w - 20) * S.rand(0.25, 0.95);
      o += `<rect x="${f(x + w - 10 - lw)}" y="${f(y + 10 + i * 12)}" width="${f(lw)}" height="4" rx="2" fill="${col}" opacity="${f(S.rand(0.25, 0.7) * 100) / 100}"/>`;
    }
  }
  o += '</g>';
  // scanlines + glare
  o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${S.P}glass)" opacity=".6"/>`;
  return o;
}
function hazard(S, x, y, w, h) {
  const id = `${S.P}hz${x}_${y}_${w}`;
  S.d(`<pattern id="${id}" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="20" height="40" fill="#b58a2e"/><rect x="20" width="20" height="40" fill="#141414"/></pattern>`);
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id})" opacity=".55"/>`;
}
function led(x, y, color, cls = 'art-blink', r = 4, delay = 0) {
  return `<g class="${cls}" style="animation-delay:${delay}s"><circle cx="${x}" cy="${y}" r="${r * 3}" fill="${color}" opacity=".18"/><circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/></g>`;
}
// perspective floor (grating) from y0 to 900, vanishing point vx
function floor(S, y0, vx = 800, base = '#0a1722') {
  const id = `${S.P}floor`;
  S.d(lg(id, 0, 0, 0, 1, [[0, '#04090f'], [0.25, base], [1, '#0d2030']]));
  let o = `<rect x="0" y="${y0}" width="1600" height="${900 - y0}" fill="url(#${id})"/>`;
  o += `<g stroke="#2c4a58" stroke-opacity=".35" stroke-width="1.5">`;
  for (let i = -16; i <= 16; i++) {
    const xb = vx + i * 140;
    o += `<line x1="${f(vx + i * 22)}" y1="${y0}" x2="${f(xb)}" y2="900"/>`;
  }
  for (let k = 1; k < 9; k++) {
    const t = Math.pow(k / 9, 1.8), y = y0 + (900 - y0) * t;
    o += `<line x1="0" y1="${f(y)}" x2="1600" y2="${f(y)}" stroke-opacity="${f((0.1 + t * 0.3) * 100) / 100}"/>`;
  }
  o += '</g>';
  o += `<rect x="0" y="${y0 - 3}" width="1600" height="6" fill="#020507"/>`;
  return o;
}
function wallBg(S, top, bottom, a = '#0d2232', b = '#081521', id = 'wall') {
  S.d(lg(`${S.P}${id}`, 0, 0, 0, 1, [[0, '#040a11'], [0.25, a], [0.8, b], [1, '#03080d']]));
  return `<rect x="0" y="${top}" width="1600" height="${bottom - top}" fill="url(#${S.P}${id})"/>`;
}

// lights / fx overlays (outside the glitch copy, toggled by CSS classes on the engine's container)
function overlays(S, darkX = 800, darkY = 560) {
  const P = S.P;
  S.d(rg(`${P}alarm`, 0.5, 0.45, 0.8, [[0, C.red, 0.08], [0.6, C.red, 0.3], [1, '#5a0505', 0.65]]));
  S.d(rgU(`${P}dark`, darkX, darkY, 760, [[0, '#000', 0.55], [0.28, '#000', 0.86], [0.6, '#000', 0.96], [1, '#000', 0.98]]));
  S.d(lg(`${P}dcone`, 0, 0, 0, 1, [[0, '#cfe8e0', 0.1], [1, '#cfe8e0', 0]]));
  return `<g class="art-l art-l-alarm" aria-hidden="true"><rect width="1600" height="900" fill="url(#${P}alarm)"/></g>` +
    `<g class="art-l art-l-dark" aria-hidden="true"><rect width="1600" height="900" fill="url(#${P}dark)"/>` +
    `<path d="M${darkX - 40},0 L${darkX + 40},0 L${darkX + 260},900 L${darkX - 260},900 Z" fill="url(#${P}dcone)"/></g>` +
    `<g class="art-l art-l-flicker" aria-hidden="true"><rect width="1600" height="900" fill="#000"/></g>` +
    `<rect class="art-fx-flash" width="1600" height="900" fill="#eafff6"/>`;
}
function sceneWrap(S, id, body, darkX, darkY) {
  const ov = overlays(S, darkX, darkY); // pushes its own defs first
  return svgWrap(S.P, 1600, 900, `art-scene art-scene-${id}`, S.defs.join(''), body, ov);
}

// ======================================================================= SCENES
const SCENE_FN = {};

SCENE_FN.black = (S) => {
  return `<rect width="1600" height="900" fill="#010204"/>` +
    `<ellipse cx="800" cy="450" rx="700" ry="380" fill="url(#${S.P}glowG)" opacity=".05"/>` +
    particles(S, 0, 0, 1600, 900, 40, 'art-drift', '#5f8f7e', 1.4);
};

function pod(S, x, y, w, h, opt = {}) {
  const P = S.P, r = w / 2;
  const id = `${P}pod${x}`;
  S.d(lg(`${id}g`, 0, 0, 1, 0, [[0, '#0b1720'], [0.2, '#3a5866'], [0.45, '#7f9fa4'], [0.6, '#3a5866'], [1, '#08121a']]));
  S.d(lg(`${id}in`, 0, 0, 0, 1, [[0, opt.dead ? '#0a1416' : '#1f4a44'], [0.6, opt.dead ? '#081012' : '#2e6b5c'], [1, opt.dead ? '#0c1a1a' : '#8fc9b0']]));
  const wx = x + w * 0.16, ww = w * 0.68, wy = y + h * 0.1, wh = h * 0.68, wr = ww / 2;
  const shell = `M${x},${y + h} V${f(y + r)} A${f(r)},${f(r)} 0 0 1 ${x + w},${f(y + r)} V${y + h} Z`;
  const win = `M${f(wx)},${f(wy + wh)} V${f(wy + wr)} A${f(wr)},${f(wr)} 0 0 1 ${f(wx + ww)},${f(wy + wr)} V${f(wy + wh)} Z`;
  S.d(`<clipPath id="${id}c"><path d="${win}"/></clipPath>`);
  let o = `<ellipse cx="${f(x + w / 2)}" cy="${y + h}" rx="${f(w * 0.62)}" ry="${f(w * 0.12)}" fill="#000" opacity=".5"/>`;
  o += `<path d="${shell}" fill="url(#${id}g)"/>`;
  o += `<path d="${shell}" fill="none" stroke="#020508" stroke-width="3"/>`;
  // inner chamber
  o += `<path d="${win}" fill="url(#${id}in)"/>`;
  o += `<g clip-path="url(#${id}c)">`;
  if (opt.open) {
    o += `<rect x="${f(wx)}" y="${f(wy)}" width="${f(ww)}" height="${f(wh)}" fill="#0b1c1e" opacity=".55"/>`;
    // body-shaped hollow cushion
    o += `<path d="M${f(wx + ww * 0.5)},${f(wy + wh * 0.12)} c${f(ww * 0.18)},0 ${f(ww * 0.2)},${f(wh * 0.12)} ${f(ww * 0.12)},${f(wh * 0.2)} c${f(ww * 0.2)},${f(wh * 0.05)} ${f(ww * 0.22)},${f(wh * 0.3)} ${f(ww * 0.18)},${f(wh * 0.8)} h${f(-ww * 0.6)} c${f(-ww * 0.04)},${f(-wh * 0.5)} ${f(-ww * 0.02)},${f(-wh * 0.75)} ${f(ww * 0.18)},${f(-wh * 0.8)} c${f(-ww * 0.08)},${f(-wh * 0.08)} ${f(-ww * 0.06)},${f(-wh * 0.2)} ${f(ww * 0.12)},${f(-wh * 0.2)} Z" fill="#061012" opacity=".55"/>`;
    o += `<rect class="art-drift" x="${f(wx)}" y="${f(wy + wh * 0.6)}" width="${f(ww)}" height="${f(wh * 0.4)}" fill="#cfe8e0" opacity=".12"/>`;
  } else {
    if (opt.figure) {
      o += `<path d="M${f(wx + ww * 0.5)},${f(wy + wh * 0.16)} c${f(ww * 0.14)},0 ${f(ww * 0.16)},${f(wh * 0.12)} ${f(ww * 0.1)},${f(wh * 0.18)} c${f(ww * 0.2)},${f(wh * 0.04)} ${f(ww * 0.22)},${f(wh * 0.3)} ${f(ww * 0.2)},${f(wh * 0.7)} h${f(-ww * 0.6)} c0,${f(-wh * 0.4)} ${f(ww * 0.02)},${f(-wh * 0.66)} ${f(ww * 0.2)},${f(-wh * 0.7)} c${f(-ww * 0.06)},${f(-wh * 0.06)} ${f(-ww * 0.04)},${f(-wh * 0.18)} ${f(ww * 0.1)},${f(-wh * 0.18)} Z" fill="#03080a" opacity=".7"/>`;
    }
    // fog + condensation on glass
    S.d(lg(`${id}fog`, 0, 0, 0, 1, [[0, '#cfe8e0', 0], [0.6, '#cfe8e0', 0.12], [1, '#e4efe9', opt.dead ? 0.35 : 0.5]]));
    o += `<rect class="art-glow" x="${f(wx)}" y="${f(wy)}" width="${f(ww)}" height="${f(wh)}" fill="url(#${id}fog)"/>`;
    o += condensation(S, wx, wy, ww, wh, Math.round(ww * wh / 900));
    if (opt.hand) {
      o += `<g fill="#e4efe9" opacity=".28" transform="translate(${f(wx + ww * 0.35)},${f(wy + wh * 0.42)})"><ellipse cx="14" cy="22" rx="13" ry="16"/><rect x="2" y="-6" width="5" height="22" rx="2.5"/><rect x="9" y="-10" width="5" height="25" rx="2.5"/><rect x="16" y="-8" width="5" height="24" rx="2.5"/><rect x="23" y="-2" width="5" height="20" rx="2.5"/><rect x="-6" y="14" width="12" height="5" rx="2.5" transform="rotate(-30 0 16)"/></g>`;
    }
    if (opt.crack) {
      o += `<path d="M${f(wx + ww * 0.7)},${f(wy + wh * 0.25)} l-14,22 l10,8 l-18,30 m8,-38 l22,6 l8,20 m-30,-26 l-12,-14" stroke="#e4efe9" stroke-opacity=".45" stroke-width="1.4" fill="none"/>`;
    }
  }
  o += `<path d="${win}" fill="url(#${P}glass)"/>`;
  o += `</g><path d="${win}" fill="none" stroke="#0a141c" stroke-width="${f(w * 0.035)}"/>`;
  // base + status strip
  o += `<rect x="${f(x - w * 0.04)}" y="${f(y + h * 0.86)}" width="${f(w * 1.08)}" height="${f(h * 0.14)}" rx="4" fill="#0b151d" stroke="#24404e"/>`;
  o += rivetsRow(x + 12, y + h * 0.9, x + w - 10, (w - 22) / 4);
  const lc = opt.dead ? C.red : (opt.open ? C.amber : C.sage);
  o += `<rect x="${f(x + w * 0.2)}" y="${f(y + h * 0.95)}" width="${f(w * 0.6)}" height="5" rx="2" fill="${lc}" opacity=".85" class="${opt.dead ? 'art-blink' : 'art-glow'}"/>`;
  o += grimeStreaks(S, x, y + h * 0.3, w, h * 0.6, 4, C.rust2, 0.3);
  if (opt.seven) {
    o += `<path d="M${f(x + w / 2 - 14)},${f(y + h * 0.83 - 34)} L${f(x + w / 2)},${f(y + h * 0.83 - 4)} L${f(x + w / 2 + 14)},${f(y + h * 0.83 - 34)}" stroke="#d8d2c0" stroke-width="7" fill="none" stroke-linejoin="miter" opacity=".8"/>`;
  }
  return o;
}

SCENE_FN.pods = (S) => {
  const P = S.P;
  let o = wallBg(S, 0, 760, '#0e2534', '#0a1b28');
  o += panels(S, 0, 90, 1600, 620, 10, 3, '#0f2636');
  o += stains(S, 0, 100, 1600, 600, 18, '#000', 0.25);
  o += grimeStreaks(S, 0, 90, 1600, 600, 26);
  // ceiling pipes
  o += `<rect width="1600" height="95" fill="#050b11"/>` + pipeH(S, 0, 1600, 40, 16) + pipeH(S, 0, 1600, 74, 9);
  o += pipeV(S, 1120, 90, 760, 10);
  o += floor(S, 760, 800);
  o += `<rect x="0" y="760" width="1600" height="140" fill="url(#${P}glowG)" opacity=".12"/>`;
  // dim back pods (depth), then mid pods
  o += pod(S, 390, 270, 150, 480, { figure: true });
  o += pod(S, 560, 270, 150, 480, {});
  o += pod(S, 730, 270, 150, 480, { hand: true });
  o += pod(S, 935, 270, 160, 485, { dead: true, crack: true, seven: true });
  // wall panel
  o += `<rect x="1155" y="305" width="150" height="210" rx="6" fill="#0b151d" stroke="#2f4b5b" stroke-width="3"/>`;
  o += screen(S, 1172, 322, 116, 70, { color: C.pale });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) o += `<rect x="${1178 + i * 38}" y="${412 + j * 34}" width="28" height="22" rx="3" fill="#1a2d3a" stroke="#3e5a64"/>`;
  o += led(1288, 492, C.red, 'art-blink', 4, -0.4);
  // exit door
  o += `<rect x="1345" y="205" width="210" height="590" fill="#060d13"/>`;
  o += `<rect x="1360" y="225" width="180" height="560" rx="6" fill="url(#${P}metal)" stroke="#020508" stroke-width="3"/>`;
  o += `<line x1="1450" y1="228" x2="1450" y2="782" stroke="#020508" stroke-width="4"/>`;
  o += hazard(S, 1345, 205, 210, 18) + hazard(S, 1345, 777, 210, 18);
  o += `<rect x="1385" y="300" width="50" height="90" rx="20" fill="#020608" stroke="#3e5a64" stroke-width="3"/><rect x="1465" y="300" width="50" height="90" rx="20" fill="#020608" stroke="#3e5a64" stroke-width="3"/>`;
  o += `<rect x="1388" y="305" width="44" height="40" rx="18" fill="#9cc4b4" opacity=".06"/>`;
  o += grimeStreaks(S, 1360, 400, 180, 380, 8, C.rust2, 0.35);
  o += led(1450, 245, C.sage, 'art-glow', 5);
  o += lamp(S, 520, 100, 90, 420, 620) + lamp(S, 1000, 100, 90, 420, 620, 'art-flick art-flick2');
  // foreground: my pod (open)
  o += pod(S, 95, 232, 250, 556, { open: true });
  // open lid swung outward
  // glass canopy slid up and back: only its lower rim shows, steam escaping
  o += `<path d="M140,250 Q220,214 300,250" stroke="#9cc4b4" stroke-opacity=".5" stroke-width="6" fill="none"/>`;
  o += `<ellipse class="art-drift" cx="220" cy="300" rx="90" ry="40" fill="#cfe8e0" opacity=".08"/>`;
  o += `<ellipse cx="220" cy="760" rx="120" ry="30" fill="url(#${P}glowA)" opacity=".35"/>`;
  o += bubbles(S, 100, 300, 260, 480, 6);
  o += particles(S, 0, 100, 1600, 700, 60);
  o += `<path d="M0,900 L0,820 Q200,800 360,840 L420,900 Z" fill="#020507" opacity=".8"/>`;
  o += vignette(S);
  return o;
};

// ======================================================================= PUBLIC API (scenes)
export function sceneSVG(sceneId) {
  const id = SCENES.includes(sceneId) ? sceneId : 'black';
  if (id !== sceneId) console.warn('[art] unknown scene', sceneId);
  const S = ctx(id);
  const fn = SCENE_FN[id] || SCENE_FN.black;
  const body = fn(S);
  const dk = DARK_POS[id] || [800, 560];
  return sceneWrap(S, id, body, dk[0], dk[1]);
}
const DARK_POS = { pods: [220, 520], hall: [800, 640], lab: [400, 600], dark: [860, 300], mirror_room: [800, 420], tunnel: [800, 500] };

// ======================================================================= PORTRAITS
// Face coordinate system (400x600): head centre x=200, eyes y=EY, mouth y=MY.
const EXPR = {
  neutral: { open: 1, low: 0, pupil: 1, look: [0, 0], bi: 0, bo: 0, mouth: 'neutral', hl: true },
  smile: { open: 0.78, low: 0.45, pupil: 1, look: [0, 0], bi: -3, bo: -1, mouth: 'smile', hl: true, cheeks: true },
  sad: { open: 0.68, low: 0, pupil: 1, look: [0, 4], bi: -10, bo: 5, mouth: 'sad', hl: true, tear: true },
  fear: { open: 1.4, low: 0, pupil: 0.62, look: [0, -1], bi: -13, bo: -5, mouth: 'fear', hl: true, sweat: true, pale: true },
  anger: { open: 0.72, low: 0.15, pupil: 0.9, look: [0, 0], bi: 11, bo: -4, mouth: 'anger', hl: true, flush: true, crease: true },
  blank: { open: 1.08, low: 0, pupil: 0.5, look: [0, 0], bi: 0, bo: 0, mouth: 'flat', hl: false, blank: true },
};

const CHAR = {
  layla: {
    skin: '#c79a7a', skinD: '#7d5443', skinL: '#e2bb9c', eye: '#3b2619', brow: '#2a1a14', lip: '#9a5e55',
    top: 150, chin: 372, w: 74, jaw: 0.86, asym: 1, tired: true,
  },
  karim: {
    skin: '#a8765a', skinD: '#5f3d2c', skinL: '#c99678', eye: '#24160f', brow: '#17100c', lip: '#7d4a3e',
    top: 138, chin: 378, w: 86, jaw: 1.28, asym: 1, browBase: 4, browW: 7.5,
  },
  hashim: {
    skin: '#c7a189', skinD: '#7a5848', skinL: '#e0c0a8', eye: '#3a2a20', brow: '#b9b4ac', lip: '#8f6058',
    top: 150, chin: 372, w: 72, jaw: 0.95, asym: 1.4, browBase: 0, worried: true, old: true, look: [0, 3],
  },
  yusuf: {
    skin: '#bd8a66', skinD: '#6f4a36', skinL: '#dcae8a', eye: '#3a2416', brow: '#1d130e', lip: '#93594a',
    top: 146, chin: 370, w: 75, jaw: 1.02, asym: 0.35,
  },
};

function headPath(cx, top, chin, w, jaw) {
  const h = chin - top;
  const R = (k) => f(cx + w * k), L = (k) => f(cx - w * k), Y = (k) => f(top + h * k);
  return `M${cx},${top} C${R(0.62)},${top} ${R(1)},${Y(0.14)} ${R(1)},${Y(0.42)} C${R(1)},${Y(0.62)} ${R(0.55 + jaw * 0.36)},${Y(0.8)} ${R(0.36 * jaw + 0.08)},${Y(0.94)} Q${cx},${f(chin + 4)} ${L(0.36 * jaw + 0.08)},${Y(0.94)} C${L(0.55 + jaw * 0.36)},${Y(0.8)} ${L(1)},${Y(0.62)} ${L(1)},${Y(0.42)} C${L(1)},${Y(0.14)} ${L(0.62)},${top} ${cx},${top} Z`;
}

function eyeSVG(P, k, ex, ey, side, e, ch, ys) {
  const ew = 17, o = e.open;
  const uh = 10.5 * o, lh = 7 * Math.min(o, 1.15) * (1 - e.low * 0.6);
  const inner = side < 0 ? ex + ew : ex - ew, outer = side < 0 ? ex - ew : ex + ew;
  // outer corner a bit higher (almond); anger lowers the inner upper lid
  const ang = e.mouth === 'anger' ? 4 : 0;
  const up = `M${f(outer)},${f(ey - 1.5)} C${f(outer + side * -4)},${f(ey - uh * 1.5)} ${f(inner + side * 8)},${f(ey - uh * 1.45 + ang)} ${f(inner)},${f(ey + 0.5)}`;
  const lo = `C${f(inner + side * 6)},${f(ey + lh * 1.3)} ${f(outer + side * -6)},${f(ey + lh * 1.35)} ${f(outer)},${f(ey - 1.5)} Z`;
  const shape = `${up} ${lo}`;
  const cid = `${P}eye${k}`;
  const lx = (e.look[0] + (ch.look ? ch.look[0] : 0)), ly = (e.look[1] + (ch.look ? ch.look[1] : 0)) * (e.blank ? 0 : 1);
  const ir = e.blank && ys ? 8.6 : 8, iris = e.blank && ys ? '#56706c' : ch.eye;
  let s = `<clipPath id="${cid}"><path d="${shape}"/></clipPath>`;
  s += `<path d="${shape}" fill="${e.blank ? '#e2e4de' : '#d9d2c4'}"/>`;
  s += `<g clip-path="url(#${cid})">`;
  s += `<circle cx="${f(ex + lx)}" cy="${f(ey + ly)}" r="${ir}" fill="${iris}"/>`;
  s += `<circle cx="${f(ex + lx)}" cy="${f(ey + ly)}" r="${ir}" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1.4"/>`;
  s += `<circle cx="${f(ex + lx)}" cy="${f(ey + ly)}" r="${f(3.8 * e.pupil)}" fill="#050302"/>`;
  if (e.blank && ys) s += `<circle cx="${f(ex + lx)}" cy="${f(ey + ly)}" r="${ir - 1.5}" fill="none" stroke="#8fe3d0" stroke-opacity=".35" stroke-width="1"/>`;
  if (e.hl) s += `<circle cx="${f(ex + lx - 2.6)}" cy="${f(ey + ly - 3)}" r="1.9" fill="#fff" opacity=".9"/>`;
  // lid shadow on the eyeball
  if (!e.blank) s += `<path d="${up}" stroke="#2a1510" stroke-opacity=".35" stroke-width="7" fill="none"/>`;
  s += '</g>';
  // upper lid line + lashes, crease, lower lid
  s += `<path d="${up}" stroke="#1a0e0a" stroke-width="${e.blank ? 2 : 3.2}" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M${f(outer + side * 1)},${f(ey - uh * 1.15 - 6)} Q${f(ex)},${f(ey - uh * 1.75 - 7)} ${f(inner)},${f(ey - uh * 0.9 - 6)}" stroke="${ch.skinD}" stroke-opacity="${e.blank ? 0.15 : 0.5}" stroke-width="1.6" fill="none"/>`;
  s += `<path d="M${f(inner)},${f(ey + 1)} C${f(inner + side * 6)},${f(ey + lh * 1.3)} ${f(outer + side * -6)},${f(ey + lh * 1.35)} ${f(outer)},${f(ey - 1)}" stroke="${ch.skinD}" stroke-opacity=".6" stroke-width="1.3" fill="none"/>`;
  if (ch.tired || ch.old) s += `<path d="M${f(inner - side * 2)},${f(ey + lh + 7)} Q${f(ex)},${f(ey + lh + 13)} ${f(outer + side * 2)},${f(ey + lh + 4)}" stroke="${ch.skinD}" stroke-opacity="${ch.old ? 0.55 : 0.38}" stroke-width="1.5" fill="none"/>`;
  if (e.low > 0.3) s += `<path d="M${f(outer + side * 2)},${f(ey + 4)} q${f(side * 6)},2 ${f(side * 9)},-4" stroke="${ch.skinD}" stroke-opacity=".5" stroke-width="1.3" fill="none"/>`;
  return s;
}

function browSVG(ex, ey, side, e, ch, k) {
  const base = ey - 27 + (ch.browBase || 0);
  let bi = e.bi, bo = e.bo;
  if (ch.worried && !e.blank) { bi -= 4; bo += 2; }
  const asym = e.blank && ch === CHAR.yusuf ? 0 : ch.asym * (side < 0 ? 1.5 : -1);
  const inner = side < 0 ? ex + 15 : ex - 15, outer = side < 0 ? ex - 22 : ex + 22;
  const iy = base + bi + asym, oy = base + bo + 2;
  const my = Math.min(iy, oy) - 5 - (e.mouth === 'fear' ? 2 : 0);
  return `<path d="M${f(inner)},${f(iy)} Q${f(ex + side * -2)},${f(my)} ${f(outer)},${f(oy)}" stroke="${ch.brow}" stroke-width="${ch.browW || 6}" stroke-linecap="round" fill="none"/>` +
    `<path d="M${f(inner)},${f(iy + 1)} Q${f(ex)},${f(my + 1)} ${f(outer)},${f(oy + 1)}" stroke="${ch.brow}" stroke-opacity=".4" stroke-width="${(ch.browW || 6) + 3}" stroke-linecap="round" fill="none"/>`;
}

function mouthSVG(cx, my, e, ch, kind) {
  const w = 24, L = ch.lip, d = '#3a1712';
  const a = (ch.asym || 0) * 1.2;
  switch (kind) {
    case 'smile':
      return `<path d="M${cx - w - 4},${f(my - 5 - a)} Q${cx},${my + 16} ${cx + w + 4},${f(my - 5)} Q${cx},${my + 5} ${cx - w - 4},${f(my - 5 - a)} Z" fill="${d}"/>` +
        `<path d="M${cx - w + 3},${f(my - 2)} Q${cx},${my + 6} ${cx + w - 3},${f(my - 2)} L${cx + w - 6},${f(my + 1)} Q${cx},${my + 8} ${cx - w + 6},${f(my + 1)} Z" fill="#e8e2d6" opacity=".9"/>` +
        `<path d="M${cx - w - 4},${f(my - 5 - a)} Q${cx},${my + 16} ${cx + w + 4},${f(my - 5)}" stroke="${L}" stroke-width="3" fill="none" stroke-linecap="round"/>` +
        `<path d="M${cx - 14},${my + 15} Q${cx},${my + 19} ${cx + 14},${my + 15}" stroke="${L}" stroke-opacity=".5" stroke-width="2.5" fill="none"/>` +
        `<path d="M${cx - w - 14},${my - 16} q-4,10 4,16 M${cx + w + 14},${my - 16} q4,10 -4,16" stroke="${ch.skinD}" stroke-opacity=".45" stroke-width="2" fill="none"/>`;
    case 'smileFaint':
      return `<path d="M${cx - w},${f(my - 1)} Q${cx},${my + 8} ${cx + w},${f(my - 1)}" stroke="${d}" stroke-width="3" fill="none" stroke-linecap="round"/>` +
        `<path d="M${cx - 13},${my + 9} Q${cx},${my + 13} ${cx + 13},${my + 9}" stroke="${L}" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'sad':
      return `<path d="M${cx - w + 2},${f(my + 6 + a)} Q${cx},${my - 5} ${cx + w - 2},${my + 6}" stroke="${d}" stroke-width="3" fill="none" stroke-linecap="round"/>` +
        `<path d="M${cx - 12},${my + 10} Q${cx},${my + 14} ${cx + 12},${my + 10}" stroke="${L}" stroke-opacity=".55" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'fear':
      return `<path d="M${cx - 17},${my + 2} Q${cx},${my - 9} ${cx + 17},${my + 2} Q${cx + 12},${my + 22} ${cx},${my + 22} Q${cx - 12},${my + 22} ${cx - 17},${my + 2} Z" fill="${d}"/>` +
        `<path d="M${cx - 12},${my - 1} Q${cx},${my - 5} ${cx + 12},${my - 1} L${cx + 11},${my + 3} Q${cx},${my} ${cx - 11},${my + 3} Z" fill="#e8e2d6" opacity=".85"/>` +
        `<path d="M${cx - 17},${my + 2} Q${cx},${my - 9} ${cx + 17},${my + 2} Q${cx + 12},${my + 22} ${cx},${my + 22} Q${cx - 12},${my + 22} ${cx - 17},${my + 2} Z" fill="none" stroke="${L}" stroke-width="2.5"/>`;
    case 'anger':
      return `<path d="M${cx - w},${my + 6} Q${cx},${my - 3} ${cx + w},${my + 6} L${cx + w - 4},${my + 9} Q${cx},${my + 3} ${cx - w + 4},${my + 9} Z" fill="${d}"/>` +
        `<path d="M${cx - w + 6},${my + 4} Q${cx},${my - 1} ${cx + w - 6},${my + 4} L${cx + w - 8},${my + 7} Q${cx},${my + 3} ${cx - w + 8},${my + 7} Z" fill="#d8d0c2" opacity=".85"/>` +
        `<path d="M${cx - w},${my + 6} Q${cx},${my - 3} ${cx + w},${my + 6}" stroke="${L}" stroke-width="2.5" fill="none"/>` +
        `<path d="M${cx - 20},${my - 22} q-8,14 -6,26 M${cx + 20},${my - 22} q8,14 6,26" stroke="${ch.skinD}" stroke-opacity=".5" stroke-width="2" fill="none"/>`;
    case 'flat':
      return `<path d="M${cx - w + 2},${my + 1} L${cx + w - 2},${my + 1}" stroke="${d}" stroke-width="2.6" stroke-linecap="round"/>` +
        `<path d="M${cx - 12},${my + 10} L${cx + 12},${my + 10}" stroke="${L}" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>`;
    default: // neutral
      return `<path d="M${cx - w + 1},${f(my + 1 - a)} Q${cx - 6},${my + 3} ${cx},${my + 2} Q${cx + 6},${my + 3} ${cx + w - 1},${my + 1}" stroke="${d}" stroke-width="3" fill="none" stroke-linecap="round"/>` +
        `<path d="M${cx - 6},${my - 3} Q${cx},${my - 1} ${cx + 6},${my - 3}" stroke="${L}" stroke-opacity=".4" stroke-width="3" fill="none" stroke-linecap="round"/>` +
        `<path d="M${cx - 13},${my + 10} Q${cx},${my + 14} ${cx + 13},${my + 10}" stroke="${L}" stroke-opacity=".55" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
  }
}

// face features over the head (head drawn by caller)
function faceSVG(P, ch, e, charId) {
  const cx = 200, h = ch.chin - ch.top, EY = ch.top + h * 0.5, MY = ch.top + h * 0.8, NY = ch.top + h * 0.67;
  const ys = charId === 'yusuf';
  let kind = e.mouth;
  // Yusuf: "almost right" — warm faint smile that does not fully leave his face; no cheek crinkle
  if (ys && !e.blank) {
    if (kind === 'neutral') kind = 'smileFaint';
    if (kind === 'sad' || kind === 'fear') kind = 'smileFaint';
  }
  let ee = e;
  if (ys && e.mouth === 'smile') ee = { ...e, open: 1, low: 0 }; // eyes don't smile
  let s = '';
  // nose
  s += `<path d="M${cx + 4},${f(EY + 6)} Q${cx + 9},${f(NY - 8)} ${cx + 13},${f(NY + 2)} Q${cx + 8},${f(NY + 8)} ${cx + 2},${f(NY + 7)}" stroke="${ch.skinD}" stroke-opacity=".55" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M${cx - 13},${f(NY + 3)} Q${cx - 8},${f(NY + 9)} ${cx - 2},${f(NY + 7)}" stroke="${ch.skinD}" stroke-opacity=".5" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  s += `<ellipse cx="${cx - 3}" cy="${f(NY - 10)}" rx="4" ry="14" fill="${ch.skinL}" opacity=".35"/>`;
  // eye sockets shading
  s += `<ellipse cx="${cx - 36}" cy="${f(EY - 3)}" rx="25" ry="15" fill="${ch.skinD}" opacity="${ch.tired || ch.old ? 0.3 : 0.2}"/>`;
  s += `<ellipse cx="${cx + 36}" cy="${f(EY - 3)}" rx="25" ry="15" fill="${ch.skinD}" opacity="${ch.tired || ch.old ? 0.36 : 0.26}"/>`;
  s += eyeSVG(P, 'l', cx - 36, EY, -1, ee, ch, ys);
  s += eyeSVG(P, 'r', cx + 36, EY, 1, ee, ch, ys);
  s += browSVG(cx - 36, EY, -1, ee, ch);
  s += browSVG(cx + 36, EY, 1, ee, ch);
  s += mouthSVG(cx, f(MY), e, ch, kind);
  if (e.cheeks && !ys) s += `<ellipse cx="${cx - 48}" cy="${f(MY - 22)}" rx="18" ry="10" fill="#d0735f" opacity=".18"/><ellipse cx="${cx + 48}" cy="${f(MY - 22)}" rx="18" ry="10" fill="#d0735f" opacity=".18"/>`;
  if (e.crease) s += `<path d="M${cx - 9},${f(EY - 28)} l3,12 M${cx + 9},${f(EY - 28)} l-3,12" stroke="${ch.skinD}" stroke-opacity=".6" stroke-width="2" fill="none"/>`;
  if (e.flush) s += `<ellipse cx="${cx}" cy="${f(EY + 20)}" rx="70" ry="30" fill="#b3402e" opacity=".12"/>`;
  if (e.tear) s += `<path d="M${cx + 46},${f(EY + 9)} q3,18 -1,36" stroke="#dff3f0" stroke-opacity=".65" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="${cx + 45}" cy="${f(EY + 46)}" r="2.6" fill="#dff3f0" opacity=".7"/>`;
  if (e.sweat) s += `<path d="M${cx + 62},${f(EY - 40)} q-6,10 0,14 q6,-4 0,-14 Z" fill="#dff3f0" opacity=".55"/><path d="M${cx - 58},${f(EY - 30)} q-5,8 0,11 q5,-3 0,-11 Z" fill="#dff3f0" opacity=".45"/>`;
  if (e.blank) s += `<rect x="100" y="${ch.top}" width="200" height="${h}" fill="#7d96a0" opacity="${ys ? 0.2 : 0.1}"/>`;
  if (e.pale) s += `<rect x="100" y="${ch.top}" width="200" height="${h}" fill="#bcd6d4" opacity=".13"/>`;
  return s;
}

function bustDefs(P, ch) {
  return rgU(`${P}skin`, 175, ch.top + (ch.chin - ch.top) * 0.45, 150, [[0, ch.skinL], [0.55, ch.skin], [1, ch.skinD]]) +
    lgU(`${P}shade`, 120, 0, 290, 0, [[0, '#0b1a2a', 0], [0.55, '#0b1a2a', 0], [1, '#06101c', 0.55]]) +
    lgU(`${P}neck`, 160, 0, 240, 0, [[0, ch.skinD], [0.4, ch.skin], [1, ch.skinD]]) +
    lgU(`${P}neckS`, 0, ch.chin - 10, 0, ch.chin + 70, [[0, '#1a0e0a', 0.6], [0.6, '#1a0e0a', 0.15], [1, '#1a0e0a', 0.3]]) +
    rgU(`${P}key`, 150, ch.top + 60, 150, [[0, '#fff1e0', 0.22], [1, '#fff1e0', 0]]) +
    lgU(`${P}rimFade`, 0, 380, 0, 600, [[0, '#000', 0], [1, '#000', 0.5]]);
}

function headBlock(P, ch, e, charId, hairBack = '', hairFront = '', ears = true, neck = true, mid = '') {
  const cx = 200, h = ch.chin - ch.top, EY = ch.top + h * 0.5;
  const head = headPath(cx, ch.top, ch.chin, ch.w, ch.jaw);
  let s = `<clipPath id="${P}hd"><path d="${head}"/></clipPath>`;
  s += hairBack;
  // neck
  if (neck) {
    const nk = `M${cx - 34},${ch.chin - 40} L${cx - 42},${ch.chin + 80} Q${cx},${ch.chin + 96} ${cx + 42},${ch.chin + 80} L${cx + 34},${ch.chin - 40} Z`;
    s += `<path d="${nk}" fill="url(#${P}neck)"/><path d="${nk}" fill="url(#${P}neckS)"/>`;
  }
  s += mid;
  if (ears) {
    s += `<ellipse cx="${f(cx - ch.w + 2)}" cy="${f(EY + 12)}" rx="11" ry="22" fill="${ch.skin}"/><ellipse cx="${f(cx - ch.w + 2)}" cy="${f(EY + 12)}" rx="5" ry="12" fill="${ch.skinD}" opacity=".5"/>`;
    s += `<ellipse cx="${f(cx + ch.w - 2)}" cy="${f(EY + 12)}" rx="11" ry="22" fill="${ch.skinD}"/><ellipse cx="${f(cx + ch.w - 2)}" cy="${f(EY + 12)}" rx="5" ry="12" fill="#2a1510" opacity=".45"/>`;
  }
  s += `<path d="${head}" fill="url(#${P}skin)"/>`;
  s += `<g clip-path="url(#${P}hd)">`;
  s += faceSVG(P, ch, e, charId);
  s += `<rect x="100" y="${ch.top}" width="200" height="${h + 10}" fill="url(#${P}key)"/>`;
  s += `<ellipse cx="${cx - 42}" cy="${f(EY + 30)}" rx="20" ry="12" fill="${ch.skinL}" opacity=".22"/>`;
  s += `<rect x="100" y="${ch.top}" width="200" height="${h + 10}" fill="url(#${P}shade)"/>`;
  s += `<rect x="100" y="${ch.top}" width="200" height="${h + 10}" fill="#2c5670" opacity=".1"/>`;
  s += `<ellipse cx="${cx}" cy="${ch.chin + 8}" rx="${ch.w}" ry="26" fill="#1a0e0a" opacity=".18"/>`;
  s += '</g>';
  // cold rim light (right) — the station's blue-green light
  s += `<path d="${head}" fill="none" stroke="#8fe3d0" stroke-opacity=".28" stroke-width="3" clip-path="url(#${P}rimc)"/>`;
  s += `<clipPath id="${P}rimc"><rect x="${cx + 30}" y="0" width="200" height="600"/></clipPath>`;
  s += hairFront;
  return s;
}

const up = (s) => `<g transform="translate(0,40)">${s}</g>`;
const down = (s) => `<g transform="translate(0,-40)">${s}</g>`;
const PORTRAIT_FN = {
  layla(P, ch, e) {
    const cx = 200;
    let d = lgU(`${P}coat`, 0, 420, 400, 600, [[0, '#d9e2df'], [0.5, '#b7c4c2'], [1, '#6e7f86']]) +
      lgU(`${P}scarf`, 80, 100, 330, 520, [[0, '#46705f'], [0.5, '#30554a'], [1, '#132824']]);
    // headscarf back (around head + shoulders)
    const back = `<path d="M${cx},96 C${cx + 112},96 ${cx + 122},200 ${cx + 112},300 C${cx + 104},380 ${cx + 130},420 ${cx + 150},470 L${cx - 150},470 C${cx - 130},420 ${cx - 104},380 ${cx - 112},300 C${cx - 122},200 ${cx - 112},96 ${cx},96 Z" fill="url(#${P}scarf)"/>`;
    let body = `<path d="M10,600 C20,500 90,460 150,446 L250,446 C310,460 380,500 390,600 Z" fill="#1d3442"/>`;
    // coat with lapels
    body += `<path d="M10,600 C20,505 85,462 140,450 L178,560 L160,600 Z" fill="url(#${P}coat)"/><path d="M390,600 C380,505 315,462 260,450 L222,560 L240,600 Z" fill="url(#${P}coat)"/>`;
    body += `<path d="M140,450 L178,560 L160,600" stroke="#5f7078" stroke-width="2" fill="none"/><path d="M260,450 L222,560 L240,600" stroke="#5f7078" stroke-width="2" fill="none"/>`;
    body += `<path d="M178,470 L200,520 L222,470" fill="#3d6b5e"/>`;
    // stethoscope
    body += `<path d="M150,452 Q140,540 186,560 M250,452 Q262,530 226,548" stroke="#2a3238" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="226" cy="552" r="9" fill="#9aa7ad" stroke="#2a3238" stroke-width="3"/>`;
    body += `<rect x="290" y="540" width="44" height="14" rx="3" fill="#3d6b5e" opacity=".8"/>`;
    // scarf front drape over shoulders
    let drape = `<path d="M${cx - 112},300 C${cx - 108},380 ${cx - 70},430 ${cx - 20},450 L${cx - 60},476 C${cx - 120},460 ${cx - 150},420 ${cx - 150},380 Z" fill="url(#${P}scarf)"/>`;
    drape += `<path d="M${cx + 112},300 C${cx + 104},380 ${cx + 70},432 ${cx + 10},452 L${cx + 30},490 C${cx + 110},470 ${cx + 150},420 ${cx + 150},380 Z" fill="url(#${P}scarf)"/>`;
    drape += `<path d="M${cx - 30},456 Q${cx},470 ${cx + 26},458" stroke="#1d3a36" stroke-width="3" fill="none" opacity=".7"/>`;
    // hair line + scarf front over forehead
    const front = `<path d="M${cx - 62},190 Q${cx},150 ${cx + 62},190 Q${cx + 40},172 ${cx},170 Q${cx - 40},172 ${cx - 62},190 Z" fill="#241712"/>` +
      `<path d="M${cx - 84},250 C${cx - 92},160 ${cx - 60},118 ${cx},116 C${cx + 60},118 ${cx + 92},160 ${cx + 84},250 C${cx + 78},200 ${cx + 60},168 ${cx},164 C${cx - 60},168 ${cx - 78},200 ${cx - 84},250 Z" fill="url(#${P}scarf)"/>` +
      `<path d="M${cx - 60},150 Q${cx},128 ${cx + 66},156 M${cx + 86},240 Q${cx + 96},320 ${cx + 84},380" stroke="#6fa392" stroke-opacity=".35" stroke-width="3" fill="none"/>` +
      `<path d="M${cx - 86},260 Q${cx - 98},330 ${cx - 80},390" stroke="#132a27" stroke-opacity=".5" stroke-width="4" fill="none"/>`;
    return { defs: d, svg: up(back) + body + up(drape + headBlock(P, ch, e, 'layla', '', front, false, false)) };
  },
  karim(P, ch, e) {
    const cx = 200;
    const d = lgU(`${P}jk`, 0, 430, 400, 600, [[0, '#28333a'], [0.5, '#1a2329'], [1, '#0b1014']]);
    let body = `<path d="M-10,600 C0,490 80,450 140,438 L260,438 C320,450 400,490 410,600 Z" fill="url(#${P}jk)"/>`;
    body += `<path d="M138,438 L160,412 L240,412 L262,438 L246,470 L154,470 Z" fill="#20292f" stroke="#0a0e11" stroke-width="2"/>`;
    body += `<path d="M120,470 L150,600 M280,470 L250,600" stroke="#0a0e11" stroke-width="3"/>`;
    body += `<path d="M30,520 L130,470 M370,520 L270,470" stroke="#3a464d" stroke-width="10" stroke-linecap="round" opacity=".6"/>`;
    body += `<rect x="270" y="500" width="40" height="64" rx="5" fill="#0e1418" stroke="#3a464d"/><rect x="282" y="486" width="6" height="18" fill="#0e1418"/>${led(298, 512, C.sage, 'art-blink', 2.5)}`;
    body += `<rect x="96" y="520" width="56" height="20" rx="3" fill="#3a464d" opacity=".7"/>`;
    const hb = `<path d="M${cx - 88},250 C${cx - 96},150 ${cx - 50},124 ${cx},124 C${cx + 54},124 ${cx + 96},150 ${cx + 88},250 C${cx + 84},200 ${cx + 70},178 ${cx},172 C${cx - 70},178 ${cx - 84},200 ${cx - 88},250 Z" fill="#141010"/>`;
    // beard + scar drawn in front
    const h = ch.chin - ch.top, MY = ch.top + h * 0.8, EY = ch.top + h * 0.5;
    let fr = `<path d="M${cx - 84},${f(EY + 20)} C${cx - 82},${f(MY + 10)} ${cx - 50},${ch.chin + 4} ${cx},${ch.chin + 8} C${cx + 50},${ch.chin + 4} ${cx + 82},${f(MY + 10)} ${cx + 84},${f(EY + 20)} C${cx + 70},${f(MY - 6)} ${cx + 46},${f(MY - 24)} ${cx + 30},${f(MY - 18)} Q${cx},${f(MY - 34)} ${cx - 30},${f(MY - 18)} C${cx - 46},${f(MY - 24)} ${cx - 70},${f(MY - 6)} ${cx - 84},${f(EY + 20)} Z M${cx - 30},${f(MY - 4)} Q${cx},${f(MY - 10)} ${cx + 30},${f(MY - 4)} Q${cx + 30},${f(MY + 26)} ${cx},${f(MY + 28)} Q${cx - 30},${f(MY + 26)} ${cx - 30},${f(MY - 4)} Z" fill="#17110e" opacity=".72" fill-rule="evenodd"/>`;
    fr += `<path d="M${cx - 70},${f(EY - 48)} L${cx - 36},${f(EY - 8)} M${cx - 30},${f(EY + 12)} L${cx - 14},${f(EY + 40)}" stroke="#d8a291" stroke-width="3.2" stroke-linecap="round" opacity=".8"/>`;
    return { defs: d, svg: up(headBlock(P, ch, e, 'karim', '', hb + fr, true, true, down(body))) };
  },
  hashim(P, ch, e) {
    const cx = 200;
    const d = lgU(`${P}cd`, 0, 430, 400, 600, [[0, '#5b5448'], [0.5, '#463f35'], [1, '#221e19']]);
    let body = `<path d="M20,600 C30,500 96,462 150,448 L250,448 C304,462 370,500 380,600 Z" fill="url(#${P}cd)"/>`;
    body += `<path d="M166,440 L200,520 L234,440 Z" fill="#c9cfc8"/><path d="M190,470 L200,600 L212,470 L200,458 Z" fill="#3d4a5a"/>`;
    body += `<path d="M150,448 L196,600 M250,448 L206,600" stroke="#221e19" stroke-width="4"/>`;
    for (let i = 0; i < 4; i++) body += `<circle cx="${f(184 - i * 2)}" cy="${f(520 + i * 22)}" r="3.5" fill="#2a251f"/>`;
    body += `<path d="M40,560 Q100,540 140,560 M260,560 Q300,540 360,560" stroke="#6e665a" stroke-width="2" fill="none" opacity=".6"/>`;
    const hb = `<path d="M${cx - 76},240 C${cx - 88},176 ${cx - 70},150 ${cx - 40},152 C${cx - 60},170 ${cx - 70},200 ${cx - 70},250 Z M${cx + 76},240 C${cx + 88},176 ${cx + 70},150 ${cx + 40},152 C${cx + 60},170 ${cx + 70},200 ${cx + 70},250 Z" fill="#b6b2aa"/>` +
      `<path d="M${cx - 40},156 Q${cx},140 ${cx + 46},158" stroke="#c8c4bc" stroke-width="4" fill="none" opacity=".7"/>` +
      `<path d="M${cx - 30},176 q30,-6 60,0 M${cx - 38},190 q38,-6 76,0" stroke="#7a5848" stroke-opacity=".45" stroke-width="1.8" fill="none"/>`;
    const h = ch.chin - ch.top, EY = ch.top + h * 0.5, MY = ch.top + h * 0.8;
    const gl = `<g fill="none" stroke="#1a1612" stroke-width="3"><circle cx="${cx - 36}" cy="${f(EY + 1)}" r="25"/><circle cx="${cx + 36}" cy="${f(EY + 1)}" r="25"/><path d="M${cx - 11},${f(EY - 2)} Q${cx},${f(EY - 8)} ${cx + 11},${f(EY - 2)} M${cx - 61},${f(EY - 2)} L${cx - 74},${f(EY - 6)} M${cx + 61},${f(EY - 2)} L${cx + 74},${f(EY - 6)}"/></g>` +
      `<circle cx="${cx - 36}" cy="${f(EY + 1)}" r="24" fill="#bfe6d6" opacity=".07"/><circle cx="${cx + 36}" cy="${f(EY + 1)}" r="24" fill="#bfe6d6" opacity=".1"/>` +
      `<path d="M${cx + 22},${f(EY - 14)} l14,-6 M${cx - 50},${f(EY - 14)} l12,-6" stroke="#e4efe9" stroke-opacity=".55" stroke-width="2.5" stroke-linecap="round"/>` +
      `<path d="M${cx - 30},${f(MY - 30)} q-12,14 -8,30 M${cx + 30},${f(MY - 30)} q12,14 8,30" stroke="#7a5848" stroke-opacity=".5" stroke-width="2" fill="none"/>` +
      `<path d="M${cx - 16},${f(MY + 22)} q16,6 32,0" stroke="#7a5848" stroke-opacity=".35" stroke-width="1.6" fill="none"/>`;
    return { defs: d, svg: up(`<g class="art-tremble">${headBlock(P, ch, e, 'hashim', '', hb + gl, true, true, down(body))}</g>`) };
  },
  yusuf(P, ch, e) {
    const cx = 200;
    const d = lgU(`${P}ov`, 0, 430, 400, 600, [[0, '#3c5462'], [0.5, '#2c404c'], [1, '#141f27']]);
    let body = `<path d="M14,600 C24,500 92,460 148,446 L252,446 C308,460 376,500 386,600 Z" fill="#7a6a52"/>`; // shirt
    body += `<path d="M14,600 C24,520 70,486 110,474 L140,600 Z M386,600 C376,520 330,486 290,474 L260,600 Z" fill="url(#${P}ov)"/>`;
    body += `<path d="M130,600 L140,520 L260,520 L270,600 Z" fill="url(#${P}ov)"/>`; // bib
    body += `<path d="M118,476 L146,526 M282,476 L254,526" stroke="#1e2c35" stroke-width="16" stroke-linecap="round"/><circle cx="146" cy="526" r="7" fill="#b7a56a"/><circle cx="254" cy="526" r="7" fill="#b7a56a"/>`;
    body += `<rect x="172" y="540" width="56" height="40" rx="3" fill="#24353f" stroke="#141f27"/><rect x="180" y="526" width="5" height="26" rx="2" fill="#c8322b" opacity=".85"/><rect x="190" y="520" width="4" height="30" fill="#9aa7ad"/><path d="M206,530 l8,-14 l6,4 l-6,14 Z" fill="#9aa7ad"/>`;
    body += `<rect x="290" y="560" width="46" height="13" rx="2" fill="#d9a441" opacity=".7"/>`;
    body += `<path d="M160,446 L200,476 L240,446" stroke="#5b4d3a" stroke-width="3" fill="none"/>`;
    const hb = `<path d="M${cx - 86},250 C${cx - 104},150 ${cx - 60},106 ${cx + 4},110 C${cx + 70},112 ${cx + 104},160 ${cx + 86},252 C${cx + 80},210 ${cx + 70},184 ${cx + 40},176 C${cx + 20},192 ${cx - 30},186 ${cx - 56},172 C${cx - 72},188 ${cx - 82},214 ${cx - 86},250 Z" fill="#1b120d"/>` +
      `<path d="M${cx - 50},128 q20,-10 40,-4 M${cx + 10},120 q26,-4 46,10 M${cx - 70},160 q10,-20 26,-24" stroke="#4a3426" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>` +
      `<path d="M${cx - 20},176 q-14,18 -10,34" stroke="#1b120d" stroke-width="7" fill="none" stroke-linecap="round"/>`;
    return { defs: d, svg: up(headBlock(P, ch, e, 'yusuf', '', hb, true, true, down(body))) };
  },
};

export function portraitSVG(charId, expr = 'neutral', opts = {}) {
  let id = charId, ex = expr || 'neutral';
  if (!CHARACTERS.includes(id)) { console.warn('[art] unknown character', charId); id = 'yusuf'; }
  if (!EXPRESSIONS.includes(ex)) { console.warn('[art] unknown expression', expr); ex = 'neutral'; }
  const P = pref('p');
  const ch = CHAR[id], e = EXPR[ex];
  const { defs, svg } = PORTRAIT_FN[id](P, ch, e);
  const cls = `art-portrait art-portrait-${id} art-expr-${ex}${opts && opts.dim ? ' art-dim' : ''}`;
  const body = `<ellipse cx="200" cy="600" rx="210" ry="60" fill="#000" opacity=".35"/><g transform="translate(200,600) scale(1.18) translate(-200,-600)">${svg}</g><rect y="380" width="400" height="220" fill="url(#${P}rimFade)"/>`;
  return svgWrap(P, 400, 600, cls, bustDefs(P, ch) + defs, body, '', 'xMidYMax meet');
}

// ======================================================================= GUARDIAN
export function guardianSVG(state = 'idle') {
  const st = state === 'speaking' ? 'speaking' : 'idle';
  const P = pref('g');
  const cx = 200, cy = 300;
  let d = rgU(`${P}bez`, cx, cy - 40, 190, [[0, '#2c4a58'], [0.7, '#14232d'], [1, '#05090d']]) +
    rgU(`${P}lens`, cx - 10, cy - 12, 70, [[0, '#ffffff'], [0.12, '#d8f5ee'], [0.35, '#4f8f8a'], [0.7, '#0b1e24'], [1, '#020609']]) +
    rgU(`${P}halo`, cx, cy, 200, [[0, '#bfe6d6', 0.35], [0.5, '#5f8f7e', 0.1], [1, '#5f8f7e', 0]]) +
    rgU(`${P}core`, cx, cy, 14, [[0, '#ffb0a0'], [0.5, C.red], [1, '#4a0b08']]);
  let s = `<circle class="art-g-halo" cx="${cx}" cy="${cy}" r="200" fill="url(#${P}halo)"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="160" fill="url(#${P}bez)" stroke="#020508" stroke-width="4"/>`;
  // grille: concentric slots
  for (let k = 0; k < 4; k++) {
    const r = 140 - k * 18;
    s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#020508" stroke-width="7" stroke-dasharray="${f(r * 0.28)} 6" opacity=".9"/>`;
    s += `<circle class="art-g-ring" style="animation-delay:${k * 0.12}s" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#9cc4b4" stroke-width="2" stroke-dasharray="${f(r * 0.28)} 6" opacity=".25"/>`;
  }
  for (let a = 0; a < 8; a++) {
    const t = a * Math.PI / 4;
    s += `<circle cx="${f(cx + Math.cos(t) * 151)}" cy="${f(cy + Math.sin(t) * 151)}" r="3.5" fill="#05090d"/>`;
  }
  s += `<circle cx="${cx}" cy="${cy}" r="66" fill="#05090d" stroke="#2c4a58" stroke-width="3"/>`;
  s += `<circle class="art-g-lens" cx="${cx}" cy="${cy}" r="56" fill="url(#${P}lens)"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="30" fill="none" stroke="#020609" stroke-width="2" opacity=".6"/>`;
  s += `<circle class="art-g-core" cx="${cx}" cy="${cy}" r="9" fill="url(#${P}core)"/>`;
  s += `<path d="M${cx - 34},${cy - 34} A48,48 0 0 1 ${cx + 10},${cy - 46}" stroke="#fff" stroke-opacity=".5" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  if (st === 'speaking') {
    for (let k = 0; k < 3; k++) s += `<circle class="art-g-wave" style="animation-delay:${k * 0.5}s" cx="${cx}" cy="${cy}" r="165" fill="none" stroke="#bfe6d6" stroke-width="2"/>`;
  }
  return svgWrap(P, 400, 600, `art-guardian art-guardian-${st}`, d, s, '', 'xMidYMid meet');
}

// ======================================================================= TITLE
export function titleSVG() {
  const S = ctx('title');
  const body = TITLE_FN(S);
  return svgWrap(S.P, 1600, 900, 'art-title', S.defs.join(''), body);
}
let TITLE_FN = null;

// ---------------------------------------------------------------- more helpers
function seaWindow(S, x, y, w, h, opt = {}) {
  const P = S.P, id = `${P}sw${x}`;
  S.d(`<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${opt.rx || 40}"/></clipPath>`);
  S.d(lg(`${id}g`, 0, 0, 0, 1, [[0, '#14485a'], [0.45, '#082232'], [1, '#01070c']]));
  let o = `<rect x="${x - 16}" y="${y - 16}" width="${w + 32}" height="${h + 32}" rx="${(opt.rx || 40) + 14}" fill="#0b151d" stroke="#2f4b5b" stroke-width="4"/>`;
  o += `<g clip-path="url(#${id})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id}g)"/>`;
  o += `<g class="art-caustic"><path d="M${x + w * 0.2},${y} l40,0 l120,${h} l-60,0 Z" fill="#9cc4b4" opacity=".1"/><path d="M${x + w * 0.55},${y} l24,0 l90,${h} l-40,0 Z" fill="#9cc4b4" opacity=".07"/></g>`;
  // seabed ridge + distant lights
  o += `<path d="M${x},${y + h * 0.82} Q${x + w * 0.3},${y + h * 0.7} ${x + w * 0.55},${y + h * 0.8} T${x + w},${y + h * 0.74} V${y + h} H${x} Z" fill="#020a10"/>`;
  if (opt.lights !== false) o += `<circle class="art-blink" cx="${x + w * 0.72}" cy="${y + h * 0.71}" r="3" fill="${C.redGlow}"/><circle cx="${x + w * 0.72}" cy="${y + h * 0.71}" r="14" fill="url(#${P}glowR)"/>`;
  o += `<path d="M${x + w * 0.62},${y + h * 0.42} q14,-8 30,0 l8,-5 l0,10 l-8,-5 q-16,8 -30,0 Z" fill="#010508" opacity=".8" class="art-sway"/>`;
  o += particles(S, x, y, w, h, Math.round(w * h / 2500), 'art-drift', '#cfe8e0', 1.8);
  o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${P}glass)"/>`;
  o += condensation(S, x, y, w, h, Math.round(w * h / 1200));
  o += `</g>`;
  if (opt.mullion) o += `<rect x="${x + w / 2 - 5}" y="${y}" width="10" height="${h}" fill="#0b151d"/><rect x="${x}" y="${y + h * 0.45}" width="${w}" height="8" fill="#0b151d"/>`;
  o += rivetsRow(x - 4, y - 8, x + w + 4, (w + 8) / 10) + rivetsRow(x - 4, y + h + 8, x + w + 4, (w + 8) / 10);
  return o;
}
function paper(x, y, w, h, rot, col = '#cfd6cc', lines = 4) {
  let o = `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${col}" opacity=".78"/>`;
  for (let i = 0; i < lines; i++) o += `<rect x="${x + 6}" y="${f(y + 10 + i * (h - 16) / lines)}" width="${f(w - 12 - (i % 2) * 10)}" height="2.5" fill="#2a3238" opacity=".6"/>`;
  return o + `<circle cx="${x + w / 2}" cy="${y + 5}" r="3.2" fill="${C.red}"/></g>`;
}
function mug(x, y, col = '#9cc4b4') {
  return `<path d="M${x},${y} h22 v26 q0,6 -6,6 h-10 q-6,0 -6,-6 Z" fill="${col}" opacity=".8"/><path d="M${x + 22},${y + 6} q10,0 10,8 q0,8 -10,8" stroke="${col}" stroke-width="3.5" fill="none" opacity=".8"/><ellipse cx="${x + 11}" cy="${y}" rx="11" ry="3" fill="#1a0e0a"/>`;
}
function chairBack(x, y, w, h, col = '#13242f') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${col}" stroke="#04080c" stroke-width="2"/><rect x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h * 0.5}" rx="6" fill="#1d3542"/>`;
}

SCENE_FN.hall = (S) => {
  const P = S.P;
  let o = wallBg(S, 0, 640, '#0f2737', '#0a1b28');
  o += panels(S, 0, 170, 1600, 460, 9, 2, '#102a3a');
  o += stains(S, 0, 180, 1600, 440, 14, '#000', 0.25) + grimeStreaks(S, 0, 170, 1600, 440, 20);
  // ceiling
  S.d(lg(`${P}ceil`, 0, 0, 0, 1, [[0, '#03070b'], [1, '#0c1a24']]));
  o += `<rect width="1600" height="170" fill="url(#${P}ceil)"/>`;
  o += `<path d="M0,170 L1600,170" stroke="#2f4b5b" stroke-width="3"/>`;
  o += pipeH(S, 0, 700, 30, 12) + pipeH(S, 900, 1600, 30, 12) + pipeH(S, 0, 1600, 130, 8);
  // speaker (ceiling grille)
  o += `<rect x="790" y="36" width="20" height="18" fill="#0b151d"/>`;
  o += `<circle cx="800" cy="100" r="54" fill="#0b151d" stroke="#2f4b5b" stroke-width="4"/>`;
  for (let k = 0; k < 4; k++) o += `<circle cx="800" cy="100" r="${44 - k * 10}" fill="none" stroke="#03070b" stroke-width="5" stroke-dasharray="7 4"/>`;
  o += `<circle class="art-glow" cx="800" cy="100" r="5" fill="${C.redGlow}" opacity=".8"/><circle cx="800" cy="100" r="22" fill="url(#${P}glowR)" opacity=".4"/>`;
  o += seaWindow(S, 92, 172, 356, 316, { mullion: true, rx: 60 });
  // notice board
  o += `<rect x="1165" y="205" width="290" height="250" rx="4" fill="#3a3326" stroke="#1a150e" stroke-width="6"/>`;
  o += `<rect x="1175" y="215" width="270" height="230" fill="#4a4031" opacity=".7"/>`;
  o += paper(1190, 228, 70, 92, -4) + paper(1275, 224, 80, 64, 3) + paper(1370, 232, 64, 86, -2, '#d9cfa8');
  o += paper(1200, 336, 90, 62, 2) + paper(1305, 306, 60, 80, -6, '#e0d6c0') + paper(1378, 338, 58, 70, 5);
  o += `<rect x="1300" y="400" width="54" height="38" fill="#9aa7ad" opacity=".6" transform="rotate(4 1327 419)"/>`;
  o += `<path d="M1226,236 L1312,316 L1404,240" stroke="${C.red}" stroke-width="1.5" fill="none" opacity=".7"/>`;
  // kitchen corner

  o += `<rect x="1185" y="600" width="332" height="196" fill="#0e1e28" stroke="#04080c" stroke-width="3"/>`;
  o += `<rect x="1180" y="590" width="342" height="16" fill="#3e5a64"/>`;
  for (let i = 0; i < 3; i++) o += `<rect x="${1196 + i * 108}" y="620" width="96" height="160" rx="4" fill="#132631" stroke="#2c4a58"/><rect x="${1236 + i * 108}" y="640" width="18" height="5" rx="2" fill="#9aa7ad"/>`;
  o += `<rect x="1196" y="526" width="320" height="10" fill="#24404e"/>`;
  o += mug(1215, 558, '#cfd6cc') + mug(1262, 558, '#5f8f7e');
  o += `<path d="M1440,590 q-6,-40 24,-42 q30,2 24,42 Z" fill="#9aa7ad" opacity=".75"/><path d="M1488,558 q14,0 12,18" stroke="#9aa7ad" stroke-width="4" fill="none"/>`;
  o += `<rect x="1330" y="548" width="70" height="42" rx="3" fill="#0b151d"/><rect x="1336" y="554" width="44" height="28" fill="${C.sage}" opacity=".35" class="art-glow"/>`;
  o += floor(S, 640, 800, '#0b1923');
  // hanging lamp over table
  o += `<line x1="800" y1="170" x2="800" y2="250" stroke="#0b151d" stroke-width="4"/>`;
  o += lamp(S, 800, 262, 120, 640, 420, 'art-flick');
  o += lamp(S, 300, 180, 70, 260, 460, 'art-flick art-flick2');
  // far chairs (behind table)
  o += chairBack(590, 500, 90, 110) + chairBack(760, 492, 90, 110) + chairBack(930, 500, 90, 110);
  // table: top in perspective
  S.d(lg(`${P}tbl`, 0, 0, 0, 1, [[0, '#2c4a58'], [1, '#13242f']]));
  o += `<path d="M560,598 L1040,598 L1078,672 L522,672 Z" fill="url(#${P}tbl)" stroke="#04080c" stroke-width="2"/>`;
  o += `<rect x="522" y="672" width="556" height="18" fill="#0b151d"/>`;
  o += `<rect x="560" y="690" width="22" height="86" fill="#0b151d"/><rect x="1018" y="690" width="22" height="86" fill="#0b151d"/><rect x="790" y="690" width="20" height="70" fill="#070e14"/>`;
  o += `<ellipse cx="800" cy="636" rx="240" ry="30" fill="url(#${P}glowW)" opacity=".25"/>`;
  o += mug(640, 600, '#cfd6cc') + mug(930, 606, '#5f8f7e');
  o += `<rect x="740" y="618" width="110" height="34" rx="3" fill="#cfd6cc" opacity=".55" transform="rotate(-3 795 635)"/>`;
  o += `<rect x="868" y="612" width="54" height="36" rx="3" fill="#0b151d"/><rect x="872" y="616" width="46" height="28" fill="${C.pale}" opacity=".3" class="art-glow"/>`;
  // foreground chair silhouettes
  o += `<path d="M460,900 L470,760 Q470,740 492,740 L600,740 Q620,740 620,760 L630,900 Z" fill="#03070b"/>`;
  o += `<path d="M1000,900 L1010,770 Q1012,752 1034,752 L1130,752 Q1150,752 1150,772 L1160,900 Z" fill="#03070b"/>`;
  o += particles(S, 0, 170, 1600, 600, 50);
  o += vignette(S);
  return o;
};

SCENE_FN.corridor = (S) => {
  const P = S.P;
  const fx1 = 640, fx2 = 960, fy1 = 230, fy2 = 700;
  S.d(lgU(`${P}lw`, 0, 0, 640, 0, [[0, '#0d2232'], [1, '#050d15']]));
  S.d(lgU(`${P}rw`, 1600, 0, 960, 0, [[0, '#0c1f2e'], [1, '#050d15']]));
  S.d(lgU(`${P}cl`, 0, 0, 0, 230, [[0, '#0c1a24'], [1, '#03070b']]));
  S.d(lgU(`${P}fl`, 0, 900, 0, 700, [[0, '#10222e'], [1, '#03070b']]));
  let o = `<rect width="1600" height="900" fill="#03070b"/>`;
  o += `<path d="M0,0 L${fx1},${fy1} L${fx1},${fy2} L0,900 Z" fill="url(#${P}lw)"/>`;
  o += `<path d="M1600,0 L${fx2},${fy1} L${fx2},${fy2} L1600,900 Z" fill="url(#${P}rw)"/>`;
  o += `<path d="M0,0 L1600,0 L${fx2},${fy1} L${fx1},${fy1} Z" fill="url(#${P}cl)"/>`;
  o += `<path d="M0,900 L1600,900 L${fx2},${fy2} L${fx1},${fy2} Z" fill="url(#${P}fl)"/>`;
  // ribs (frames receding)
  const frames = [0, 0.3, 0.52, 0.68, 0.8, 0.89];
  for (const t of frames) {
    const x1 = fx1 * t, x2 = 1600 - (1600 - fx2) * t, y1 = fy1 * t, y2 = 900 - (900 - fy2) * t, wdt = 26 * (1 - t) + 4;
    o += `<path d="M${f(x1)},${f(y2)} L${f(x1)},${f(y1)} L${f(x2)},${f(y1)} L${f(x2)},${f(y2)}" stroke="#1a3442" stroke-width="${f(wdt)}" fill="none" opacity="${f(0.9 - t * 0.5)}"/>`;
    o += `<path d="M${f(x1)},${f(y2)} L${f(x1)},${f(y1)} L${f(x2)},${f(y1)} L${f(x2)},${f(y2)}" stroke="#4f6f78" stroke-width="1.5" fill="none" opacity="${f(0.35 - t * 0.25)}"/>`;
    if (t > 0) o += `<rect class="art-flick${t > 0.6 ? ' art-flick2' : ''}" x="${f(800 - 60 * (1 - t) - 12)}" y="${f(y1 + 2)}" width="${f(120 * (1 - t) + 24)}" height="${f(6 * (1 - t) + 3)}" fill="#e6fff5" opacity=".8"/>`;
  }
  // light pools on floor
  for (const t of [0.3, 0.52, 0.68, 0.8]) {
    const y = 900 - (900 - fy2) * (t + 0.08);
    o += `<ellipse cx="800" cy="${f(y)}" rx="${f(420 * (1 - t))}" ry="${f(60 * (1 - t))}" fill="url(#${P}glowW)" opacity=".18"/>`;
  }
  // side pipes
  o += `<path d="M0,120 L${fx1},${fy1 + 30}" stroke="url(#${P}pipeH)" stroke-width="26"/><path d="M0,120 L${fx1},${fy1 + 30}" stroke="#4f6f78" stroke-width="3" opacity=".5"/>`;
  o += `<path d="M1600,150 L${fx2},${fy1 + 40}" stroke="#14242e" stroke-width="22"/><path d="M1600,142 L${fx2},${fy1 + 37}" stroke="#4f6f78" stroke-width="3" opacity=".4"/>`;
  o += `<path d="M1600,760 L${fx2},${fy2 - 40}" stroke="#14242e" stroke-width="16"/>`;
  o += grimeStreaks(S, 0, 140, 600, 500, 14) + grimeStreaks(S, 1000, 140, 600, 500, 14);
  o += condensation(S, 980, 200, 600, 500, 90) + condensation(S, 0, 200, 600, 500, 90);
  // far door
  o += `<rect x="${fx1}" y="${fy1}" width="${fx2 - fx1}" height="${fy2 - fy1}" fill="#060d13"/>`;
  o += `<rect x="700" y="270" width="200" height="408" rx="6" fill="url(#${P}metal)" stroke="#020508" stroke-width="3"/>`;
  o += `<line x1="800" y1="272" x2="800" y2="676" stroke="#020508" stroke-width="4"/>`;
  o += hazard(S, 700, 270, 200, 14);
  o += `<rect x="770" y="340" width="60" height="44" rx="10" fill="#020608" stroke="#3e5a64" stroke-width="2"/><rect x="773" y="343" width="54" height="38" rx="9" fill="${C.sage}" opacity=".08"/>`;
  o += led(880, 470, C.red, 'art-blink', 4);
  o += `<ellipse cx="800" cy="676" rx="110" ry="8" fill="${C.red}" opacity=".12"/>`;
  // map on left wall (in perspective)
  o += `<path d="M126,270 L374,302 L374,452 L126,474 Z" fill="#0b151d" stroke="#2f4b5b" stroke-width="3"/>`;
  o += `<path d="M138,284 L362,312 L362,442 L138,460 Z" fill="#cfd6cc" opacity=".14"/>`;
  o += `<g stroke="${C.pale}" stroke-width="2.5" fill="none" opacity=".7"><path d="M160,330 L240,338 L240,400 L330,404 M240,338 L330,346 L330,404 M190,330 L190,420 L250,420"/><rect x="290" y="360" width="30" height="24"/><rect x="160" y="400" width="34" height="34"/></g>`;
  o += `<circle class="art-blink" cx="210" cy="372" r="5" fill="${C.redGlow}"/>`;
  o += `<path d="M126,270 L374,302" stroke="#9cc4b4" stroke-opacity=".3" stroke-width="2"/>`;
  // ceiling vent
  o += `<path d="M710,70 L890,70 L880,160 L720,160 Z" fill="#0b151d" stroke="#2f4b5b" stroke-width="3"/>`;
  for (let i = 0; i < 7; i++) o += `<path d="M${724 + i * 2},${84 + i * 11} L${876 - i * 2},${84 + i * 11}" stroke="#03070b" stroke-width="6"/>`;
  o += `<path d="M720,160 L880,160" stroke="${C.rust2}" stroke-width="3" opacity=".5"/>`;
  o += grimeStreaks(S, 720, 160, 160, 60, 4, C.rust2, 0.45);
  // camera
  o += `<rect x="1420" y="84" width="40" height="24" fill="#0b151d"/>`;
  o += `<path d="M1440,108 L1440,130" stroke="#0b151d" stroke-width="8"/>`;
  o += `<g transform="rotate(-18 1400 140)"><rect x="1340" y="118" width="110" height="48" rx="8" fill="#1a2d3a" stroke="#04080c" stroke-width="2"/><rect x="1328" y="124" width="20" height="36" rx="4" fill="#0b151d"/><circle cx="1336" cy="142" r="10" fill="#020609" stroke="#4f6f78" stroke-width="2"/></g>`;
  o += led(1420, 135, C.redGlow, 'art-blink', 3.5, -0.8);
  o += `<path d="M1336,150 L900,560 L1200,620 Z" fill="${C.red}" opacity=".035"/>`;
  o += particles(S, 200, 100, 1200, 700, 60);
  o += vignette(S);
  return o;
};

SCENE_FN.lab = (S) => {
  const P = S.P;
  let o = wallBg(S, 0, 760, '#11303a', '#0b2129');
  o += panels(S, 0, 110, 1600, 640, 8, 3, '#123441');
  o += stains(S, 0, 120, 1600, 600, 12, '#000', 0.2) + grimeStreaks(S, 0, 110, 1600, 600, 14);
  o += `<rect width="1600" height="110" fill="#050c11"/>` + pipeH(S, 0, 1600, 50, 14);
  o += floor(S, 760, 700, '#0c1f25');
  // tiled lower wall band
  o += `<rect x="0" y="640" width="1600" height="120" fill="#0f2a31" opacity=".8"/>`;
  for (let x = 0; x < 1600; x += 40) o += `<line x1="${x}" y1="640" x2="${x}" y2="760" stroke="#04090c" stroke-width="2" opacity=".6"/>`;
  o += `<line x1="0" y1="700" x2="1600" y2="700" stroke="#04090c" stroke-width="2" opacity=".6"/>`;
  o += lamp(S, 420, 120, 140, 520, 640) + lamp(S, 1100, 120, 140, 520, 640, 'art-flick art-flick2');
  // oxygen valve (left wall)
  o += pipeV(S, 95, 110, 190, 14) + pipeV(S, 95, 370, 640, 14);
  o += `<rect x="58" y="200" width="74" height="170" rx="8" fill="#0b151d" stroke="#2f4b5b" stroke-width="3"/>`;
  o += `<circle cx="95" cy="262" r="40" fill="none" stroke="${C.red}" stroke-width="7" opacity=".85"/>`;
  o += `<path d="M95,222 V302 M55,262 H135 M67,234 L123,290 M123,234 L67,290" stroke="${C.red}" stroke-width="4" opacity=".8"/><circle cx="95" cy="262" r="10" fill="#3e1512"/>`;
  o += `<circle cx="95" cy="338" r="20" fill="#cfd6cc" opacity=".8"/><circle cx="95" cy="338" r="16" fill="#0b151d"/><path d="M95,338 L104,326" stroke="${C.redGlow}" stroke-width="2.5"/>`;
  // bed
  o += `<ellipse cx="400" cy="748" rx="250" ry="16" fill="#000" opacity=".5"/>`;
  o += `<rect x="180" y="610" width="440" height="22" rx="4" fill="#3e5a64"/>`;
  o += `<path d="M190,560 L600,560 Q616,560 616,576 L616,610 L184,610 L184,566 Z" fill="#b7c4c2"/>`;
  o += `<path d="M190,560 L600,560 Q616,560 616,576 L616,610 L184,610 L184,566 Z" fill="url(#${P}shadowB)" opacity=".6"/>`;
  o += `<path d="M196,530 Q200,512 240,512 L320,516 Q330,540 316,560 L196,560 Z" fill="#dfe6e2"/>`;
  o += `<path d="M330,566 Q420,600 560,580 L590,610 L330,610 Z" fill="#8fa0a0" opacity=".6"/>`;
  o += `<rect x="200" y="632" width="14" height="110" fill="#1a2d3a"/><rect x="586" y="632" width="14" height="110" fill="#1a2d3a"/><rect x="200" y="700" width="400" height="10" fill="#1a2d3a"/>`;
  o += `<circle cx="207" cy="744" r="7" fill="#04080c"/><circle cx="593" cy="744" r="7" fill="#04080c"/>`;
  o += `<rect x="168" y="480" width="22" height="140" rx="4" fill="#2c4a58"/>`;
  o += `<path d="M600,480 L604,612" stroke="#9aa7ad" stroke-width="4"/><path d="M584,480 h40" stroke="#9aa7ad" stroke-width="4"/><path d="M604,484 q-16,10 -14,36 q2,20 14,22 q12,-2 14,-22 q2,-26 -14,-36" fill="#bfe6d6" opacity=".35"/>`;
  // medicine cabinet
  o += `<rect x="704" y="186" width="252" height="408" rx="6" fill="#0d1d24" stroke="#2f4b5b" stroke-width="4"/>`;
  for (let r = 0; r < 4; r++) {
    const y = 210 + r * 94;
    o += `<rect x="716" y="${y + 70}" width="228" height="8" fill="#3e5a64"/>`;
    for (let i = 0; i < 7; i++) {
      if (S.r() < 0.25) continue;
      const bx = 724 + i * 31, bh = S.rand(30, 62), col = S.pick(['#cfd6cc', '#9cc4b4', '#d9a441', '#5f8f7e', '#b7c4c2', C.red]);
      o += `<rect x="${bx}" y="${f(y + 70 - bh)}" width="22" height="${f(bh)}" rx="3" fill="${col}" opacity=".7"/><rect x="${bx + 2}" y="${f(y + 70 - bh - 6)}" width="18" height="7" fill="#1a2d3a"/>`;
    }
    if (r === 2) o += `<rect x="790" y="${y + 40}" width="60" height="30" fill="#000" opacity=".7"/>`;
  }
  o += `<rect x="716" y="198" width="110" height="384" fill="url(#${P}glass)"/><rect x="834" y="198" width="110" height="384" fill="url(#${P}glass)"/>`;
  o += `<line x1="830" y1="190" x2="830" y2="590" stroke="#2f4b5b" stroke-width="5"/>`;
  o += `<path d="M730,210 L770,560" stroke="#e4efe9" stroke-opacity=".12" stroke-width="10"/>`;
  o += `<path d="M846,300 l20,30 l-8,20 l26,40 M866,330 l24,-10" stroke="#e4efe9" stroke-opacity=".5" stroke-width="1.5" fill="none"/>`;
  // desk + computer
  o += `<rect x="1036" y="540" width="290" height="18" fill="#3e5a64"/><rect x="1050" y="558" width="16" height="60" fill="#1a2d3a"/><rect x="1296" y="558" width="16" height="60" fill="#1a2d3a"/>`;
  o += `<rect x="1170" y="510" width="20" height="32" fill="#0b151d"/><rect x="1140" y="534" width="80" height="8" fill="#0b151d"/>`;
  o += screen(S, 1080, 392, 200, 120, { color: C.pale, bg: '#0a2a2c', content:
    `<path d="M1090,452 l30,0 l8,-24 l10,44 l8,-20 l14,0 l6,-8 l6,8 l70,0" stroke="${C.glow}" stroke-width="2.5" fill="none"/>` +
    `<rect x="1090" y="404" width="80" height="6" fill="${C.pale}" opacity=".6"/><rect x="1090" y="484" width="120" height="5" fill="${C.pale}" opacity=".4"/><rect x="1236" y="404" width="34" height="18" fill="${C.redGlow}" opacity=".7"/>` });
  o += `<rect x="1060" y="528" width="70" height="12" rx="2" fill="#1a2d3a"/><rect x="1240" y="520" width="60" height="18" rx="3" fill="#cfd6cc" opacity=".5"/>`;
  // glass door
  o += `<rect x="1364" y="164" width="192" height="632" fill="#0b151d" stroke="#2f4b5b" stroke-width="5"/>`;
  o += `<rect x="1378" y="178" width="164" height="604" fill="#061218"/>`;
  o += `<rect x="1378" y="178" width="164" height="604" fill="url(#${P}glass)"/>`;
  o += `<path d="M1390,200 L1460,780 M1420,190 L1500,780" stroke="#e4efe9" stroke-opacity=".09" stroke-width="14"/>`;
  o += `<rect x="1378" y="440" width="164" height="26" fill="#9cc4b4" opacity=".15"/>`;
  o += `<path d="M1440,560 q20,-40 50,-10 q-20,20 -50,10" fill="#e4efe9" opacity=".12"/>`;
  o += `<rect x="1384" y="470" width="10" height="70" rx="4" fill="#9aa7ad"/>`;
  o += condensation(S, 1378, 178, 164, 604, 120);
  o += particles(S, 0, 110, 1600, 650, 40);
  o += vignette(S);
  return o;
};

function feed(S, x, y, w, h, kind) {
  // camera feed content inside a screen
  const c = C.pale;
  let o = '';
  if (kind === 'corridor') {
    o += `<path d="M${x},${y} L${x + w * 0.4},${y + h * 0.35} L${x + w * 0.6},${y + h * 0.35} L${x + w},${y} M${x},${y + h} L${x + w * 0.4},${y + h * 0.7} L${x + w * 0.6},${y + h * 0.7} L${x + w},${y + h}" stroke="${c}" stroke-opacity=".45" stroke-width="2" fill="none"/>`;
    o += `<rect x="${x + w * 0.4}" y="${y + h * 0.35}" width="${w * 0.2}" height="${h * 0.35}" fill="${c}" opacity=".12"/>`;
    o += `<path d="M${x + w * 0.5},${y + h * 0.42} a5,5 0 1 1 0.1,0 M${x + w * 0.5 - 6},${y + h * 0.68} l2,-16 h8 l2,16 Z" fill="#020608" stroke="#020608" stroke-width="3"/>`;
  } else if (kind === 'pods') {
    for (let i = 0; i < 4; i++) o += `<rect x="${f(x + 10 + i * (w - 20) / 4)}" y="${f(y + h * 0.25)}" width="${f((w - 20) / 4 - 8)}" height="${f(h * 0.6)}" rx="10" fill="none" stroke="${c}" stroke-opacity=".5" stroke-width="2"/>`;
  } else if (kind === 'map') {
    o += `<g stroke="${c}" stroke-opacity=".7" stroke-width="2" fill="none"><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.3}"/><path d="M${x + 14},${y + h / 2} H${x + w - 14} M${x + w / 2},${y + 10} V${y + h - 10}"/><rect x="${x + 16}" y="${y + 14}" width="${w * 0.2}" height="${h * 0.22}"/><rect x="${x + w * 0.7}" y="${y + h * 0.66}" width="${w * 0.2}" height="${h * 0.22}"/></g>`;
    o += `<rect class="art-blink" x="${x + w * 0.7}" y="${y + h * 0.66}" width="${w * 0.2}" height="${h * 0.22}" fill="${C.redGlow}" opacity=".55"/>`;
  } else if (kind === 'static') {
    for (let i = 0; i < 26; i++) o += `<rect x="${f(x + S.r() * w * 0.9)}" y="${f(y + S.r() * h)}" width="${f(S.rand(10, w * 0.5))}" height="${f(S.rand(1, 3))}" fill="#e4efe9" opacity="${f(S.rand(0.1, 0.5) * 100) / 100}"/>`;
  } else if (kind === 'warn') {
    o += `<rect x="${x + 10}" y="${y + h * 0.36}" width="${w - 20}" height="${h * 0.28}" fill="${C.red}" opacity=".7" class="art-blink"/>`;
    o += `<path d="M${x + w / 2},${y + h * 0.4} l${h * 0.1},${h * 0.18} h${-h * 0.2} Z" fill="#1a0505"/>`;
  } else if (kind === 'wave') {
    let d = `M${x + 8},${y + h / 2}`;
    for (let i = 1; i <= 24; i++) d += ` L${f(x + 8 + i * (w - 16) / 24)},${f(y + h / 2 + S.rand(-h * 0.3, h * 0.3))}`;
    o += `<path d="${d}" stroke="${C.glow}" stroke-width="2" fill="none"/>`;
  } else if (kind === 'face') { // a frozen face in the feed (the dark section monitors)
    o += `<ellipse cx="${x + w / 2}" cy="${y + h * 0.48}" rx="${w * 0.17}" ry="${h * 0.3}" fill="${c}" opacity=".25"/>`;
    o += `<rect x="${x + w / 2 - w * 0.09}" y="${y + h * 0.42}" width="${w * 0.05}" height="3" fill="#020608"/><rect x="${x + w / 2 + w * 0.04}" y="${y + h * 0.42}" width="${w * 0.05}" height="3" fill="#020608"/><rect x="${x + w / 2 - w * 0.05}" y="${y + h * 0.6}" width="${w * 0.1}" height="2" fill="#020608"/>`;
  }
  return o;
}

SCENE_FN.control = (S) => {
  const P = S.P;
  let o = wallBg(S, 0, 740, '#0c2130', '#081826');
  o += panels(S, 0, 60, 1600, 680, 8, 3, '#0e2535');
  o += stains(S, 0, 80, 1600, 600, 10, '#000', 0.25) + grimeStreaks(S, 0, 60, 1600, 600, 16);
  o += `<rect width="1600" height="62" fill="#04090d"/>` + pipeH(S, 0, 1600, 30, 10);
  o += floor(S, 740, 800, '#0a1822');
  // monitor wall
  o += `<rect x="302" y="102" width="996" height="356" rx="6" fill="#050b10" stroke="#24404e" stroke-width="4"/>`;
  const kinds = ['corridor', 'map', 'pods', 'static', 'wave', 'warn', 'static', 'corridor'];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
    const x = 322 + i * 242, y = 122 + r * 166, w = 222, h = 146, k = kinds[r * 4 + i];
    o += screen(S, x, y, w, h, { color: k === 'warn' ? C.redGlow : C.pale, bg: k === 'static' ? '#0d1a1c' : '#0a2228', content: feed(S, x, y, w, h, k) });
  }
  o += `<ellipse cx="800" cy="300" rx="560" ry="260" fill="url(#${P}glowG)" opacity=".18" class="art-glow"/>`;
  // keypad
  o += `<rect x="90" y="350" width="140" height="200" rx="8" fill="#0b151d" stroke="#2f4b5b" stroke-width="3"/>`;
  o += `<rect x="104" y="364" width="112" height="30" rx="3" fill="#0a2228"/><rect x="110" y="374" width="60" height="10" fill="${C.pale}" opacity=".5" class="art-glow"/>`;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) o += `<rect x="${106 + c * 38}" y="${404 + r * 34}" width="30" height="26" rx="4" fill="#1a2d3a" stroke="#3e5a64"/><rect x="${116 + c * 38}" y="${415 + r * 34}" width="10" height="4" fill="#9aa7ad" opacity=".6"/>`;
  o += led(214, 380, C.red, 'art-blink', 3.5);
  // door log panel
  o += `<rect x="1346" y="306" width="208" height="248" rx="6" fill="#0b151d" stroke="#2f4b5b" stroke-width="3"/>`;
  let log = '';
  for (let i = 0; i < 9; i++) {
    const y = 336 + i * 18;
    log += `<rect x="${1366 + (i === 6 ? 0 : 40)}" y="${y}" width="${i === 6 ? 150 : 110}" height="5" fill="${i === 6 ? C.redGlow : C.pale}" opacity="${i === 6 ? 0.85 : 0.5}"/><rect x="1500" y="${y}" width="26" height="5" fill="${C.pale}" opacity=".4"/>`;
  }
  o += screen(S, 1360, 322, 180, 176, { content: log });
  o += `<path d="M1426,516 q-8,10 -2,24 h22 q8,-14 -2,-24 Z" fill="none" stroke="${C.pale}" stroke-width="2" opacity=".6"/>`;
  // console
  S.d(lg(`${P}cons`, 0, 0, 0, 1, [[0, '#2c4a58'], [1, '#0f1f29']]));
  o += `<path d="M420,528 L1180,528 L1214,610 L386,610 Z" fill="url(#${P}cons)" stroke="#04080c" stroke-width="2"/>`;
  o += `<rect x="386" y="610" width="828" height="104" fill="#0b151d" stroke="#04080c" stroke-width="2"/>`;
  for (let i = 0; i < 26; i++) {
    const x = 440 + i * 28, y = 548 + (i % 3) * 18;
    o += `<rect x="${x}" y="${y}" width="18" height="10" rx="2" fill="${S.pick(['#1a2d3a', '#24404e', '#3e5a64'])}"/>`;
    if (S.r() < 0.35) o += led(x + 9, y - 5, S.pick([C.sage, C.sage, C.amber, C.redGlow]), S.r() < 0.5 ? 'art-blink' : 'art-glow', 2.2, f(-S.r() * 2));
  }
  o += `<rect x="740" y="540" width="120" height="50" rx="4" fill="#0a2228"/><rect x="746" y="546" width="108" height="38" fill="${C.pale}" opacity=".18" class="art-glow"/>`;
  for (let i = 0; i < 6; i++) o += `<rect x="${410 + i * 136}" y="626" width="110" height="72" rx="3" fill="#0f1f29" stroke="#1d3542"/>`;
  o += `<ellipse cx="800" cy="600" rx="420" ry="50" fill="url(#${P}glowG)" opacity=".3"/>`;
  // operator chair (seen from behind)
  o += `<rect x="790" y="800" width="20" height="50" fill="#04080c"/><path d="M720,856 L880,856" stroke="#04080c" stroke-width="10" stroke-linecap="round"/>`;
  o += `<path d="M716,800 Q712,660 760,648 L840,648 Q888,660 884,800 Q884,816 868,816 L732,816 Q716,816 716,800 Z" fill="#081016" stroke="#1d3542" stroke-width="3"/>`;
  o += `<path d="M740,672 Q800,660 860,672 L858,790 L742,790 Z" fill="#0f1f29"/>`;
  o += `<path d="M708,740 h-6 v50 M892,740 h6 v50" stroke="#081016" stroke-width="12" stroke-linecap="round"/>`;
  o += particles(S, 0, 60, 1600, 700, 40);
  o += vignette(S);
  return o;
};

SCENE_FN.oxygen = (S) => {
  const P = S.P;
  let o = wallBg(S, 0, 780, '#0c2028', '#081820');
  o += panels(S, 0, 170, 1600, 600, 10, 3, '#0d2630');
  o += stains(S, 0, 180, 1600, 580, 18, '#000', 0.3) + grimeStreaks(S, 0, 170, 1600, 580, 34, C.rust2, 0.3);
  o += `<rect width="1600" height="170" fill="#04090d"/>`;
  // main pipe
  o += `<rect x="864" y="56" width="696" height="88" fill="url(#${P}pipeH)"/>`;
  for (const x of [900, 1100, 1320, 1520]) o += `<rect x="${x}" y="46" width="22" height="108" rx="3" fill="url(#${P}pipeH)" stroke="#050c13" stroke-width="2"/>${rivetsRow(x + 5, 56, x + 18, 12)}${rivetsRow(x + 5, 144, x + 18, 12)}`;
  o += `<path d="M1000,60 L1540,60" stroke="#e4efe9" stroke-opacity=".18" stroke-width="4"/>`;
  o += grimeStreaks(S, 870, 120, 680, 40, 10, C.rust2, 0.45);
  o += `<g class="art-drift"><ellipse cx="1210" cy="150" rx="40" ry="10" fill="#cfe8e0" opacity=".12"/><ellipse cx="1240" cy="160" rx="70" ry="16" fill="#cfe8e0" opacity=".07"/></g>`;
  o += `<rect x="864" y="40" width="20" height="120" fill="#0b151d"/>`;
  o += pipeH(S, 0, 860, 90, 10);
  o += floor(S, 780, 600, '#0a1c22');
  o += lamp(S, 450, 172, 80, 400, 600, 'art-flick') + lamp(S, 1250, 172, 80, 360, 600, 'art-flick art-flick2');
  // tanks
  S.d(lg(`${P}tank`, 0, 0, 1, 0, [[0, '#0b1a1c'], [0.2, '#2e5a52'], [0.42, '#7fb4a2'], [0.55, '#3d6b5e'], [1, '#081416']]));
  const tanks = [[120, 230, 150], [295, 210, 160], [480, 230, 150], [655, 250, 135]];
  tanks.forEach(([x, y, w], i) => {
    const h = 740 - y;
    o += `<ellipse cx="${x + w / 2}" cy="742" rx="${w * 0.6}" ry="12" fill="#000" opacity=".5"/>`;
    o += `<path d="M${x},740 V${y + w * 0.4} Q${x},${y} ${x + w / 2},${y} Q${x + w},${y} ${x + w},${y + w * 0.4} V740 Z" fill="url(#${P}tank)"/>`;
    o += `<rect x="${x + w / 2 - 14}" y="${y - 26}" width="28" height="28" fill="#3e5a64"/><rect x="${x + w / 2 - 24}" y="${y - 34}" width="48" height="10" rx="3" fill="#24404e"/>`;
    o += `<rect x="${x}" y="${y + h * 0.42}" width="${w}" height="26" fill="#d9cfa8" opacity=".55"/>`;
    o += `<rect x="${x + w * 0.2}" y="${y + h * 0.42 + 8}" width="${w * 0.5}" height="5" fill="#2a3238" opacity=".7"/>`;
    o += `<rect x="${x}" y="${y + h * 0.78}" width="${w}" height="12" fill="#081416" opacity=".6"/>`;
    o += grimeStreaks(S, x + 10, y + 40, w - 20, h - 60, 5, C.rust2, 0.4);
    o += condensation(S, x, y + 20, w, h - 40, 26);
    o += `<rect x="${x + w * 0.35}" y="${y + 30}" width="6" height="${h - 60}" fill="#e4efe9" opacity=".12"/>`;
    if (i === 2) o += `<path d="M${x + w * 0.3},${y + h * 0.6} l8,-16 l10,8 l6,-14" stroke="${C.red}" stroke-width="3" fill="none"/>`;
  });
  o += `<path d="M195,230 Q195,190 260,190 L640,190 Q722,190 722,250" stroke="#24404e" stroke-width="10" fill="none"/>`;
  // gauge
  o += pipeV(S, 980, 410, 780, 10);
  o += `<circle cx="980" cy="320" r="92" fill="#0b151d" stroke="#3e5a64" stroke-width="6"/>`;
  o += `<circle cx="980" cy="320" r="78" fill="#cfd6cc" opacity=".85"/><circle cx="980" cy="320" r="78" fill="url(#${P}glass)"/>`;
  o += `<path d="M926,374 A76,76 0 0 1 1034,266" stroke="${C.sage}" stroke-width="10" fill="none" opacity=".7"/><path d="M1034,266 A76,76 0 0 1 1034,374" stroke="${C.red}" stroke-width="10" fill="none" opacity=".75"/>`;
  for (let a = 0; a <= 10; a++) { const t = Math.PI * (0.75 + a * 0.15); o += `<line x1="${f(980 + Math.cos(t) * 60)}" y1="${f(320 + Math.sin(t) * 60)}" x2="${f(980 + Math.cos(t) * 70)}" y2="${f(320 + Math.sin(t) * 70)}" stroke="#1a2228" stroke-width="3"/>`; }
  o += `<g class="art-tremble"><path d="M980,320 L928,358" stroke="#1a0505" stroke-width="5" stroke-linecap="round"/></g><circle cx="980" cy="320" r="8" fill="#1a2228"/>`;
  o += `<path d="M930,280 A60,60 0 0 1 990,262" stroke="#fff" stroke-opacity=".5" stroke-width="5" fill="none"/>`;
  // wires box
  o += `<rect x="1148" y="270" width="226" height="282" rx="4" fill="#0b151d" stroke="#3e5a64" stroke-width="4"/>`;
  o += `<rect x="1164" y="286" width="194" height="250" fill="#050a0e"/>`;
  const wc = ['#c8322b', '#d9a441', '#5f8f7e', '#4a7fa6'];
  for (let i = 0; i < 4; i++) {
    o += `<rect x="1176" y="${306 + i * 56}" width="18" height="18" fill="#3e5a64"/><rect x="1330" y="${306 + i * 56}" width="18" height="18" fill="#3e5a64"/>`;
    const tgt = [2, 0, 3, 1][i];
    o += `<path d="M1194,${315 + i * 56} C1260,${315 + i * 56 + 40} 1270,${315 + tgt * 56 - 30} 1330,${315 + tgt * 56}" stroke="${wc[i]}" stroke-width="6" fill="none" opacity=".9"/>`;
  }
  o += `<path d="M1240,520 q14,10 0,24 q20,8 34,-8" stroke="${C.amber}" stroke-width="5" fill="none"/>`;
  o += `<path d="M1374,270 L1396,300 L1396,560 L1374,552 Z" fill="#1a2d3a"/>`;
  o += hazard(S, 1148, 252, 226, 14);
  o += led(1360, 520, C.redGlow, 'art-blink', 4);
  o += `<g class="art-flick"><circle cx="1262" cy="535" r="4" fill="#fff6c8"/><circle cx="1262" cy="535" r="16" fill="url(#${P}glowA)"/></g>`;
  o += particles(S, 0, 170, 1600, 600, 60, 'art-drift', '#cfe8e0', 2.5);
  o += vignette(S);
  return o;
};

SCENE_FN.door = (S) => {
  const P = S.P;
  let o = wallBg(S, 0, 760, '#0b1d29', '#07131c');
  o += panels(S, 0, 80, 1600, 680, 9, 3, '#0c2230');
  o += stains(S, 0, 100, 1600, 600, 16, '#000', 0.35) + grimeStreaks(S, 0, 80, 1600, 650, 30, C.rust2, 0.35);
  o += `<rect width="1600" height="80" fill="#03070b"/>` + pipeH(S, 0, 1600, 40, 12);
  o += floor(S, 760, 800, '#091821');
  // massive frame
  o += `<rect x="560" y="120" width="480" height="680" fill="#050b10"/>`;
  o += hazard(S, 560, 120, 480, 20) + hazard(S, 560, 120, 18, 680) + hazard(S, 1022, 120, 18, 680);
  S.d(lg(`${P}door`, 0, 0, 1, 1, [[0, '#2a4452'], [0.5, '#1a2f3b'], [1, '#0c1820']]));
  o += `<rect x="582" y="142" width="436" height="652" rx="10" fill="url(#${P}door)" stroke="#020508" stroke-width="4"/>`;
  for (const y of [200, 420, 640]) o += `<rect x="592" y="${y}" width="416" height="40" fill="#0f1f29" stroke="#020508" stroke-width="2"/>${rivetsRow(606, y + 20, 996, 30)}`;
  o += `<path d="M800,146 V790" stroke="#020508" stroke-width="5"/>`;
  o += `<rect x="582" y="142" width="436" height="652" rx="10" fill="none" stroke="#9cc4b4" stroke-opacity=".12" stroke-width="2"/>`;
  o += grimeStreaks(S, 580, 300, 440, 480, 16, C.rust2, 0.5);
  // stencilled warning band (no text, just symbols)
  o += `<path d="M640,520 l22,-38 l22,38 Z M908,520 l22,-38 l22,38 Z" fill="none" stroke="${C.amber}" stroke-width="5" opacity=".7"/><rect x="659" y="496" width="6" height="12" fill="${C.amber}" opacity=".7"/><rect x="927" y="496" width="6" height="12" fill="${C.amber}" opacity=".7"/>`;
  // door window
  o += `<rect x="724" y="224" width="152" height="112" rx="14" fill="#020508" stroke="#3e5a64" stroke-width="6"/>`;
  S.d(`<clipPath id="${P}dw"><rect x="730" y="230" width="140" height="100" rx="10"/></clipPath>`);
  o += `<g clip-path="url(#${P}dw)"><rect x="730" y="230" width="140" height="100" fill="#010305"/>`;
  o += `<path d="M770,330 q0,-44 26,-50 q-8,-16 4,-26 q14,-4 18,12 q4,14 -6,16 q26,8 24,48 Z" fill="#0b1820" opacity=".8" class="art-slowpulse"/>`;
  o += `<g fill="#cfe8e0" opacity=".2"><ellipse cx="760" cy="282" rx="10" ry="12"/><rect x="750" y="258" width="4" height="16" rx="2"/><rect x="756" y="254" width="4" height="18" rx="2"/><rect x="762" y="256" width="4" height="17" rx="2"/><rect x="768" y="262" width="4" height="14" rx="2"/></g>`;
  o += `<rect x="730" y="230" width="140" height="100" fill="url(#${P}glass)"/>` + condensation(S, 730, 230, 140, 100, 30) + `</g>`;
  // opening panel
  o += pipeV(S, 1190, 560, 760, 6);
  o += `<rect x="1126" y="386" width="128" height="188" rx="6" fill="#0b151d" stroke="#3e5a64" stroke-width="3"/>`;
  o += `<rect x="1142" y="402" width="96" height="60" rx="3" fill="#1a0606"/><rect class="art-blink" x="1148" y="408" width="84" height="48" fill="${C.redGlow}" opacity=".5"/>`;
  o += `<circle cx="1190" cy="432" r="60" fill="url(#${P}glowR)" opacity=".5" class="art-glow"/>`;
  o += `<path d="M1176,424 h28 v20 h-28 Z M1182,424 v-8 a8,8 0 0 1 16,0 v8" stroke="#ffd8d0" stroke-width="3" fill="none"/>`;
  o += `<rect x="1150" y="478" width="80" height="80" rx="6" fill="#1a2d3a" stroke="#4f6f78"/><path d="M1176,498 q-6,20 4,42 M1190,494 q-4,24 2,48 M1204,498 q6,22 -2,42" stroke="#9cc4b4" stroke-width="2" fill="none" opacity=".6"/>`;
  // red emergency light over door
  o += `<rect x="770" y="84" width="60" height="18" rx="4" fill="#3e1512"/><g class="art-glow"><rect x="776" y="88" width="48" height="10" rx="3" fill="${C.redGlow}"/></g>`;
  o += `<path d="M770,102 L830,102 L960,500 L640,500 Z" fill="url(#${P}coneR)" opacity=".5" class="art-glow"/>`;
  // scratches on floor leading to the door
  o += `<g stroke="#cfd6cc" stroke-linecap="round" fill="none" opacity=".55">`;
  for (let i = 0; i < 5; i++) {
    const sx = 320 + i * 44, sy = 828 - i * 6;
    o += `<path d="M${sx},${sy} q${30 + i * 4},-24 ${80 - i * 8},-${56 + i * 4}" stroke-width="${f(2.5 - i * 0.2)}"/>`;
  }
  o += `</g><path d="M330,834 q50,-36 120,-80" stroke="#3e1512" stroke-width="3" fill="none" opacity=".6"/>`;
  o += `<ellipse cx="800" cy="796" rx="250" ry="14" fill="#000" opacity=".5"/>`;
  o += particles(S, 0, 80, 1600, 700, 50);
  o += vignette(S);
  return o;
};

SCENE_FN.dark = (S) => {
  const P = S.P;
  let o = wallBg(S, 0, 760, '#07131b', '#040b11');
  o += panels(S, 0, 60, 1600, 700, 8, 3, '#08161f');
  o += stains(S, 0, 80, 1600, 640, 20, '#000', 0.4) + grimeStreaks(S, 0, 60, 1600, 650, 30, C.rust, 0.35);
  o += `<rect width="1600" height="60" fill="#010305"/>`;
  o += floor(S, 760, 800, '#060f15');
  // archive shelving
  o += `<rect x="108" y="206" width="404" height="530" fill="#060c11" stroke="#1d3542" stroke-width="4"/>`;
  for (let r = 0; r < 5; r++) {
    const y = 220 + r * 104;
    o += `<rect x="112" y="${y + 92}" width="396" height="10" fill="#1d3542"/>`;
    let x = 122;
    while (x < 490) {
      const w = S.rand(14, 34), h = S.rand(50, 88);
      if (S.r() < 0.12) { x += w; continue; }
      const col = S.pick(['#3a3326', '#2e3a33', '#36302a', '#283844', '#4a4031']);
      o += `<rect x="${f(x)}" y="${f(y + 92 - h)}" width="${f(Math.min(w, 500 - x))}" height="${f(h)}" fill="${col}" stroke="#05090c"/><rect x="${f(x + 3)}" y="${f(y + 92 - h + 10)}" width="${f(Math.max(2, Math.min(w, 500 - x) - 6))}" height="5" fill="#cfd6cc" opacity=".25"/>`;
      x += w + 1;
    }
  }
  o += paper(160, 690, 80, 40, 14, '#bfb79c', 3) + paper(300, 700, 70, 34, -10, '#cfd6cc', 2);
  // monitors (old CRTs)
  const mon = [[612, 152, 150, 130, 'face'], [778, 148, 164, 136, 'static'], [958, 156, 150, 128, 'face'], [640, 300, 140, 140, 'wave'], [800, 300, 150, 146, 'face'], [968, 304, 140, 136, 'static']];
  o += `<rect x="604" y="440" width="512" height="18" fill="#0b151d"/>`;
  for (const [x, y, w, h, k] of mon) {
    o += `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="10" fill="#1a1f22" stroke="#05090c" stroke-width="3"/>`;
    o += screen(S, x + 8, y + 8, w - 16, h - 22, { color: C.pale, bg: '#081a1c', content: feed(S, x + 8, y + 8, w - 16, h - 22, k) });
    o += `<circle cx="${x + w - 14}" cy="${y + h - 7}" r="3" fill="${C.sage}" class="art-blink" style="animation-delay:-${f(S.r())}s"/>`;
  }
  o += `<ellipse cx="860" cy="300" rx="360" ry="220" fill="url(#${P}glowG)" opacity=".22" class="art-glow"/>`;
  // plaque
  o += `<rect x="708" y="528" width="244" height="104" rx="4" fill="#5a5040" stroke="#1a150e" stroke-width="4"/>`;
  o += `<rect x="716" y="536" width="228" height="88" fill="#7a6a52" opacity=".5"/>`;
  o += `<circle cx="760" cy="580" r="26" fill="none" stroke="#2a2218" stroke-width="4"/><path d="M760,554 V606" stroke="#2a2218" stroke-width="4"/><path d="M760,560 a20,20 0 0 0 0,40" fill="#2a2218" opacity=".7"/>`;
  for (let i = 0; i < 3; i++) o += `<rect x="${800 + i * 4}" y="${560 + i * 20}" width="${130 - i * 30}" height="6" fill="#2a2218" opacity=".75"/>`;
  for (const [x, y] of [[716, 536], [936, 536], [716, 616], [936, 616]]) o += `<circle cx="${x}" cy="${y}" r="4" fill="#2a2218"/>`;
  // staff files on a desk
  o += `<rect x="1184" y="560" width="312" height="20" fill="#1d2a30"/><rect x="1196" y="580" width="16" height="136" fill="#10181d"/><rect x="1468" y="580" width="16" height="136" fill="#10181d"/>`;
  o += `<g transform="rotate(-6 1260 540)"><rect x="1206" y="512" width="120" height="50" fill="#8c7a56"/><rect x="1206" y="506" width="44" height="10" fill="#8c7a56"/></g>`;
  o += `<g transform="rotate(8 1380 540)"><rect x="1320" y="516" width="120" height="46" fill="#a08c62"/><rect x="1330" y="526" width="34" height="26" fill="#cfd6cc" opacity=".6"/><path d="M1370,532 h60 M1370,542 h50" stroke="#2a2218" stroke-width="3"/></g>`;
  o += `<rect x="1250" y="430" width="100" height="40" fill="#cfd6cc" opacity=".25" transform="rotate(-14 1300 450)"/>`;
  o += `<rect x="1386" y="470" width="96" height="88" fill="#a08c62" transform="rotate(3 1430 514)"/><rect x="1398" y="482" width="34" height="40" fill="#cfd6cc" opacity=".55" transform="rotate(3 1430 514)"/>`;
  o += `<path d="M1440,560 l-30,60 l40,-10 Z" fill="#cfd6cc" opacity=".3"/>`;
  // hanging photo
  o += `<line x1="1340" y1="104" x2="1300" y2="148" stroke="#3a3326" stroke-width="2"/><line x1="1340" y1="104" x2="1380" y2="148" stroke="#3a3326" stroke-width="2"/>`;
  o += `<g transform="rotate(4 1340 250)"><rect x="1252" y="148" width="176" height="200" fill="#2a2218" stroke="#0d0a07" stroke-width="3"/><rect x="1266" y="162" width="148" height="150" fill="#8c8270" opacity=".6"/>`;
  for (let i = 0; i < 5; i++) {
    const x = 1284 + i * 28, y = 230 + (i % 2) * 6;
    o += `<circle cx="${x}" cy="${y}" r="10" fill="#2a2218" opacity=".85"/><path d="M${x - 14},${y + 70} q0,-50 14,-52 q14,2 14,52 Z" fill="#2a2218" opacity=".85"/>`;
  }
  o += `<path d="M1336,220 l26,22 M1362,220 l-26,22 M1340,214 l20,30" stroke="${C.red}" stroke-width="3" opacity=".8"/>`;
  o += `<rect x="1266" y="318" width="100" height="6" fill="#cfd6cc" opacity=".5"/></g>`;
  // a weak emergency lamp and dust
  o += lamp(S, 860, 66, 50, 200, 300, 'art-flick', true);
  o += particles(S, 0, 60, 1600, 700, 70, 'art-drift', '#9cc4b4', 1.8);
  o += `<rect width="1600" height="900" fill="#000" opacity=".25"/>`;
  o += vignette(S);
  return o;
};

SCENE_FN.mirror_room = (S) => {
  const P = S.P;
  S.d(lg(`${P}mw`, 0, 0, 0, 1, [[0, '#02050a'], [0.4, '#0a1822'], [1, '#050c12']]));
  let o = `<rect width="1600" height="760" fill="url(#${P}mw)"/>`;
  // ribbed walls curving in
  for (let i = 0; i < 9; i++) {
    const x = 40 + i * 190;
    o += `<path d="M${x},0 Q${x + (x < 800 ? 30 : -30)},380 ${x},760" stroke="#16303e" stroke-width="12" fill="none" opacity=".7"/><path d="M${x - 5},0 Q${x + (x < 800 ? 25 : -35)},380 ${x - 5},760" stroke="#4f6f78" stroke-width="1.5" fill="none" opacity=".25"/>`;
  }
  o += stains(S, 0, 50, 1600, 650, 12, '#000', 0.35);
  // glossy black floor
  S.d(lg(`${P}mf`, 0, 0, 0, 1, [[0, '#0a1620'], [1, '#010306']]));
  o += `<rect x="0" y="740" width="1600" height="160" fill="url(#${P}mf)"/>`;
  o += `<path d="M0,740 H1600" stroke="#9cc4b4" stroke-opacity=".2" stroke-width="2"/>`;
  // cold light from above onto the mirror
  o += `<path d="M740,0 L860,0 L1040,760 L560,760 Z" fill="url(#${P}cone)" opacity=".9"/>`;
  // mirror frame
  const mx = 612, my = 112, mw = 376, mh = 616;
  const arch = `M${mx},${my + mh} V${my + mw / 2} A${mw / 2},${mw / 2} 0 0 1 ${mx + mw},${my + mw / 2} V${my + mh} Z`;
  o += `<path d="M${mx - 10},${my + mh + 10} V${my + mw / 2} A${mw / 2 + 10},${mw / 2 + 10} 0 0 1 ${mx + mw + 10},${my + mw / 2} V${my + mh + 10} Z" fill="#1a2228" stroke="#4f6f78" stroke-width="3"/>`;
  S.d(`<clipPath id="${P}mc"><path d="${arch}"/></clipPath>`);
  S.d(lg(`${P}msil`, 0, 0, 1, 1, [[0, '#8fb0ae'], [0.35, '#2c4a58'], [0.6, '#0e1e28'], [1, '#5f7f86']]));
  o += `<path d="${arch}" fill="url(#${P}msil)"/>`;
  o += `<g clip-path="url(#${P}mc)">`;
  // reflected room: floor line, a doorway, two figures (one is a step behind)
  o += `<rect x="${mx}" y="${my + mh - 120}" width="${mw}" height="120" fill="#06101a" opacity=".6"/>`;
  o += `<rect x="${mx + 40}" y="${my + 300}" width="80" height="200" fill="#020508" opacity=".45"/>`;
  const fig = (x, y, sc, op) => `<g opacity="${op}" transform="translate(${x},${y}) scale(${sc})"><circle cx="0" cy="-150" r="24" fill="#020508"/><path d="M-20,-124 Q-46,-118 -50,-60 L-44,40 L-26,40 L-22,-20 L-16,120 L-2,120 L0,10 L2,120 L16,120 L22,-20 L26,40 L44,40 L50,-60 Q46,-118 20,-124 Z" fill="#020508"/></g>`;
  o += fig(800, 560, 1.05, 0.85);
  o += `<g class="art-slowpulse">${fig(880, 520, 0.8, 0.35)}</g>`;
  o += `<circle class="art-blink" cx="874" cy="398" r="2.2" fill="${C.glow}" style="animation-duration:5s"/><circle class="art-blink" cx="886" cy="398" r="2.2" fill="${C.glow}" style="animation-duration:5s"/>`;
  o += `<path d="M${mx + 30},${my + 40} L${mx + 140},${my + mh}" stroke="#fff" stroke-opacity=".1" stroke-width="40"/><path d="M${mx + 180},${my} L${mx + 260},${my + mh}" stroke="#fff" stroke-opacity=".06" stroke-width="16"/>`;
  o += `<path d="M${mx + 250},${my + 120} l-18,40 l14,10 l-30,60 m16,-70 l30,10 m-46,60 l-24,30" stroke="#e4efe9" stroke-opacity=".5" stroke-width="1.6" fill="none"/>`;
  o += `</g><path d="${arch}" fill="none" stroke="#9cc4b4" stroke-opacity=".5" stroke-width="3"/>`;
  // reflection of the mirror on the floor
  o += `<rect x="${mx}" y="742" width="${mw}" height="120" fill="#8fb0ae" opacity=".08"/>`;
  // core
  S.d(lg(`${P}core`, 0, 0, 1, 0, [[0, '#06121a'], [0.3, '#1d3a44'], [0.5, '#3d6b6e'], [0.7, '#1d3a44'], [1, '#06121a']]));
  o += `<ellipse cx="240" cy="712" rx="170" ry="20" fill="url(#${P}glowG)" opacity=".7"/>`;
  o += `<rect x="130" y="290" width="220" height="420" fill="url(#${P}core)"/>`;
  o += `<ellipse cx="240" cy="290" rx="110" ry="22" fill="#2c4a58" stroke="#04080c" stroke-width="3"/>`;
  o += `<rect x="96" y="268" width="288" height="26" rx="6" fill="#0b151d"/><rect x="96" y="690" width="288" height="28" rx="6" fill="#0b151d"/>`;
  for (let i = 0; i < 6; i++) {
    const y = 330 + i * 58;
    o += `<g class="art-glow" style="animation-delay:${-i * 0.6}s"><rect x="134" y="${y}" width="212" height="8" fill="${C.glow}" opacity=".85"/><rect x="134" y="${y - 6}" width="212" height="20" fill="${C.sage}" opacity=".25"/></g>`;
  }
  o += `<ellipse cx="240" cy="480" rx="180" ry="240" fill="url(#${P}glowG)" opacity=".35" class="art-slowpulse"/>`;
  o += `<path d="M120,720 q-40,30 -60,0 M360,720 q50,30 80,-10 M110,300 q-40,-60 -50,-120" stroke="#0b151d" stroke-width="10" fill="none"/>`;
  // terminal
  o += `<path d="M1300,670 L1310,560 L1350,560 L1360,670 Z" fill="#0b151d"/><rect x="1250" y="664" width="160" height="12" rx="3" fill="#0b151d"/>`;
  o += `<path d="M1196,560 L1464,560 L1450,600 L1210,600 Z" fill="#1a2d3a" stroke="#04080c" stroke-width="2"/>`;
  for (let i = 0; i < 12; i++) o += `<rect x="${1222 + i * 19}" y="572" width="14" height="6" rx="1" fill="#3e5a64"/>`;
  o += screen(S, 1210, 432, 240, 116, { color: C.glow, bg: '#07161a', content: `<rect x="1226" y="446" width="60" height="6" fill="${C.glow}" opacity=".7"/><rect x="1226" y="466" width="160" height="4" fill="${C.glow}" opacity=".45"/><rect x="1226" y="480" width="120" height="4" fill="${C.glow}" opacity=".45"/><rect class="art-blink" x="1226" y="500" width="10" height="14" fill="${C.glow}"/>` });
  o += `<ellipse cx="1330" cy="490" rx="200" ry="110" fill="url(#${P}glowG)" opacity=".25"/>`;
  o += particles(S, 0, 0, 1600, 760, 60, 'art-drift', '#dfeee8', 1.6);
  o += vignette(S);
  return o;
};

SCENE_FN.tunnel = (S) => {
  const P = S.P;
  S.d(rgU(`${P}tw`, 800, 360, 900, [[0, '#123040'], [0.5, '#0a1b26'], [1, '#02060a']]));
  let o = `<rect width="1600" height="900" fill="url(#${P}tw)"/>`;
  // curved hull ribs
  for (let i = 0; i < 8; i++) {
    const x = 60 + i * 210;
    const bend = (800 - x) * 0.08;
    o += `<path d="M${x},0 Q${x + bend},450 ${x},900" stroke="#0b1a24" stroke-width="30" fill="none"/><path d="M${x + 12},0 Q${x + 12 + bend},450 ${x + 12},900" stroke="#4f6f78" stroke-width="2" fill="none" opacity=".25"/>`;
    for (let y = 40; y < 880; y += 70) o += `<circle cx="${f(x + bend * Math.sin(Math.PI * y / 900))}" cy="${y}" r="3" fill="#03070b"/>`;
  }
  o += stains(S, 0, 0, 1600, 900, 18, '#000', 0.3) + grimeStreaks(S, 0, 100, 1600, 700, 30, C.rust2, 0.35);
  o += condensation(S, 0, 0, 1600, 800, 260);
  // light shaft from the hatch
  o += `<path d="M720,180 L880,180 L1000,900 L600,900 Z" fill="url(#${P}cone)" opacity=".8" class="art-slowpulse"/>`;
  // hatch overhead (ellipse in perspective)
  o += `<ellipse cx="800" cy="160" rx="118" ry="96" fill="#0b151d" stroke="#3e5a64" stroke-width="6"/>`;
  o += `<ellipse cx="800" cy="160" rx="96" ry="76" fill="#1a2d3a" stroke="#04080c" stroke-width="4"/>`;
  o += `<ellipse cx="800" cy="160" rx="50" ry="40" fill="none" stroke="#9aa7ad" stroke-width="8"/>`;
  o += `<path d="M750,160 H850 M800,120 V200 M765,132 L835,188 M835,132 L765,188" stroke="#9aa7ad" stroke-width="5"/><circle cx="800" cy="160" r="10" fill="#3e5a64"/>`;
  o += `<path d="M700,128 A100,80 0 0 1 860,90" stroke="${C.glow}" stroke-opacity=".5" stroke-width="5" fill="none"/>`;
  o += hazard(S, 690, 236, 220, 14);
  o += `<g class="art-flick"><rect x="770" y="66" width="60" height="8" rx="3" fill="#e6fff5"/></g>`;
  // ladder
  o += `<rect x="748" y="256" width="12" height="564" fill="#4f6f78"/><rect x="840" y="256" width="12" height="564" fill="#4f6f78"/>`;
  o += `<rect x="748" y="256" width="4" height="564" fill="#cfe8e0" opacity=".35"/><rect x="840" y="256" width="4" height="564" fill="#cfe8e0" opacity=".35"/>`;
  for (let y = 290; y < 810; y += 46) o += `<rect x="758" y="${y}" width="84" height="9" rx="3" fill="#3e5a64"/><rect x="758" y="${y}" width="84" height="3" fill="#cfe8e0" opacity=".3"/>`;
  o += grimeStreaks(S, 750, 300, 100, 500, 6, C.rust2, 0.5);
  // lockers
  o += `<rect x="104" y="304" width="352" height="472" fill="#060c11"/>`;
  for (let i = 0; i < 3; i++) {
    const x = 110 + i * 116;
    if (i === 1) {
      o += `<rect x="${x}" y="310" width="110" height="460" fill="#03070b"/>`;
      // diving suit with helmet
      o += `<circle cx="${x + 55}" cy="380" r="36" fill="#9aa7ad" opacity=".55"/><circle cx="${x + 55}" cy="384" r="22" fill="#0a1a22"/><path d="M${x + 42},376 a16,16 0 0 1 20,-8" stroke="#e4efe9" stroke-opacity=".6" stroke-width="3" fill="none"/>`;
      o += `<path d="M${x + 15},430 Q${x + 55},410 ${x + 95},430 L${x + 92},620 L${x + 70},620 L${x + 66},760 L${x + 44},760 L${x + 40},620 L${x + 18},620 Z" fill="#c8662b" opacity=".75"/>`;
      o += `<path d="M${x + 28},440 L${x + 30},610 M${x + 82},440 L${x + 80},610" stroke="#4a2410" stroke-width="3" opacity=".6"/><rect x="${x + 30}" y="470" width="50" height="12" fill="#cfd6cc" opacity=".6"/>`;
      o += `<path d="M${x + 110},310 L${x + 108},770 L${x + 116},776 L${x + 118},306 Z" fill="#1a2d3a"/>`;
    } else {
      o += `<rect x="${x}" y="310" width="110" height="460" fill="url(#${P}metal)" stroke="#020508" stroke-width="2"/>`;
      for (let k = 0; k < 6; k++) o += `<rect x="${x + 30}" y="${330 + k * 10}" width="50" height="4" rx="2" fill="#020508"/>`;
      o += `<rect x="${x + 88}" y="520" width="8" height="40" rx="3" fill="#9aa7ad"/><rect x="${x + 20}" y="420" width="70" height="20" fill="#d9cfa8" opacity=".35"/>`;
      o += grimeStreaks(S, x, 400, 110, 360, 4, C.rust2, 0.45);
    }
  }
  // control box
  o += pipeV(S, 1290, 640, 900, 8);
  o += `<rect x="1188" y="388" width="204" height="244" rx="6" fill="#0b151d" stroke="#3e5a64" stroke-width="4"/>`;
  o += hazard(S, 1188, 388, 204, 14);
  o += `<rect x="1206" y="420" width="90" height="56" rx="3" fill="#0a2228"/><rect x="1212" y="428" width="70" height="8" fill="${C.pale}" opacity=".6" class="art-glow"/><rect x="1212" y="446" width="50" height="6" fill="${C.pale}" opacity=".4"/>`;
  o += `<rect x="1320" y="420" width="30" height="150" rx="6" fill="#020508"/><rect x="1312" y="470" width="46" height="24" rx="5" fill="${C.red}"/><rect x="1330" y="430" width="10" height="44" fill="#9aa7ad"/>`;
  o += led(1220, 512, C.sage, 'art-glow', 5) + led(1250, 512, C.amber, 'art-blink', 5, -0.5) + led(1280, 512, C.redGlow, 'art-blink', 5, -1.1);
  o += `<rect x="1210" y="540" width="90" height="70" rx="4" fill="#1a2d3a" stroke="#4f6f78"/>`;
  // wet floor + puddle
  o += `<path d="M0,840 Q800,800 1600,840 V900 H0 Z" fill="#03080c"/>`;
  o += `<ellipse cx="800" cy="860" rx="300" ry="26" fill="#9cc4b4" opacity=".12" class="art-caustic"/>`;
  o += `<g class="art-bubbles" style="animation-duration:3.5s"><circle cx="800" cy="600" r="3" fill="#cfe8e0" opacity=".6"/></g>`;
  o += particles(S, 500, 200, 600, 700, 50, 'art-drift', '#dfeee8', 1.8);
  o += vignette(S);
  return o;
};

SCENE_FN.surface = (S) => {
  const P = S.P;
  S.d(lg(`${P}sky`, 0, 0, 0, 1, [[0, '#14304e'], [0.35, '#4a6a8a'], [0.62, '#d8a48c'], [0.78, '#f2d2a0'], [1, '#fbe6c0']]));
  S.d(lg(`${P}sea`, 0, 0, 0, 1, [[0, '#7a8fa0'], [0.2, '#3e5f78'], [1, '#0e2438']]));
  S.d(rgU(`${P}sun`, 1080, 520, 300, [[0, '#fff6dc', 1], [0.15, '#ffe1a8', 0.8], [0.5, '#f2b88a', 0.25], [1, '#f2b88a', 0]]));
  let o = `<rect width="1600" height="520" fill="url(#${P}sky)"/>`;
  o += `<circle cx="1080" cy="520" r="300" fill="url(#${P}sun)"/>`;
  // soft clouds
  o += `<g class="art-sway" opacity=".55"><ellipse cx="400" cy="250" rx="320" ry="26" fill="#f2c2a4" opacity=".45"/><ellipse cx="520" cy="300" rx="260" ry="16" fill="#e8b49a" opacity=".5"/><ellipse cx="1300" cy="200" rx="260" ry="20" fill="#9fb0c4" opacity=".5"/><ellipse cx="1100" cy="380" rx="380" ry="14" fill="#fbd8b0" opacity=".5"/></g>`;
  o += `<path d="M300,180 q10,-8 20,0 q10,-8 20,0 M380,210 q7,-6 14,0 q7,-6 14,0" stroke="#2a3a4a" stroke-width="2.5" fill="none" class="art-drift"/>`;
  o += `<path d="M1080,520 m-46,0 a46,46 0 0 1 92,0 Z" fill="#fff8e6"/>`;
  o += `<rect y="520" width="1600" height="380" fill="url(#${P}sea)"/>`;
  o += `<path d="M0,520 H1600" stroke="#fbe6c0" stroke-opacity=".6" stroke-width="2"/>`;
  // sun glitter column
  let g = `<g class="art-waves">`;
  for (let i = 0; i < 70; i++) {
    const y = 528 + Math.pow(S.r(), 1.4) * 360, spread = 30 + (y - 520) * 0.9, w = S.rand(10, 60) * (0.5 + (y - 520) / 360);
    g += `<rect x="${f(1080 + S.rand(-spread, spread) - w / 2)}" y="${f(y)}" width="${f(w)}" height="${f(1.5 + (y - 520) / 120)}" rx="1" fill="#ffe9c0" opacity="${f(S.rand(0.3, 0.85) * 100) / 100}"/>`;
  }
  for (let i = 0; i < 40; i++) {
    const y = 540 + S.r() * 360;
    g += `<path d="M${f(S.r() * 1700 - 50)},${f(y)} q30,-6 60,0 t60,0" stroke="#cfe0e8" stroke-opacity="${f(S.rand(0.1, 0.3) * 100) / 100}" stroke-width="2" fill="none"/>`;
  }
  o += g + '</g>';
  // a far ship and the rescue boat bow in the foreground
  o += `<path d="M300,518 l60,0 l-8,8 l-46,0 Z M326,518 v-14 h10 v14" fill="#2a3440" opacity=".7"/>`;
  o += `<path d="M0,900 L0,700 Q300,640 640,760 L760,900 Z" fill="#1a2430"/>`;
  o += `<path d="M0,700 Q300,640 640,760" stroke="#e4efe9" stroke-opacity=".5" stroke-width="4" fill="none"/>`;
  o += `<path d="M0,640 Q300,580 600,690" stroke="#c9d2d0" stroke-width="5" fill="none"/>`;
  for (let i = 0; i < 6; i++) { const x = 40 + i * 100, y = 640 - 28 + i * 9 + (i > 3 ? (i - 3) * 14 : 0); o += `<path d="M${x},${f(y + 4)} L${x + 6},${f(y + 64)}" stroke="#c9d2d0" stroke-width="5"/>`; }
  o += `<circle cx="280" cy="690" r="42" fill="none" stroke="#e0662b" stroke-width="18"/><path d="M280,648 v12 M238,690 h12 M322,690 h-12 M280,732 v-12" stroke="#f0eee8" stroke-width="18"/>`;
  o += `<path d="M0,900 L0,800 Q320,770 600,850 L660,900 Z" fill="#0e161e" opacity=".85"/>`;
  return o;
};

SCENE_FN.city = (S) => {
  const P = S.P;
  S.d(lg(`${P}sky`, 0, 0, 0, 1, [[0, '#02050c'], [0.55, '#0c1a2e'], [0.82, '#2a2f44'], [1, '#5a4a48']]));
  S.d(lg(`${P}wat`, 0, 0, 0, 1, [[0, '#141c2a'], [1, '#02050a']]));
  let o = `<rect width="1600" height="640" fill="url(#${P}sky)"/>`;
  for (let i = 0; i < 70; i++) o += `<circle cx="${f(S.r() * 1600)}" cy="${f(S.r() * 330)}" r="${f(S.rand(0.5, 1.5))}" fill="#e4efe9" opacity="${f(S.rand(0.2, 0.8) * 100) / 100}"/>`;
  o += `<ellipse cx="800" cy="640" rx="900" ry="120" fill="#d9a441" opacity=".08"/>`;
  // skyline layers
  const layer = (base, hmin, hmax, col, winP, step) => {
    let s = '', x = -20;
    while (x < 1620) {
      const w = S.rand(step * 0.6, step * 1.4), h = S.rand(hmin, hmax);
      s += `<rect x="${f(x)}" y="${f(base - h)}" width="${f(w)}" height="${f(h)}" fill="${col}"/>`;
      if (S.r() < 0.2) s += `<rect x="${f(x + w / 2 - 2)}" y="${f(base - h - 30)}" width="4" height="30" fill="${col}"/>`;
      for (let wy = base - h + 10; wy < base - 6; wy += 12) for (let wx = x + 6; wx < x + w - 6; wx += 10) {
        if (S.r() < winP) s += `<rect x="${f(wx)}" y="${f(wy)}" width="4" height="5" fill="${S.pick(['#f2d28a', '#ffe9b8', '#cfe3dc', '#f2b870'])}" opacity="${f(S.rand(0.5, 1) * 100) / 100}"/>`;
      }
      x += w + S.rand(0, 8);
    }
    return s;
  };
  o += `<g opacity=".7">${layer(640, 60, 180, '#141a28', 0.08, 60)}</g>`;
  o += layer(640, 30, 120, '#0a0f18', 0.16, 46);
  // landmark tower with blinking light
  o += `<path d="M980,640 L990,330 L996,250 L1002,330 L1012,640 Z" fill="#0a0f18"/><circle class="art-blink" cx="996" cy="248" r="3.5" fill="${C.redGlow}"/><circle cx="996" cy="248" r="12" fill="url(#${P}glowR)"/>`;
  // water + reflections
  o += `<rect y="640" width="1600" height="260" fill="url(#${P}wat)"/>`;
  let r = `<g class="art-waves">`;
  for (let i = 0; i < 160; i++) {
    const x = S.r() * 1600, y = 648 + Math.pow(S.r(), 1.3) * 230;
    r += `<rect x="${f(x)}" y="${f(y)}" width="${f(S.rand(6, 30))}" height="2" fill="${S.pick(['#f2d28a', '#cfe3dc', '#f2b870'])}" opacity="${f(S.rand(0.1, 0.45) * 100) / 100}"/>`;
  }
  o += r + '</g>';
  o += `<path d="M0,640 H1600" stroke="#f2d28a" stroke-opacity=".25"/>`;
  // foreground: dark shore and a railing, seen from far
  o += `<path d="M0,900 L0,800 Q400,770 800,820 Q1200,860 1600,790 L1600,900 Z" fill="#010205"/>`;
  o += `<path d="M0,760 L1600,740" stroke="#0a0f18" stroke-width="6"/>`;
  for (let x = 40; x < 1600; x += 120) o += `<rect x="${x}" y="${f(760 - x * 0.0125)}" width="6" height="80" fill="#05070c"/>`;
  o += `<rect width="1600" height="900" fill="url(#${P}vig)" opacity=".7"/>`;
  return o;
};

TITLE_FN = (S) => {
  const P = S.P;
  S.d(lg(`${P}abyss`, 0, 0, 0, 1, [[0, '#0d2a3e'], [0.3, '#071a28'], [0.6, '#030c14'], [1, '#010407']]));
  let o = `<rect width="1600" height="900" fill="url(#${P}abyss)"/>`;
  // god rays from the far surface (top right: title space, kept soft)
  o += `<g class="art-caustic" opacity=".7"><path d="M900,0 L1040,0 L760,620 L640,620 Z" fill="#9cc4b4" opacity=".06"/><path d="M1180,0 L1260,0 L900,620 L840,620 Z" fill="#9cc4b4" opacity=".05"/><path d="M1400,0 L1480,0 L1100,620 L1040,620 Z" fill="#9cc4b4" opacity=".04"/></g>`;
  // seabed ridge silhouettes
  o += `<path d="M0,470 Q160,420 300,450 T620,440 Q760,420 900,470 L1600,480 L1600,560 L0,560 Z" fill="#030b12"/>`;
  // station
  const Y = 520;
  S.d(lg(`${P}mod`, 0, 0, 0, 1, [[0, '#2c5670'], [0.5, '#163447'], [1, '#081722']]));
  let st = '';
  st += `<path d="M180,${Y} L180,470 Q180,440 210,440 L330,440 Q360,440 360,470 L360,${Y} Z" fill="url(#${P}mod)"/>`;
  st += `<path d="M360,500 L480,500 L480,486 L360,486 Z M620,500 L760,500 L760,488 L620,488 Z" fill="#0e2232"/>`;
  st += `<path d="M440,${Y} L440,440 A110,110 0 0 1 660,440 L660,${Y} Z" fill="url(#${P}mod)"/>`;
  st += `<path d="M480,420 A80,80 0 0 1 560,350" stroke="#9cc4b4" stroke-opacity=".3" stroke-width="4" fill="none"/>`;
  st += `<rect x="535" y="250" width="30" height="110" fill="#0e2232"/><rect x="520" y="236" width="60" height="18" rx="4" fill="#12293a"/><rect x="548" y="200" width="4" height="40" fill="#0e2232"/>`;
  st += `<path d="M740,${Y} L740,476 Q740,456 760,456 L860,456 Q880,456 880,476 L880,${Y} Z" fill="url(#${P}mod)"/>`;
  st += `<path d="M180,${Y} L880,${Y}" stroke="#04090e" stroke-width="6"/>`;
  for (let i = 0; i < 5; i++) st += `<circle cx="${470 + i * 40}" cy="460" r="8" fill="#bfe6d6" opacity=".75"/>`;
  for (let i = 0; i < 4; i++) st += `<rect x="${200 + i * 38}" y="470" width="18" height="12" rx="3" fill="#bfe6d6" opacity=".55"/>`;
  st += `<rect x="770" y="480" width="22" height="12" rx="3" fill="#bfe6d6" opacity=".5"/><rect x="820" y="480" width="22" height="12" rx="3" fill="#bfe6d6" opacity=".2"/>`;
  st += `<path d="M200,${Y} l-20,40 M340,${Y} l20,40 M460,${Y} l-16,40 M640,${Y} l16,40 M760,${Y} l-14,40 M860,${Y} l14,40" stroke="#0a1a26" stroke-width="8"/>`;
  st += `<path d="M180,470 Q180,440 210,440 L330,440 Q360,440 360,470 M440,440 A110,110 0 0 1 660,440 M740,476 Q740,456 760,456 L860,456 Q880,456 880,476" stroke="#9cc4b4" stroke-opacity=".25" stroke-width="2" fill="none"/>`;
  st += grimeStreaks(S, 190, 450, 680, 60, 12, '#020608', 0.4);
  o += `<ellipse cx="530" cy="470" rx="460" ry="150" fill="url(#${P}glowG)" opacity=".18"/>`;
  o += `<g id="${P}st">${st}</g>`;
  o += `<circle cx="550" cy="198" r="40" fill="url(#${P}glowG)"/><circle class="art-blink" cx="550" cy="198" r="4" fill="${C.glow}"/>`;
  o += `<ellipse cx="550" cy="460" rx="260" ry="70" fill="url(#${P}glowG)" opacity=".35" class="art-slowpulse"/>`;
  // the mirror: a still brine pool below — reflection is almost right
  S.d(lg(`${P}pool`, 0, 0, 0, 1, [[0, '#0e2a38'], [1, '#02070b']]));
  o += `<rect x="0" y="560" width="1600" height="340" fill="url(#${P}pool)"/>`;
  o += `<g opacity=".42"><use href="#${P}st" transform="translate(0,${2 * 560 + 1}) scale(1,-1)"/></g>`;
  // in the reflection one window burns red and a light is on that is off above
  o += `<circle cx="630" cy="660" r="30" fill="url(#${P}glowR)" opacity=".6"/><circle class="art-slowpulse" cx="630" cy="660" r="7" fill="${C.redGlow}" opacity=".85"/>`;
  o += `<rect x="820" y="628" width="22" height="12" rx="3" fill="${C.redGlow}" opacity=".5"/>`;
  o += `<path d="M0,560 H1600" stroke="#cfe8e0" stroke-opacity=".35" stroke-width="2"/>`;
  let ripple = `<g class="art-waves" opacity=".35">`;
  for (let i = 0; i < 40; i++) { const y = 566 + Math.pow(S.r(), 1.6) * 320; ripple += `<rect x="${f(S.r() * 1600)}" y="${f(y)}" width="${f(S.rand(40, 200))}" height="1.5" fill="#cfe8e0" opacity="${f(S.rand(0.15, 0.5) * 100) / 100}"/>`; }
  o += ripple + '</g>';
  o += particles(S, 0, 0, 1600, 900, 120, 'art-drift', '#cfe8e0', 2);
  o += `<rect width="1600" height="900" fill="url(#${P}vig)"/>`;
  return o;
};
