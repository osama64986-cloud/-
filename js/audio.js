// «مرآة» audio: hybrid Web Audio engine (SPEC §13 / §13b).
// Every music and sfx id has a procedural (synthesized) version, so the game works with zero files.
// If assets/audio/manifest.json lists a real recording for an id, that file is used instead.
// Unknown ids only log a console warning. Nothing here may ever throw into the game.

const MUSIC_IDS = ['menu', 'ambient', 'tension', 'oxygen', 'guardian', 'yusuf', 'dark', 'vote', 'reveal', 'mirror',
  'ending_sad', 'ending_hope', 'ending_dread'];
const SFX_IDS = ['pod_open', 'door_open', 'door_slam', 'door_lock', 'alarm', 'oxygen_hiss', 'metal_groan', 'water_drip',
  'footsteps', 'running', 'heartbeat', 'breath', 'static', 'glitch', 'lights_off', 'power_up', 'typing', 'beep', 'error',
  'clue', 'vote', 'death', 'knock', 'radio', 'ui_select', 'ui_back', 'page'];
const SPEAKERS = ['narrator', 'player', 'guardian', 'layla', 'karim', 'hashim', 'yusuf', 'radio'];
const EXPRS = ['neutral', 'smile', 'sad', 'fear', 'anger', 'blank'];

const AUDIO_BASE = new URL('../assets/audio/', import.meta.url);
const XFADE = 1.5;            // music crossfade seconds
const MAX_SFX = 10;           // simultaneous one-shots (phones)
const MAX_BLIPS = 3;
const LOOKAHEAD = 0.6;        // scheduler horizon (s)

const warned = new Set();
function warn(msg) { if (!warned.has(msg)) { warned.add(msg); console.warn('[audio] ' + msg); } }
const clamp01 = (v) => (typeof v === 'number' && isFinite(v) ? Math.min(1, Math.max(0, v)) : null);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// ---------------------------------------------------------------- shared per-context resources
// A "kit" bundles one AudioContext (live or offline) with its buses and cached buffers,
// so the same generators render live or into an OfflineAudioContext (used by tests).
function makeKit(c) {
  const k = { c, dest: c.destination };
  const sr = c.sampleRate;
  // master chain: master -> soft limiter -> destination
  k.limiter = c.createDynamicsCompressor();
  k.limiter.threshold.value = -6; k.limiter.knee.value = 6; k.limiter.ratio.value = 12;
  k.limiter.attack.value = 0.003; k.limiter.release.value = 0.2;
  k.master = c.createGain();
  k.master.connect(k.limiter); k.limiter.connect(c.destination);
  k.music = c.createGain(); k.sfx = c.createGain(); k.voice = c.createGain();
  k.duck = c.createGain();     // ducks music while the Guardian speaks
  k.music.connect(k.duck); k.duck.connect(k.master); k.sfx.connect(k.master); k.voice.connect(k.master);
  // one shared reverb (generated impulse response: metal room, ~2.2 s)
  const len = Math.floor(sr * 2.2), ir = c.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.6) * (t < 0.01 ? t / 0.01 : 1); }
  }
  k.verb = c.createConvolver(); k.verb.buffer = ir;
  k.verbIn = c.createGain(); k.verbIn.gain.value = 0.5;
  k.verbIn.connect(k.verb); k.verb.connect(k.master);
  // reusable noise buffers
  const nlen = sr * 2;
  k.white = c.createBuffer(1, nlen, sr);
  k.pink = c.createBuffer(1, nlen, sr);
  const w = k.white.getChannelData(0), p = k.pink.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < nlen; i++) {
    const x = Math.random() * 2 - 1; w[i] = x;
    b0 = 0.99765 * b0 + x * 0.099046; b1 = 0.963 * b1 + x * 0.2965164; b2 = 0.57 * b2 + x * 1.0526913;
    p[i] = (b0 + b1 + b2 + x * 0.1848) * 0.18;
  }
  // bit-crush curve (16 amplitude steps) for the Guardian
  const n = 1024; k.crush = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; k.crush[i] = Math.round(x * 8) / 8; }
  // soft saturation curve
  k.sat = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; k.sat[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
  return k;
}

// ---------------------------------------------------------------- tiny synthesis helpers
function env(g, t, a, peak, dec, sus = 0.0001) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + dec);
}
function hold(k, n) { if (k.collect) k.collect.push(n); return n; }   // sustained sources owned by a track
function gain(k, v, dest) { const g = k.c.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
function osc(k, type, f, t, stop, dest, detune = 0) {
  const o = k.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (detune) o.detune.value = detune;
  o.connect(dest); o.start(t); o.stop(stop); if (stop - t > 1000) hold(k, o); return o;
}
function filt(k, type, f, q, dest) {
  const b = k.c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; b.connect(dest); return b;
}
function noise(k, t, dur, dest, pinkish = false, loop = true) {
  const s = k.c.createBufferSource(); s.buffer = pinkish ? k.pink : k.white; s.loop = loop;
  s.connect(dest); s.start(t, Math.random() * 1.5); if (dur != null) s.stop(t + dur); else hold(k, s); return s;
}
function shaper(k, curve, dest) { const w = k.c.createWaveShaper(); w.curve = curve; w.connect(dest); return w; }
function send(k, node, amt) { const g = gain(k, amt, k.verbIn); node.connect(g); return g; }

// piano-like tone: additive partials with slight inharmonicity, faster decay for upper partials
function piano(k, t, midi, vel, dest, { dur = 3.5, detune = 0, bright = 1 } = {}) {
  const f0 = mtof(midi);
  const out = gain(k, 1, dest);
  const lp = filt(k, 'lowpass', Math.min(9000, 1200 + f0 * 4 * bright), 0.4, out);
  const parts = [[1, 0.55, 1], [2.003, 0.22, 0.6], [3.009, 0.1, 0.4], [4.02, 0.05, 0.28]];
  for (const [r, a, d] of parts) {
    const g = gain(k, 0, lp);
    env(g, t, 0.004, a * vel, dur * d);
    osc(k, 'sine', f0 * r, t, t + dur * d + 0.05, g, detune);
  }
  // hammer "thump"
  const hg = gain(k, 0, lp); env(hg, t, 0.002, 0.08 * vel, 0.05);
  noise(k, t, 0.08, filt(k, 'bandpass', f0 * 2, 1, hg));
  return t + dur;
}
// sustained pad voice (detuned saws, lowpassed) with attack/release
function pad(k, t, midi, dur, vol, dest, { type = 'sawtooth', cutoff = 900, attack = 1.2, release = 1.5, detune = 7 } = {}) {
  const g = gain(k, 0, dest);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + Math.max(attack, dur - release));
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  const lp = filt(k, 'lowpass', cutoff, 0.7, g);
  osc(k, type, mtof(midi), t, t + dur + 0.05, lp, -detune);
  osc(k, type, mtof(midi), t, t + dur + 0.05, lp, detune);
  return g;
}
function thump(k, t, f, vol, dest, dur = 0.35) {     // heartbeat / drum
  const g = gain(k, 0, dest); env(g, t, 0.005, vol, dur);
  const o = k.c.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f * 2.2, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
  o.connect(g); o.start(t); o.stop(t + dur + 0.05);
  const ng = gain(k, 0, dest); env(ng, t, 0.002, vol * 0.25, 0.04);
  noise(k, t, 0.06, filt(k, 'lowpass', 600, 0.5, ng));
}
function drip(k, t, vol, dest) {
  const g = gain(k, 0, dest); env(g, t, 0.002, vol, 0.12);
  const o = k.c.createOscillator(); o.type = 'sine'; const f = rnd(900, 1500);
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.3, t + 0.05);
  o.connect(g); o.start(t); o.stop(t + 0.15); send(k, g, 0.9);
}
function creak(k, t, dur, vol, dest) {        // hull groan: slow wobbling low saw through resonant band
  const g = gain(k, 0, dest);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  const bp = filt(k, 'bandpass', rnd(250, 420), 9, g);
  const o = k.c.createOscillator(); o.type = 'sawtooth'; const f = rnd(38, 60);
  o.frequency.setValueAtTime(f, t);
  for (let i = 1; i <= 6; i++) o.frequency.linearRampToValueAtTime(f * rnd(0.8, 1.25), t + dur * i / 6);
  o.connect(bp); o.start(t); o.stop(t + dur + 0.05); send(k, g, 0.6);
}
function hum(k, t, dest, vol = 0.05) {          // station mains hum (persistent)
  const g = gain(k, vol, dest);
  const lp = filt(k, 'lowpass', 260, 0.5, g);
  osc(k, 'sawtooth', 50, t, t + 1e5, lp); osc(k, 'sine', 100, t, t + 1e5, lp);
  return g;
}
function water(k, t, dest, vol = 0.12, cutoff = 380) {   // deep water bed: pink noise, slow swell
  const g = gain(k, vol, dest);
  const lp = filt(k, 'lowpass', cutoff, 0.6, g);
  noise(k, t, null, lp, true);
  const lfo = k.c.createOscillator(); lfo.frequency.value = 0.07; const lg = gain(k, vol * 0.5, g.gain);
  lfo.connect(lg); lfo.start(t); lfo.stop(t + 1e5); hold(k, lfo);
  return g;
}

