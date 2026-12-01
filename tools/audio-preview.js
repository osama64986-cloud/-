// Listening test page for js/audio.js (no inline scripts; CSP-safe).
import { audio, audioDebug } from '../js/audio.js';

const $ = (id) => document.getElementById(id);
const btn = (label, cls, fn) => { const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls; b.addEventListener('click', fn); return b; };
const status = (t) => { $('status').textContent = t; };

async function unlock() { await audio.unlock(); status('الصوت يعمل: ' + audioDebug.state().context); }
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

async function build() {
  await audioDebug.manifest();
  $('unlock').addEventListener('click', unlock);
  $('stop').addEventListener('click', () => audio.music('stop'));
  for (const id of audioDebug.ids.music) {
    const b = btn(id, audioDebug.usesFile('music', id) ? 'real' : '', async () => {
      await audio.unlock(); audio.music(id);
      document.querySelectorAll('#music button').forEach((x) => x.classList.toggle('on', x === b));
    });
    b.dataset.id = id; $('music').append(b);
  }
  for (const id of audioDebug.ids.sfx) {
    const b = btn(id, audioDebug.usesFile('sfx', id) ? 'real' : '', async () => { await audio.unlock(); audio.sfx(id); });
    b.dataset.id = id; $('sfx').append(b);
  }
  for (const sp of audioDebug.ids.speakers) {
    $('voices').append(btn(sp, '', async () => {
      await audio.unlock();
      const text = $('text').value;
      audio.line(sp, text, 'neutral');
      if (sp === 'guardian' || sp === 'narrator') return;
      let i = 0;
      const h = setInterval(() => { audio.blip(sp); if ((i += 3) >= text.length) clearInterval(h); }, 75);
    }));
  }
  for (const key of ['master', 'music', 'sfx', 'voice']) {
    const l = document.createElement('label'); l.textContent = key;
    const r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 1; r.step = 0.01; r.value = key === 'music' ? 0.7 : 0.9;
    r.addEventListener('input', () => audio.setVolumes({ [key]: Number(r.value) }));
    l.append(r); $('vols').append(l);
  }
  $('oxyon').addEventListener('click', async () => { await audio.unlock(); audio.oxygen(Number($('oxy').value)); });
  $('oxy').addEventListener('input', () => audio.oxygen(Number($('oxy').value)));
  $('oxyoff').addEventListener('click', () => audio.oxygen(null));
}
build();
