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
  const id = `${S.P}hz${x}_${y}`;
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
  return svgWrap(S.P, 1600, 900, `art-scene art-scene-${id}`, S.defs.join(''), body, overlays(S, darkX, darkY));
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

function headBlock(P, ch, e, charId, hairBack = '', hairFront = '', ears = true, neck = true) {
  const cx = 200, h = ch.chin - ch.top, EY = ch.top + h * 0.5;
  const head = headPath(cx, ch.top, ch.chin, ch.w, ch.jaw);
  let s = `<clipPath id="${P}hd"><path d="${head}"/></clipPath>`;
  s += hairBack;
  // neck
  if (neck) {
    const nk = `M${cx - 34},${ch.chin - 40} L${cx - 42},${ch.chin + 80} Q${cx},${ch.chin + 96} ${cx + 42},${ch.chin + 80} L${cx + 34},${ch.chin - 40} Z`;
    s += `<path d="${nk}" fill="url(#${P}neck)"/><path d="${nk}" fill="url(#${P}neckS)"/>`;
  }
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
    return { defs: d, svg: body + up(headBlock(P, ch, e, 'karim', '', hb + fr)) };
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
    return { defs: d, svg: body + up(`<g class="art-tremble">${headBlock(P, ch, e, 'hashim', '', hb + gl)}</g>`) };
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
    return { defs: d, svg: body + up(headBlock(P, ch, e, 'yusuf', '', hb)) };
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
  S.P = S.P.replace('s', 't');
  const body = (TITLE_FN || SCENE_FN.black)(S);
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