// ---------------------------------------------------------------- procedural music
// Each factory returns { out, step(until) } — sustained nodes are created at t0, notes are scheduled by step().
// Yusuf's theme (C major, gentle): [midi, beats]
const YUSUF_MOTIF = [[64, 1], [67, 1], [72, 2], [71, 1], [67, 1], [69, 2], [65, 1], [69, 1], [72, 1.5], [71, 0.5], [67, 4]];
const YUSUF_BASS = [48, 45, 41, 43];

function seq(k, t0) {   // simple beat-based scheduler state
  return { next: t0 + 0.05, i: 0 };
}

const MUSIC = {
  menu(k, out, t0) {
    water(k, t0, out, 0.1, 320);
    const dr = gain(k, 0.05, out); osc(k, 'sine', mtof(33), t0, t0 + 1e5, dr); osc(k, 'sine', mtof(40), t0, t0 + 1e5, dr, 4);
    const notes = [57, 60, 64, 62, 59, 55, 64, 67, 65, 60];
    const s = seq(k, t0 + 0.5);
    return (until) => {
      while (s.next < until) {
        const pv = gain(k, 1, out); send(k, pv, 0.7);
        piano(k, s.next, notes[s.i % notes.length], rnd(0.35, 0.55), pv, { dur: 5 });
        if (s.i % 4 === 0) piano(k, s.next, 45, 0.3, pv, { dur: 6 });
        s.i++; s.next += pick([2.2, 2.8, 3.4]);
      }
    };
  },
  ambient(k, out, t0) {
    hum(k, t0, out, 0.04); water(k, t0, out, 0.12, 260);
    const s = seq(k, t0 + 1);
    return (until) => {
      while (s.next < until) {
        if (Math.random() < 0.6) drip(k, s.next, 0.12, out); else creak(k, s.next, rnd(2.5, 4), 0.07, out);
        s.next += rnd(2.5, 6);
      }
    };
  },
  tension(k, out, t0) {
    water(k, t0, out, 0.06, 300);
    // metallic strings: FM tones, dissonant minor second
    const metal = gain(k, 0.0001, out);
    metal.gain.linearRampToValueAtTime(0.05, t0 + 4);
    const lp = filt(k, 'lowpass', 600, 2, metal);
    lp.frequency.linearRampToValueAtTime(1800, t0 + 20);
    for (const m of [52, 53, 64]) {
      const car = osc(k, 'sine', mtof(m), t0, t0 + 1e5, lp);
      const mod = k.c.createOscillator(); mod.frequency.value = mtof(m) * 3.5; const mg = gain(k, mtof(m) * 1.2, car.frequency);
      mod.connect(mg); mod.start(t0); mod.stop(t0 + 1e5); hold(k, mod);
    }
    send(k, metal, 0.5);
    const s = seq(k, t0 + 0.2), beat = 0.42;
    return (until) => {
      while (s.next < until) {
        const g = gain(k, 0, out); env(g, s.next, 0.005, s.i % 4 === 0 ? 0.22 : 0.12, 0.25);
        osc(k, 'sawtooth', mtof(s.i % 8 < 6 ? 28 : 29), s.next, s.next + 0.3, filt(k, 'lowpass', 300, 4, g));
        s.i++; s.next += beat;
      }
    };
  },
  oxygen(k, out, t0) {
    const s = seq(k, t0), br = seq(k, t0 + 0.5);
    return (until) => {
      while (s.next < until) {     // urgent tick + pulse
        const g = gain(k, 0, out); env(g, s.next, 0.001, s.i % 2 ? 0.07 : 0.14, 0.03);
        noise(k, s.next, 0.05, filt(k, 'highpass', 3500, 1, g));
        if (s.i % 4 === 0) thump(k, s.next, 45, 0.3, out, 0.2);
        s.i++; s.next += 0.3;
      }
      while (br.next < until) {   // breathing: in/out noise swells
        for (const [off, f, d] of [[0, 900, 1.4], [1.7, 600, 1.8]]) {
          const g = gain(k, 0, out), t = br.next + off;
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + d * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + d);
          noise(k, t, d + 0.05, filt(k, 'bandpass', f, 1.2, g), true);
        }
        br.next += 4;
      }
    };
  },
  guardian(k, out, t0) {
    const sub = gain(k, 0.1, out);
    osc(k, 'sine', 36, t0, t0 + 1e5, sub); osc(k, 'sine', 36.6, t0, t0 + 1e5, sub);
    const dr = gain(k, 0.04, out); osc(k, 'sawtooth', 72, t0, t0 + 1e5, filt(k, 'lowpass', 220, 1, dr));
    const s = seq(k, t0 + 1);
    return (until) => {
      while (s.next < until) {     // digital texture: crushed sample-and-hold blips
        const g = gain(k, 0, out); const cr = shaper(k, k.crush, g);
        const n = 3 + (Math.random() * 5 | 0);
        for (let j = 0; j < n; j++) {
          const t = s.next + j * 0.07;
          const og = gain(k, 0, cr); env(og, t, 0.002, 0.06, 0.05);
          osc(k, 'square', pick([110, 220, 165, 880, 1320]), t, t + 0.07, og);
        }
        g.gain.value = 1; send(k, g, 0.4);
        s.next += rnd(2, 5);
      }
    };
  },
  yusuf(k, out, t0) { return yusufTheme(k, out, t0, 0); },
  reveal(k, out, t0) {
    const w = gain(k, 0.6, out);
    const dist = shaper(k, k.sat, w);
    const yus = yusufTheme(k, dist, t0, 1);
    // rising dissonant cluster
    const cl = gain(k, 0.0001, out); cl.gain.exponentialRampToValueAtTime(0.06, t0 + 25);
    const lp = filt(k, 'lowpass', 400, 1, cl); lp.frequency.linearRampToValueAtTime(2400, t0 + 40);
    for (const m of [48, 49, 55, 56]) {
      const o = osc(k, 'sawtooth', mtof(m), t0, t0 + 1e5, lp);
      o.detune.linearRampToValueAtTime(rnd(150, 400), t0 + 40);
    }
    return yus;
  },
  dark(k, out, t0) {
    water(k, t0, out, 0.07, 180);
    const s = seq(k, t0 + 2);
    return (until) => {
      while (s.next < until) {
        if (Math.random() < 0.6) {          // reversed tone: slow swell, abrupt end
          const g = gain(k, 0, out), d = rnd(1.5, 3), t = s.next;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + d); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.03);
          osc(k, 'triangle', mtof(pick([57, 58, 62, 63, 69])), t, t + d + 0.05, g, rnd(-20, 20));
          send(k, g, 0.9);
        } else {                            // whisper: formant-filtered noise flutter
          const g = gain(k, 0, out), d = rnd(0.6, 1.3), t = s.next;
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.1); g.gain.linearRampToValueAtTime(0.0001, t + d);
          const bp = filt(k, 'bandpass', rnd(1500, 3200), 6, g);
          bp.frequency.linearRampToValueAtTime(rnd(900, 2500), t + d);
          noise(k, t, d + 0.05, bp); send(k, g, 1);
        }
        s.next += rnd(2.5, 6);
      }
    };
  },
  vote(k, out, t0) {
    // choir pad "ah": saws through vowel formants
    const ch = gain(k, 0.0001, out); ch.gain.linearRampToValueAtTime(0.035, t0 + 5);
    const fs = [700, 1220, 2600].map((f, i) => filt(k, 'bandpass', f, 8, gain(k, [1, 0.6, 0.25][i], ch)));
    for (const m of [45, 52, 57, 60]) for (const d of [-8, 8]) {
      const o = k.c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d;
      fs.forEach((f) => o.connect(f)); o.start(t0); o.stop(t0 + 1e5); hold(k, o);
    }
    send(k, ch, 0.6);
    const s = seq(k, t0 + 0.3);
    return (until) => {
      while (s.next < until) {     // heavy heartbeat drum ~48 bpm
        thump(k, s.next, 42, 0.5, out, 0.45); thump(k, s.next + 0.28, 40, 0.33, out, 0.4);
        s.next += 1.25;
      }
    };
  },
  mirror(k, out, t0) {
    const g = gain(k, 0.0001, out); g.gain.linearRampToValueAtTime(0.09, t0 + 3);
    // two near-identical tones beating against each other (1.5 Hz and 3 Hz beats)
    osc(k, 'sine', 220, t0, t0 + 1e5, g); osc(k, 'sine', 221.5, t0, t0 + 1e5, g);
    const g2 = gain(k, 0.03, out); osc(k, 'sine', 440, t0, t0 + 1e5, g2); osc(k, 'sine', 443, t0, t0 + 1e5, g2);
    water(k, t0, out, 0.04, 200);
    const s = seq(k, t0 + 3);
    return (until) => {
      while (s.next < until) {     // a piano note answered by its slightly-off reflection
        const m = pick([57, 60, 64, 69]), pv = gain(k, 1, out); send(k, pv, 0.8);
        piano(k, s.next, m, 0.3, pv, { dur: 4 }); piano(k, s.next + 0.9, m, 0.22, pv, { dur: 4, detune: -18 });
        s.next += rnd(5, 8);
      }
    };
  },
  ending_sad(k, out, t0) {
    const prog = [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61]];   // Dm Bb Gm A
    const s = seq(k, t0 + 0.3);
    return (until) => {
      while (s.next < until) {
        const ch = prog[s.i % prog.length], pv = gain(k, 1, out); send(k, pv, 0.7);
        ch.forEach((m, j) => piano(k, s.next + j * 0.55, m, j ? 0.3 : 0.4, pv, { dur: 5 }));
        if (s.i % 2 === 1) piano(k, s.next + 2.6, ch[3] + 12, 0.25, pv, { dur: 4 });
        s.i++; s.next += 4.4;
      }
    };
  },
  ending_hope(k, out, t0) {
    const prog = [[53, 60, 64, 69], [45, 57, 60, 64], [50, 57, 62, 65], [48, 55, 60, 64]];   // Fmaj7 Am Dm C
    const s = seq(k, t0 + 0.3);
    return (until) => {
      while (s.next < until) {
        const ch = prog[s.i % prog.length], pv = gain(k, 1, out); send(k, pv, 0.7);
        ch.forEach((m, j) => piano(k, s.next + j * 0.4, m, 0.32, pv, { dur: 5 }));
        const pg = gain(k, 1, out); send(k, pg, 0.5);
        ch.slice(1).forEach((m) => pad(k, s.next, m, 4.8, 0.025, pg, { type: 'triangle', cutoff: 1400, attack: 1.5 }));
        s.i++; s.next += 4.8;
      }
    };
  },
  ending_dread(k, out, t0) {
    // calm surface: slow waves
    const wv = gain(k, 0.12, out); const lp = filt(k, 'lowpass', 900, 0.5, wv);
    noise(k, t0, null, lp, true);
    const lfo = k.c.createOscillator(); lfo.frequency.value = 0.11; lfo.connect(gain(k, 0.1, wv.gain)); lfo.start(t0); lfo.stop(t0 + 1e5); hold(k, lfo);
    // ...and underneath, a sub tone that slowly goes out of tune
    const sub = gain(k, 0.0001, out); sub.gain.exponentialRampToValueAtTime(0.1, t0 + 20);
    osc(k, 'sine', 55, t0, t0 + 1e5, sub); const o2 = osc(k, 'sine', 55, t0, t0 + 1e5, sub);
    o2.detune.linearRampToValueAtTime(60, t0 + 60);
    const s = seq(k, t0 + 6);
    return (until) => {
      while (s.next < until) {      // a far, too-calm fragment of Yusuf's theme
        const pv = gain(k, 1, out); send(k, pv, 1);
        const [m] = YUSUF_MOTIF[s.i % YUSUF_MOTIF.length];
        piano(k, s.next, m, 0.12, pv, { dur: 3, detune: s.i * 3 });
        s.i++; s.next += rnd(3, 6);
      }
    };
  },
};

