// Puzzles (SPEC §7): code keypad, wires, order. DOM only through createElement/textContent.
// openPuzzle(host, spec, hooks) -> { promise: Promise<'success'|'skip'>, close() }
// After 3 failed attempts a skip button appears (with a short narrative nudge).

export const MAX_FAILS = 3;
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const arNum = (n) => String(n).replace(/[0-9]/g, (d) => AR_DIGITS[d]);
const fromArDigit = (ch) => { const i = AR_DIGITS.indexOf(ch); return i >= 0 ? String(i) : ch; };

const WIRE_COLORS = ['#4f8fc9', '#c9b24f', '#6fae7a', '#c97a4f', '#9a7ac9', '#c94f6a'];
const WIRE_MARKS = ['●', '▲', '■', '◆', '★', '✚'];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Fisher–Yates shuffle that never returns the original order (when length > 1). */
export function shuffled(list, rand = Math.random) {
  const a = list.slice();
  for (let tries = 0; tries < 20; tries++) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (a.length < 2 || a.some((x, i) => x !== list[i])) return a;
  }
  return a.reverse();
}

export function openPuzzle(host, spec, hooks = {}) {
  const sfx = hooks.sfx || (() => {});
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  let fails = 0;
  let done = false;

  host.replaceChildren();
  host.hidden = false;
  const box = el('div', 'puzzle-box');
  box.setAttribute('role', 'dialog');
  box.append(el('p', 'puzzle-prompt', spec.prompt || ''));
  const body = el('div', 'puzzle-body');
  const status = el('p', 'puzzle-status');
  status.setAttribute('aria-live', 'polite');
  const foot = el('div', 'puzzle-foot');
  box.append(body, status, foot);
  host.append(box);

  const finish = (result) => {
    if (done) return;
    done = true;
    cleanup();
    resolve(result);
  };
  const fail = (msg) => {
    fails++;
    sfx('error');
    box.classList.remove('puzzle-wrong'); void box.offsetWidth; box.classList.add('puzzle-wrong');
    status.textContent = msg;
    if (fails >= 1 && spec.hint && !box.querySelector('.puzzle-hint')) box.insertBefore(el('p', 'puzzle-hint', spec.hint), body);
    if (fails >= MAX_FAILS && !foot.querySelector('.puzzle-skip')) {
      foot.append(el('p', 'puzzle-nudge', 'رأسك يؤلمك والوقت يمضي… ربما هناك طريق آخر.'));
      const skip = el('button', 'btn puzzle-skip', 'اتركه وامضِ');
      skip.type = 'button';
      skip.addEventListener('click', () => { sfx('ui_back'); finish('skip'); });
      foot.append(skip);
    }
  };
  const win = () => { sfx('beep'); status.textContent = 'نجحت.'; box.classList.add('puzzle-solved'); setTimeout(() => finish('success'), 500); };

  let onKey = null;
  if (spec.type === 'code') onKey = buildCode(body, spec, { sfx, fail, win });
  else if (spec.type === 'wires') buildWires(body, spec, { sfx, fail, win });
  else buildOrder(body, spec, { sfx, fail, win });
  if (onKey) document.addEventListener('keydown', onKey, true);

  function cleanup() {
    if (onKey) document.removeEventListener('keydown', onKey, true);
    host.hidden = true;
    host.replaceChildren();
  }
  const first = box.querySelector('button');
  if (first) first.focus({ preventScroll: true });
  return { promise, close: () => { if (!done) { done = true; cleanup(); } }, get fails() { return fails; } };
}

/* ----- code keypad ----- */
function buildCode(body, spec, { sfx, fail, win }) {
  const answer = String(spec.answer);
  let entry = '';
  const display = el('div', 'code-display');
  display.setAttribute('dir', 'ltr');
  const render = () => { display.textContent = arNum(entry.padEnd(answer.length, '·')); };
  render();
  const pad = el('div', 'keypad');
  pad.setAttribute('dir', 'ltr');
  const press = (k) => {
    if (k === 'del') { entry = entry.slice(0, -1); sfx('ui_back'); }
    else if (k === 'ok') {
      if (entry === answer) return win();
      entry = ''; fail('الرمز خاطئ.');
    } else if (entry.length < answer.length) { entry += k; sfx('ui_select'); }
    render();
  };
  for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok']) {
    const b = el('button', 'btn key', k === 'del' ? 'امسح' : k === 'ok' ? 'أدخل' : arNum(k));
    b.type = 'button';
    b.dataset.key = k;
    if (k === 'ok') b.classList.add('key-ok');
    b.addEventListener('click', () => press(k));
    pad.append(b);
  }
  body.append(display, pad);
  return (e) => {
    const k = fromArDigit(e.key);
    if (/^[0-9]$/.test(k)) press(k);
    else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter') press('ok');
    else return;
    e.preventDefault(); e.stopPropagation();
  };
}