function yusufTheme(k, out, t0, broken) {
  const beat = 0.8;
  const s = { next: t0 + 0.3, i: 0, bar: 0, bass: t0 + 0.3 };
  const pg = gain(k, 1, out); send(k, pg, 0.4);
  return (until) => {
    while (s.bass < until) {     // soft warm pad + bass, 4 beats per chord
      const m = YUSUF_BASS[s.bar % 4];
      const det = broken ? rnd(-40, 40) * Math.min(1, s.bar / 6 + 0.3) : 0;
      piano(k, s.bass, m, 0.3, pg, { dur: 4, detune: det });
      pad(k, s.bass, m + 12, beat * 4 + 0.3, broken ? 0.02 : 0.03, pg, { type: 'triangle', cutoff: 900, detune: broken ? 25 : 6 });
      s.bar++; s.bass += beat * 4;
    }
    while (s.next < until) {
      const [m, b] = YUSUF_MOTIF[s.i % YUSUF_MOTIF.length];
      if (!broken || Math.random() > 0.12) {
        const det = broken ? rnd(-60, 60) * Math.min(1.5, 0.4 + s.i / 30) : 0;
        piano(k, s.next, m, 0.42, pg, { dur: 3.2, detune: det, bright: broken ? 1.6 : 0.9 });
      }
      s.i++;
      s.next += b * beat * (broken ? rnd(0.85, 1.25) : 1);
      if (s.i % YUSUF_MOTIF.length === 0) s.next += beat * 2;
    }
  };
}

// ---------------------------------------------------------------- procedural sfx
// Each takes (k, t, out) and returns its length in seconds.
const SFX = {
  pod_open(k, t, o) {
    const g = gain(k, 0, o); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    const hp = filt(k, 'highpass', 2500, 0.7, g); hp.frequency.linearRampToValueAtTime(900, t + 1.4); noise(k, t, 1.5, hp);
    SFX.door_lock(k, t, o, true); return 1.5;
  },
  door_open(k, t, o) {
    const g = gain(k, 0, o); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25, t + 0.3); g.gain.linearRampToValueAtTime(0.0001, t + 1.8);
    const bp = filt(k, 'bandpass', 180, 2, g); bp.frequency.linearRampToValueAtTime(420, t + 1.6); noise(k, t, 1.9, bp, true);
    const r = gain(k, 0, o); env(r, t, 0.3, 0.12, 1.4);
    osc(k, 'sawtooth', 55, t, t + 1.8, filt(k, 'lowpass', 200, 3, r));
    const hs = gain(k, 0, o); env(hs, t + 0.05, 0.05, 0.12, 0.9); noise(k, t + 0.05, 1, filt(k, 'highpass', 3000, 0.7, hs));
    send(k, g, 0.4); return 2;
  },
  door_slam(k, t, o) {
    thump(k, t, 48, 0.9, o, 0.6);
    const g = gain(k, 0, o); env(g, t, 0.002, 0.35, 0.5); noise(k, t, 0.5, filt(k, 'lowpass', 1500, 1, g));
    // metallic ring (inharmonic partials)
    const rg = gain(k, 0, o); env(rg, t, 0.002, 0.12, 1.6);
    for (const f of [187, 431, 677, 1133]) osc(k, 'sine', f, t, t + 1.7, rg);
    send(k, rg, 1); send(k, g, 0.8); return 2;
  },
  door_lock(k, t, o, quiet) {
    const g = gain(k, 0, o); env(g, t, 0.002, quiet ? 0.2 : 0.4, 0.12); noise(k, t, 0.15, filt(k, 'bandpass', 900, 3, g));
    thump(k, t, 90, 0.4, o, 0.15);
    if (!quiet) { const b = gain(k, 0, o); env(b, t + 0.2, 0.005, 0.12, 0.15); osc(k, 'square', 1320, t + 0.2, t + 0.4, filt(k, 'lowpass', 3000, 0.7, b)); }
    return 0.5;
  },
  alarm(k, t, o) {
    const g = gain(k, 0.0001, o); g.gain.linearRampToValueAtTime(0.18, t + 0.05);
    g.gain.setValueAtTime(0.18, t + 1.85); g.gain.linearRampToValueAtTime(0.0001, t + 2);
    const ob = osc(k, 'sawtooth', 600, t, t + 2.05, filt(k, 'lowpass', 2200, 1, g));
    for (let i = 0; i < 4; i++) { ob.frequency.setValueAtTime(600, t + i * 0.5); ob.frequency.linearRampToValueAtTime(900, t + i * 0.5 + 0.45); }
    send(k, g, 0.5); return 2.1;
  },
  oxygen_hiss(k, t, o) {
    const g = gain(k, 0, o); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25, t + 0.06); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    noise(k, t, 1.25, filt(k, 'highpass', 1800, 0.7, g)); return 1.25;
  },
  metal_groan(k, t, o) { creak(k, t, 3.5, 0.9, o); creak(k, t + 0.6, 2.8, 0.5, o); return 3.6; },
  water_drip(k, t, o) { drip(k, t, 0.4, o); return 1.2; },
  footsteps(k, t, o) { for (let i = 0; i < 4; i++) step(k, t + i * 0.42, o, 0.3); return 1.8; },
  running(k, t, o) { for (let i = 0; i < 7; i++) step(k, t + i * 0.2, o, 0.35); return 1.6; },
  heartbeat(k, t, o) { thump(k, t, 50, 0.7, o, 0.3); thump(k, t + 0.27, 46, 0.5, o, 0.3); return 0.8; },
  breath(k, t, o) {
    for (const [off, f, d, v] of [[0, 1100, 0.9, 0.45], [1.0, 700, 1.4, 0.35]]) {
      const g = gain(k, 0, o), s = t + off;
      g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(v, s + d * 0.4);
      for (let i = 1; i < 5; i++) g.gain.linearRampToValueAtTime(v * rnd(0.5, 1), s + d * (0.4 + i * 0.1)); // shaky
      g.gain.linearRampToValueAtTime(0.0001, s + d);
      noise(k, s, d + 0.05, filt(k, 'bandpass', f, 1.5, g), true);
    }
    return 2.5;
  },
  static(k, t, o) {
    const g = gain(k, 0, o); g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 10; i++) g.gain.setValueAtTime(rnd(0.03, 0.18), t + i * 0.06);
    g.gain.linearRampToValueAtTime(0.0001, t + 0.7);
    noise(k, t, 0.72, filt(k, 'bandpass', 2500, 0.5, g)); return 0.75;
  },
  glitch(k, t, o) {
    const g = gain(k, 1, o); const cr = shaper(k, k.crush, g);
    for (let i = 0; i < 8; i++) {
      const s = t + i * 0.045, og = gain(k, 0, cr); env(og, s, 0.001, 0.12, 0.035);
      if (i % 3 === 2) noise(k, s, 0.04, og); else osc(k, 'square', pick([140, 280, 1760, 3520, 95]), s, s + 0.045, og);
    }
    return 0.45;
  },
  lights_off(k, t, o) {
    thump(k, t, 60, 0.7, o, 0.4);
    const g = gain(k, 0, o); env(g, t, 0.01, 0.15, 1.6);
    const h = osc(k, 'sawtooth', 120, t, t + 1.7, filt(k, 'lowpass', 500, 1, g));
    h.frequency.exponentialRampToValueAtTime(30, t + 1.6); return 1.8;
  },
  power_up(k, t, o) {
    const g = gain(k, 0.0001, o); g.gain.exponentialRampToValueAtTime(0.12, t + 1.2); g.gain.linearRampToValueAtTime(0.0001, t + 1.6);
    const w = osc(k, 'sawtooth', 60, t, t + 1.65, filt(k, 'lowpass', 1800, 2, g));
    w.frequency.exponentialRampToValueAtTime(880, t + 1.4);
    thump(k, t + 1.3, 70, 0.3, o, 0.2); return 1.7;
  },
  typing(k, t, o) {
    let s = t;
    for (let i = 0; i < 12; i++) {
      const g = gain(k, 0, o); env(g, s, 0.001, rnd(0.12, 0.25), 0.03);
      noise(k, s, 0.04, filt(k, 'bandpass', rnd(2500, 4500), 2, g));
      s += rnd(0.07, 0.16);
    }
    return s - t + 0.1;
  },
  beep(k, t, o) {
    const g = gain(k, 0, o); env(g, t, 0.005, 0.18, 0.12);
    osc(k, 'square', 1320, t, t + 0.15, filt(k, 'lowpass', 3500, 0.7, g));
    const g2 = gain(k, 0, o); env(g2, t + 0.09, 0.005, 0.15, 0.12); osc(k, 'square', 1760, t + 0.09, t + 0.25, filt(k, 'lowpass', 3500, 0.7, g2));
    return 0.3;
  },
  error(k, t, o) {
    const g = gain(k, 0, o); g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 2; i++) { g.gain.setValueAtTime(0.16, t + i * 0.2); g.gain.setValueAtTime(0.0001, t + i * 0.2 + 0.15); }
    osc(k, 'sawtooth', 110, t, t + 0.4, filt(k, 'lowpass', 1200, 1, g)); osc(k, 'sawtooth', 116, t, t + 0.4, filt(k, 'lowpass', 1200, 1, g));
    return 0.45;
  },
  clue(k, t, o) {      // subtle, eerie: glassy tritone with a detuned shadow
    const pv = gain(k, 1, o); send(k, pv, 1);
    [[76, 0], [82, 0.14], [88, 0.28]].forEach(([m, d], i) => {
      const g = gain(k, 0, pv); env(g, t + d, 0.01, 0.11 - i * 0.02, 1.8);
      osc(k, 'sine', mtof(m), t + d, t + d + 2, g); osc(k, 'sine', mtof(m) * 1.004, t + d, t + d + 2, g);
    });
    return 2.2;
  },
  vote(k, t, o) {
    thump(k, t, 40, 0.9, o, 0.9);
    const rg = gain(k, 0, o); env(rg, t, 0.003, 0.14, 2.6);
    for (const f of [82, 196, 247, 330, 523]) osc(k, 'sine', f, t, t + 2.7, rg);
    send(k, rg, 0.9); return 2.8;
  },
  death(k, t, o) {
    thump(k, t, 35, 1, o, 1.0);
    const g = gain(k, 0, o); env(g, t, 0.003, 0.4, 0.6); noise(k, t, 0.6, filt(k, 'lowpass', 900, 0.7, g));
    const r = gain(k, 0.0001, o); r.gain.setValueAtTime(0.0001, t + 0.5); r.gain.linearRampToValueAtTime(0.04, t + 1.2); r.gain.linearRampToValueAtTime(0.0001, t + 4);
    osc(k, 'sine', 3800, t + 0.5, t + 4.05, r);   // ears ringing in the silence
    return 4.1;
  },
  knock(k, t, o) {
    for (const d of [0, 0.32, 0.62]) {
      thump(k, t + d, 80, 0.45, o, 0.18);
      const g = gain(k, 0, o); env(g, t + d, 0.001, 0.12, 0.25);
      for (const f of [310, 720]) osc(k, 'sine', f, t + d, t + d + 0.3, filt(k, 'lowpass', 1200, 1, g));
      send(k, g, 0.6);
    }
    return 1.2;
  },
  radio(k, t, o) {
    const g = gain(k, 0.4, o); g.gain.linearRampToValueAtTime(0.0001, t + 1.5);
    const bp = filt(k, 'bandpass', 800, 3, g);
    bp.frequency.setValueAtTime(600, t); bp.frequency.linearRampToValueAtTime(3000, t + 0.7); bp.frequency.linearRampToValueAtTime(1100, t + 1.4);
    noise(k, t, 1.5, bp);
    const w = gain(k, 0.04, g); const sw = osc(k, 'sine', 700, t, t + 1.5, w); sw.frequency.linearRampToValueAtTime(2400, t + 1.4);
    return 1.5;
  },
  ui_select(k, t, o) { const g = gain(k, 0, o); env(g, t, 0.002, 0.2, 0.06); osc(k, 'sine', 900, t, t + 0.08, g); return 0.1; },
  ui_back(k, t, o) { const g = gain(k, 0, o); env(g, t, 0.002, 0.2, 0.07); const s = osc(k, 'sine', 700, t, t + 0.09, g); s.frequency.exponentialRampToValueAtTime(450, t + 0.08); return 0.1; },
  page(k, t, o) {
    const g = gain(k, 0, o); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.15, t + 0.12); g.gain.linearRampToValueAtTime(0.0001, t + 0.4);
    const bp = filt(k, 'bandpass', 3000, 0.8, g); bp.frequency.linearRampToValueAtTime(5500, t + 0.35); noise(k, t, 0.42, bp);
    return 0.45;
  },
};
function step(k, t, o, v) {
  thump(k, t, 70, v * 0.7, o, 0.12);
  const g = gain(k, 0, o); env(g, t, 0.001, v * 0.35, 0.09);
  for (const f of [520, 1180]) osc(k, 'sine', f * rnd(0.95, 1.05), t, t + 0.12, g);
  noise(k, t, 0.05, filt(k, 'bandpass', 2200, 1, g));
  send(k, g, 0.4);
}