/* ----- wires: tap a left terminal, then the right terminal of the same color ----- */
function buildWires(body, spec, { sfx, fail, win }) {
  const n = Math.max(3, Math.min(6, spec.pairs | 0 || 4));
  const ids = [...Array(n).keys()];
  const right = shuffled(ids);
  const board = el('div', 'wires');
  board.setAttribute('dir', 'ltr');
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'wires-lines');
  svg.setAttribute('aria-hidden', 'true');
  const colL = el('div', 'wires-col');
  const colR = el('div', 'wires-col');
  let picked = null;
  const done = new Set();
  const term = (i, side) => {
    const b = el('button', 'btn wire-term', WIRE_MARKS[i]);
    b.type = 'button';
    b.style.setProperty('--wire', WIRE_COLORS[i]);
    b.dataset.wire = String(i);
    b.dataset.side = side;
    b.setAttribute('aria-label', side === 'L' ? 'طرف أيسر' : 'طرف أيمن');
    return b;
  };
  const drawLine = (a, b, color) => {
    const box = board.getBoundingClientRect();
    const ra = a.getBoundingClientRect(); const rb = b.getBoundingClientRect();
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', ra.right - box.left); line.setAttribute('y1', ra.top + ra.height / 2 - box.top);
    line.setAttribute('x2', rb.left - box.left); line.setAttribute('y2', rb.top + rb.height / 2 - box.top);
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', '6');
    line.setAttribute('stroke-linecap', 'round');
    svg.append(line);
  };
  ids.forEach((i) => {
    const b = term(i, 'L');
    b.addEventListener('click', () => {
      if (done.has(i)) return;
      colL.querySelectorAll('.wire-term').forEach((x) => x.classList.remove('picked'));
      picked = b; b.classList.add('picked'); sfx('ui_select');
    });
    colL.append(b);
  });
  right.forEach((i) => {
    const b = term(i, 'R');
    b.addEventListener('click', () => {
      if (!picked || done.has(i)) return;
      const li = Number(picked.dataset.wire);
      picked.classList.remove('picked');
      if (li === i) {
        done.add(i); picked.classList.add('linked'); b.classList.add('linked');
        drawLine(picked, b, WIRE_COLORS[i]); sfx('beep');
        picked = null;
        if (done.size === n) win();
      } else { picked = null; fail('شرارة! السلك في المكان الخطأ.'); }
    });
    colR.append(b);
  });
  board.append(colL, svg, colR);
  body.append(el('p', 'puzzle-help', 'المس طرفاً ثم الطرف الذي يحمل اللون والشكل نفسه.'), board);
}

/* ----- order: tap the items in the right order ----- */
function buildOrder(body, spec, { sfx, fail, win }) {
  const items = (spec.items || []).map(String);
  const order = shuffled(items.map((_, i) => i));
  const chosen = [];
  const pool = el('div', 'order-pool');
  const answer = el('ol', 'order-answer');
  const check = el('button', 'btn order-check', 'تأكيد الترتيب');
  check.type = 'button';
  check.disabled = true;
  const render = () => {
    pool.replaceChildren(); answer.replaceChildren();
    order.forEach((i) => {
      if (chosen.includes(i)) return;
      const b = el('button', 'btn order-item', items[i]);
      b.type = 'button';
      b.addEventListener('click', () => { chosen.push(i); sfx('ui_select'); render(); });
      pool.append(b);
    });
    chosen.forEach((i, pos) => {
      const li = el('li');
      const b = el('button', 'btn order-item placed', arNum(pos + 1) + '. ' + items[i]);
      b.type = 'button';
      b.addEventListener('click', () => { chosen.splice(pos, 1); sfx('ui_back'); render(); });
      li.append(b);
      answer.append(li);
    });
    check.disabled = chosen.length !== items.length;
  };
  check.addEventListener('click', () => {
    if (chosen.every((v, i) => v === i)) return win();
    chosen.length = 0; render(); fail('الترتيب لا يستقيم… حاول مجدداً.');
  });
  render();
  body.append(el('p', 'puzzle-help', 'المس الأحداث بالترتيب الصحيح. المس حدثاً مرتّباً لإرجاعه.'), answer, pool, check);
}