// ---------------------------------------------------------------- voices
const VOICE = {     // per-speaker blip timbre
  layla: { f: 540, spread: 70, type: 'triangle', dur: 0.05, cut: 2600, vol: 0.13 },
  karim: { f: 165, spread: 25, type: 'square', dur: 0.03, cut: 900, vol: 0.12 },
  hashim: { f: 205, spread: 20, type: 'sine', dur: 0.07, cut: 1600, vol: 0.08, breath: 0.12, vib: 6 },
  yusuf: { f: 290, spread: 35, type: 'sine', dur: 0.06, cut: 1400, vol: 0.16, warm: true },
  player: { f: 380, spread: 40, type: 'sine', dur: 0.04, cut: 2000, vol: 0.09 },
  radio: { f: 700, spread: 120, type: 'square', dur: 0.035, cut: 2200, vol: 0.06, breath: 0.08, band: true },
};
const EXPR_MOD = {
  neutral: { p: 1, v: 1, s: 1 }, smile: { p: 1.06, v: 1, s: 1.1 }, sad: { p: 0.9, v: 0.8, s: 0.7 },
  fear: { p: 1.15, v: 0.9, s: 1.6 }, anger: { p: 0.95, v: 1.3, s: 1.3 }, blank: { p: 1, v: 0.9, s: 0 },
};

function blipVoice(k, t, speaker, expr, o) {
  const v = VOICE[speaker], m = EXPR_MOD[expr] || EXPR_MOD.neutral;
  const f = v.f * m.p + rnd(-v.spread, v.spread) * m.s;
  const g = gain(k, 0, o); env(g, t, 0.006, v.vol * m.v, v.dur);
  const lp = filt(k, v.band ? 'bandpass' : 'lowpass', v.cut, v.band ? 2 : 0.6, g);
  const ob = osc(k, v.type, f, t, t + v.dur + 0.04, lp);
  if (v.vib) ob.frequency.linearRampToValueAtTime(f * 0.97, t + v.dur);
  if (v.warm) { const h = gain(k, 0.35, lp); osc(k, 'sine', f * 2, t, t + v.dur + 0.04, h); }
  if (v.breath) { const ng = gain(k, 0, o); env(ng, t, 0.01, v.breath * m.v, v.dur * 1.2); noise(k, t, v.dur * 1.4, filt(k, 'bandpass', 1400, 1.2, ng)); }
  return v.dur + 0.05;
}

// Guardian: cold low formant texture, bit-crushed, static attack, ending click. Length follows the text.
const VOWELS = [[270, 2290, 3010], [730, 1090, 2440], [530, 1840, 2480], [300, 870, 2240], [570, 840, 2410]];
function guardianVoice(k, t, text, o) {
  const len = Math.min(4.5, Math.max(1.2, (text ? String(text).length : 20) * 0.055));
  // static attack
  const sg = gain(k, 0, o); env(sg, t, 0.004, 0.25, 0.16); noise(k, t, 0.2, filt(k, 'highpass', 1500, 0.7, sg));
  const vs = t + 0.12;
  const out = gain(k, 0, o);
  out.gain.setValueAtTime(0.0001, vs);
  // syllable envelope
  let s = vs; const syl = 0.19;
  while (s < vs + len - 0.1) { out.gain.linearRampToValueAtTime(rnd(0.5, 0.8), s + 0.04); out.gain.linearRampToValueAtTime(0.12, s + syl - 0.02); s += syl; }
  out.gain.linearRampToValueAtTime(0.0001, vs + len);
  const lp = filt(k, 'lowpass', 2800, 0.7, out);
  const cr = shaper(k, k.crush, lp);
  const pre = gain(k, 0.9, cr);
  const fs = [0, 1, 2].map((i) => filt(k, 'bandpass', VOWELS[0][i], 7, gain(k, [1.4, 0.8, 0.4][i], pre)));
  for (let x = vs, i = 0; x < vs + len; x += syl, i++) {
    const vw = VOWELS[(i * 3 + (Math.random() * 2 | 0)) % VOWELS.length];
    fs.forEach((f, j) => f.frequency.setTargetAtTime(vw[j], x, 0.03));
  }
  for (const [f, d] of [[58, 0], [58, 6], [87, -4]]) {     // flat, emotionless pitch
    const ob = k.c.createOscillator(); ob.type = 'sawtooth'; ob.frequency.value = f; ob.detune.value = d;
    fs.forEach((fl) => ob.connect(fl)); ob.start(vs); ob.stop(vs + len + 0.05);
  }
  const sub = gain(k, 0, o); sub.gain.setValueAtTime(0.0001, vs); sub.gain.linearRampToValueAtTime(0.18, vs + 0.2);
  sub.gain.setValueAtTime(0.18, vs + len - 0.2); sub.gain.linearRampToValueAtTime(0.0001, vs + len);
  osc(k, 'sine', 41, vs, vs + len + 0.05, sub);
  send(k, out, 0.35);
  // ending click
  const ck = gain(k, 0, o); const e = vs + len + 0.02;
  ck.gain.setValueAtTime(0.0001, e); ck.gain.linearRampToValueAtTime(0.5, e + 0.001); ck.gain.exponentialRampToValueAtTime(0.0001, e + 0.02);
  osc(k, 'square', 2000, e, e + 0.03, ck);
  return len + 0.2;
}

// Oxygen-pressure layer: intensity rises as level falls.
function oxygenLayer(k, out, t0) {
  const L = { level: 1, next: t0 + 0.1, breath: t0 + 0.5 };
  const bed = gain(k, 0.0001, out);
  const lp = filt(k, 'lowpass', 120, 4, bed);
  osc(k, 'sawtooth', 41, t0, t0 + 1e5, lp);
  L.out = out; L.bed = bed; L.lp = lp;
  L.set = (lvl, t) => {
    L.level = lvl; const u = 1 - lvl;
    bed.gain.setTargetAtTime(0.03 + u * 0.12, t, 0.3);
    lp.frequency.setTargetAtTime(120 + u * 500, t, 0.3);
  };
  L.step = (until) => {
    const u = 1 - L.level;
    while (L.next < until) {
      const g = gain(k, 0, out); env(g, L.next, 0.001, 0.04 + u * 0.1, 0.03);
      noise(k, L.next, 0.04, filt(k, 'highpass', 3000 + u * 2000, 1, g));
      L.next += 1.0 - u * 0.75;
    }
    while (L.breath < until) {
      if (u > 0.35) {
        const d = 1.6 - u, g = gain(k, 0, out), t = L.breath;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 + u * 0.08, t + d * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + d);
        noise(k, t, d + 0.05, filt(k, 'bandpass', 800 + u * 400, 1.2, g), true);
      }
      L.breath += 3.2 - u * 1.8;
    }
  };
  return L;
}

// ---------------------------------------------------------------- engine state
let kit = null;                 // live kit
let unlocked = false;
let manifest = null, manifestP = null;
const buffers = new Map();      // path-key -> Promise<AudioBuffer|null>
const vols = { master: 0.9, music: 0.7, sfx: 0.9, voice: 0.8 };
let curMusic = null;            // { id, out, step, src, layer, timerOk }
let wantMusic = null;           // id requested (also before unlock)
let startedMusic = null;        // id last actually started
let musicToken = 0;
let oxy = null, oxyLevel = null;
let activeSfx = 0, activeBlips = 0, lastBlip = 0;
const exprOf = {};
let timer = null;

function canOpus() {
  try { const a = document.createElement('audio'); return !!a.canPlayType && a.canPlayType('audio/ogg; codecs="opus"') !== ''; } catch { return false; }
}
function loadManifest() {
  if (!manifestP) {
    // the single-file build has no audio files: skip the request, use procedural sounds
    const noFiles = !!globalThis.__MIRROR_FILES;
    manifestP = (noFiles ? Promise.resolve(null) : fetch(new URL('manifest.json', AUDIO_BASE))).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((m) => {
      const ok = (x) => x && typeof x === 'object' && !Array.isArray(x);
      manifest = ok(m) ? { sfx: ok(m.sfx) ? m.sfx : {}, music: ok(m.music) ? m.music : {}, layers: ok(m.layers) ? m.layers : {} } : { sfx: {}, music: {}, layers: {} };
      return manifest;
    });
  }
  return manifestP;
}
function safePath(p) { return typeof p === 'string' && /^[a-z0-9_\-/]+\.(ogg|mp3)$/i.test(p) && !p.includes('..'); }
function filesFor(group, id) {
  const list = manifest && manifest[group] && Object.prototype.hasOwnProperty.call(manifest[group], id) ? manifest[group][id] : null;
  if (!Array.isArray(list)) return null;
  const files = list.filter(safePath);
  if (!files.length) return null;
  const opus = canOpus();
  return files.sort((a, b) => (/\.ogg$/i.test(a) === opus ? -1 : 1) - (/\.ogg$/i.test(b) === opus ? -1 : 1));
}
async function decodeFirst(c, files) {
  for (const f of files) {
    try {
      const r = await fetch(new URL(f, AUDIO_BASE));
      if (!r.ok) continue;
      const ab = await r.arrayBuffer();
      const buf = await new Promise((res, rej) => { const p = c.decodeAudioData(ab, res, rej); if (p && p.catch) p.catch(rej); });
      buf._mp3 = /\.mp3$/i.test(f);
      return buf;
    } catch { /* try the twin */ }
  }
  return null;
}
function getBuffer(group, id) {
  const key = group + ':' + id;
  if (buffers.has(key)) return buffers.get(key);
  const files = filesFor(group, id);
  const p = files && kit ? decodeFirst(kit.c, files) : Promise.resolve(null);
  buffers.set(key, p);
  p.then((b) => { p.ready = b; });
  return p;
}

function ensureKit() {
  if (kit) return kit;
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try { kit = makeKit(new AC({ latencyHint: 'playback' })); } catch { try { kit = makeKit(new AC()); } catch { return null; } }
  applyVolumes();
  return kit;
}
function applyVolumes() {
  if (!kit) return;
  const t = kit.c.currentTime;
  kit.master.gain.setTargetAtTime(vols.master, t, 0.05);
  kit.music.gain.setTargetAtTime(vols.music, t, 0.05);
  kit.sfx.gain.setTargetAtTime(vols.sfx, t, 0.05);
  kit.voice.gain.setTargetAtTime(vols.voice, t, 0.05);
}
function tick() {
  if (!kit || kit.c.state !== 'running') return;
  const until = kit.c.currentTime + LOOKAHEAD;
  try {
    if (curMusic && curMusic.step) curMusic.step(until);
    if (oxy) oxy.step(until);
  } catch (e) { warn('scheduler: ' + (e && e.message)); }
}
function startTimer() { if (!timer) timer = setInterval(tick, 150); }

function fadeOutAndDrop(track, t) {
  if (!track) return;
  track.step = null;
  try {
    track.out.gain.cancelScheduledValues(t);
    track.out.gain.setValueAtTime(Math.max(0.0001, track.out.gain.value), t);
    track.out.gain.linearRampToValueAtTime(0.0001, t + XFADE);
  } catch { /* ignore */ }
  setTimeout(() => {
    for (const n of [track.src, track.layer, ...(track.nodes || [])]) { try { if (n) n.stop(); } catch { /* ignore */ } }
    try { track.out.disconnect(); } catch { /* ignore */ }
  }, XFADE * 1000 + 200);
}

async function startMusic(id) {
  const token = ++musicToken;
  const k = kit; const c = k.c;
  const old = curMusic; curMusic = null;
  fadeOutAndDrop(old, c.currentTime);
  if (id === 'stop') return;
  await loadManifest();
  let buf = null;
  if (filesFor('music', id)) buf = await getBuffer('music', id);
  if (token !== musicToken) return;            // superseded
  const t = c.currentTime + 0.02;
  const out = gain(k, 0.0001, k.music);
  out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(1, t + XFADE);
  const track = { id, out, step: null };
  if (buf) {
    const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
    if (buf._mp3 && buf.duration > 1) { s.loopStart = 0.03; s.loopEnd = buf.duration - 0.03; }
    s.connect(out); s.start(t); track.src = s;
  } else {
    k.collect = track.nodes = [];
    try { track.step = MUSIC[id](k, out, t); } catch (e) { warn('music ' + id + ': ' + (e && e.message)); }
    k.collect = null;
  }
  // real water/pressure bed under the coldest procedural tracks, if the file exists
  if (!buf && (id === 'dark' || id === 'guardian' || id === 'reveal') && filesFor('layers', 'deep')) {
    const lb = await getBuffer('layers', 'deep');
    if (lb && token === musicToken) {
      const s = c.createBufferSource(); s.buffer = lb; s.loop = true;
      s.connect(gain(k, id === 'dark' ? 0.5 : 0.35, out)); s.start(c.currentTime + 0.02); track.layer = s;
    }
  }
  curMusic = track;
  tick();
}

function playSfx(id) {
  const k = kit; const c = k.c;
  if (activeSfx >= MAX_SFX) return;
  const t = c.currentTime + 0.01;
  const bp = filesFor('sfx', id) ? getBuffer('sfx', id) : null;
  const buf = bp && bp.ready;
  const out = gain(k, buf ? 0.8 : 1, k.sfx);
  let len;
  if (buf) {
    const s = c.createBufferSource(); s.buffer = buf; s.connect(out); s.start(t);
    s.playbackRate.value = rnd(0.97, 1.03);
    len = buf.duration;
  } else {
    try { len = SFX[id](k, t, out); } catch (e) { warn('sfx ' + id + ': ' + (e && e.message)); len = 0.1; }
  }
  activeSfx++;
  setTimeout(() => { activeSfx--; try { out.disconnect(); } catch { /* ignore */ } }, (len + 0.6) * 1000);
}

function onVisibility() {
  if (!kit) return;
  try {
    if (document.hidden) kit.c.suspend();
    else if (unlocked) kit.c.resume().then(tick);
  } catch { /* ignore */ }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);

function ready() { return unlocked && kit && kit.c.state === 'running'; }

// ---------------------------------------------------------------- public interface (SPEC §13)
export const audio = {
  unlock() {
    const k = ensureKit();
    if (!k) return Promise.resolve(false);
    unlocked = true;
    startTimer();
    // iOS: play a 1-sample silent buffer inside the gesture
    try { const s = k.c.createBufferSource(); s.buffer = k.c.createBuffer(1, 1, k.c.sampleRate); s.connect(k.c.destination); s.start(0); } catch { /* ignore */ }
    const resumed = (k.c.state === 'running' || (typeof document !== 'undefined' && document.hidden)) ? Promise.resolve() : k.c.resume().catch(() => {});
    return resumed.then(loadManifest).then(() => {
      for (const id of Object.keys(manifest.sfx)) if (SFX_IDS.includes(id)) getBuffer('sfx', id);
      if (wantMusic && startedMusic !== wantMusic) { startedMusic = wantMusic; startMusic(wantMusic); }
      if (oxyLevel != null && !oxy) audio.oxygen(oxyLevel);
      return true;
    }).catch(() => false);
  },
  music(id) {
    if (id !== 'stop' && !MUSIC_IDS.includes(id)) { warn('unknown music id: ' + id); return; }
    const same = wantMusic === id;
    wantMusic = id;
    if (!ready() || (same && startedMusic === id)) return;
    startedMusic = id;
    startMusic(id).catch((e) => warn('music failed: ' + (e && e.message)));
  },
  sfx(id) {
    if (!SFX_IDS.includes(id)) { warn('unknown sfx id: ' + id); return; }
    if (!ready()) return;
    playSfx(id);
  },
  blip(speaker) {
    if (!SPEAKERS.includes(speaker)) { warn('unknown speaker: ' + speaker); return; }
    if (!VOICE[speaker] || !ready()) return;    // narrator & guardian: no blips
    const c = kit.c;
    if (c.currentTime - lastBlip < 0.035 || activeBlips >= MAX_BLIPS) return;
    lastBlip = c.currentTime;
    const out = gain(kit, 1, kit.voice);
    const len = blipVoice(kit, c.currentTime + 0.005, speaker, exprOf[speaker] || 'neutral', out);
    activeBlips++;
    setTimeout(() => { activeBlips--; try { out.disconnect(); } catch { /* ignore */ } }, (len + 0.1) * 1000);
  },
  line(speaker, text, expr) {
    if (!SPEAKERS.includes(speaker)) { warn('unknown speaker: ' + speaker); return; }
    exprOf[speaker] = EXPRS.includes(expr) ? expr : 'neutral';
    if (!ready()) return;
    const c = kit.c, t = c.currentTime + 0.01;
    if (speaker === 'guardian') {
      const out = gain(kit, 1, kit.voice);
      const len = guardianVoice(kit, t, text, out);
      kit.duck.gain.setTargetAtTime(0.45, t, 0.1); kit.duck.gain.setTargetAtTime(1, t + len, 0.4);
      setTimeout(() => { try { out.disconnect(); } catch { /* ignore */ } }, (len + 0.8) * 1000);
    } else if (speaker === 'radio') {
      const out = gain(kit, 0.5, kit.voice);
      SFX.static(kit, t, out);
      setTimeout(() => { try { out.disconnect(); } catch { /* ignore */ } }, 1500);
    }
  },
  setVolumes(v) {
    if (!v || typeof v !== 'object') return;
    for (const key of ['master', 'music', 'sfx', 'voice']) { const x = clamp01(v[key]); if (x != null) vols[key] = x; }
    applyVolumes();
  },
  oxygen(level01) {
    const lvl = level01 == null ? null : clamp01(level01);
    if (lvl == null) {
      oxyLevel = null;
      if (oxy && kit) { const o = oxy; oxy = null; fadeOutAndDrop({ out: o.out, nodes: o.nodes }, kit.c.currentTime); }
      return;
    }
    oxyLevel = lvl;
    if (!ready()) return;
    if (!oxy) {
      const out = gain(kit, 0.0001, kit.sfx);
      out.gain.linearRampToValueAtTime(1, kit.c.currentTime + 1);
      kit.collect = [];
      oxy = oxygenLayer(kit, out, kit.c.currentTime + 0.02);
      oxy.nodes = kit.collect; kit.collect = null;
    }
    oxy.set(lvl, kit.c.currentTime);
  },
};

// ---------------------------------------------------------------- tools/tests only (not used by the game)
export const audioDebug = {
  ids: { music: MUSIC_IDS, sfx: SFX_IDS, speakers: SPEAKERS },
  manifest: () => loadManifest(),
  state: () => ({ unlocked, context: kit ? kit.c.state : 'none', music: curMusic ? curMusic.id : null, real: curMusic ? !!curMusic.src : false }),
  usesFile: (group, id) => !!filesFor(group, id),
  // Render a procedural sound offline. kind: 'music'|'sfx'|'blip'|'guardian'|'oxygen'. Returns { peak, rms }.
  async render(kind, id, seconds = 3) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const c = new OAC(2, Math.ceil(44100 * seconds), 44100);
    const k = makeKit(c);
    k.master.gain.value = 0.9; k.music.gain.value = 0.7; k.sfx.gain.value = 0.9; k.voice.gain.value = 0.8;
    const out = gain(k, 1, kind === 'music' ? k.music : kind === 'sfx' || kind === 'oxygen' ? k.sfx : k.voice);
    if (kind === 'music') { const step = MUSIC[id](k, out, 0); step(seconds); }
    else if (kind === 'sfx') SFX[id](k, 0.01, out);
    else if (kind === 'blip') { for (let t = 0.01; t < seconds - 0.1; t += 0.09) blipVoice(k, t, id, 'neutral', out); }
    else if (kind === 'guardian') guardianVoice(k, 0.01, id, out);
    else if (kind === 'oxygen') { const L = oxygenLayer(k, out, 0); L.set(Number(id), 0); L.step(seconds); }
    const buf = await c.startRendering();
    let peak = 0, sum = 0, n = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; n++; }
    }
    return { peak, rms: Math.sqrt(sum / n) };
  },
  // Fetch + decode every manifest file. Returns [{ path, status, ok, duration }].
  async checkFiles() {
    const m = await loadManifest();
    const c = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
    const res = [];
    for (const g of ['sfx', 'music', 'layers']) for (const [id, files] of Object.entries(m[g])) for (const f of files) {
      const r = { group: g, id, path: f, status: 0, ok: false, duration: 0 };
      try {
        const resp = await fetch(new URL(f, AUDIO_BASE)); r.status = resp.status;
        const ab = await resp.arrayBuffer();
        const b = await c.decodeAudioData(ab); r.ok = b.duration > 0; r.duration = b.duration;
      } catch (e) { r.error = String(e && e.message); }
      res.push(r);
    }
    return res;
  },
};
