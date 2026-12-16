// Every game sound is made by the browser from notes and noise. There are no music files to download.

let ac = null; let on = false; let out = null; let hiss = null;

export function soundOn(yes) {
  on = yes;
  if (yes) { const A = window.AudioContext || window.webkitAudioContext; if (!ac && A) setup(new A()); ac?.resume(); }
  else { music(false); if (ac) { ac.close(); ac = null; } }
}
// Sound goes through a compressor so loud moments never crackle.
export function setup(context) {
  ac = context; on = true; out = ac.createDynamicsCompressor(); out.threshold.value = -14; out.connect(ac.destination);
  hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
const ready = () => ac && on;

// t is an exact time on the audio clock.
function note(freq, t, len, type = 'triangle', vol = 0.12, to = out, slideTo = 0) {
  const o = ac.createOscillator(); const g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(to); o.start(t); o.stop(t + len + 0.02);
}
function noise(t, len, vol, filter, freq, to = out) {
  const s = ac.createBufferSource(); const f = ac.createBiquadFilter(); const g = ac.createGain(); s.buffer = hiss; f.type = filter; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random() * 0.5, len + 0.02);
}
const kick = (t, vol = 0.5, to = out) => note(150, t, 0.2, 'sine', vol, to, 45);
const tune = (list, type, vol, len) => { if (ready()) list.forEach(([f, at]) => note(f, ac.currentTime + at, len, type, vol)); };

// A soft drum roll, like brushes on a snare: it starts quiet and swells gently until the reveal.
function drumroll(sec) {
  if (!ready()) return;
  const t0 = ac.currentTime + 0.02; const gap = 0.085;
  for (let i = 0, t = 0; t < sec - 0.12; i++, t = i * gap) {
    const swell = 0.3 + 0.7 * (t / sec); const at = t0 + t + Math.random() * 0.006; const v = swell * (i % 2 ? 0.8 : 1);
    noise(at, 0.09, 0.2 * v, 'bandpass', 1500); noise(at + gap / 2, 0.05, 0.07 * v, 'bandpass', 1900); note(165, at, 0.09, 'sine', 0.1 * v);
  }
}
// The "ta-da" that ends the roll.
function crash() { if (!ready()) return; const t = ac.currentTime; kick(t, 0.22); noise(t, 1.1, 0.05, 'highpass', 6000); }

export const sfx = {
  beep: () => tune([[523, 0]], 'triangle', 0.14, 0.22),
  go: () => tune([[1047, 0]], 'triangle', 0.14, 0.4),
  tick: () => tune([[880, 0]], 'sine', 0.09, 0.08),
  pop: () => tune([[520, 0], [780, 0.07]], 'sine', 0.06, 0.12),
  drum: drumroll, crash,
  chime: () => tune([[523, 0], [659, 0.08], [784, 0.16], [1047, 0.24]], 'triangle', 0.12, 0.45),
  whoosh: () => { if (ready()) noise(ac.currentTime, 0.28, 0.035, 'bandpass', 900); },
  sad: () => tune([[330, 0], [262, 0.2]], 'triangle', 0.11, 0.4),
  fanfare: () => { crash(); tune([[523, 0], [659, 0.14], [784, 0.28], [1047, 0.42], [784, 0.62], [1047, 0.76], [1319, 0.76]], 'triangle', 0.14, 0.6); }
};

// ---------- the music ----------
// Four bars at 124 beats a minute: drums, a bouncing bass, chords off the beat, and a tune on top.
const BEAT = 60 / 124; const STEP = BEAT / 4;
const CHORDS = [[131, [262, 330, 392]], [110, [262, 330, 440]], [87.3, [262, 349, 440]], [98, [247, 294, 392]]];
const TUNE = [[784, 0, 659, 784, 0, 0, 880, 0, 784, 0, 659, 0, 523, 0, 587, 0], [659, 0, 0, 659, 0, 784, 0, 0, 880, 0, 784, 0, 659, 0, 0, 0], [698, 0, 698, 880, 0, 0, 1047, 0, 880, 0, 698, 0, 880, 0, 784, 0], [784, 0, 0, 587, 0, 784, 0, 988, 0, 0, 880, 0, 784, 0, 0, 0]];
export function bar(n, t, to) {
  const [bass, chord] = CHORDS[n % 4]; const lead = n % 8 > 3 || n < 4;            // the tune rests now and then
  for (let i = 0; i < 16; i++) {
    const at = t + i * STEP;
    if (i % 4 === 0) kick(at, 0.34, to);
    if (i % 8 === 4) noise(at, 0.13, 0.13, 'bandpass', 1700, to);
    if (i % 2 === 0) noise(at, i % 4 === 2 ? 0.09 : 0.035, i % 4 === 2 ? 0.05 : 0.028, 'highpass', 7500, to);
    if (i % 2 === 0) note(i % 4 === 2 ? bass * 2 : bass, at, 0.17, 'triangle', 0.2, to);
    if ([2, 6, 10, 11, 14].includes(i)) chord.forEach((f) => note(f, at, 0.13, 'triangle', 0.035, to));
    if (lead && TUNE[n % 4][i]) { note(TUNE[n % 4][i], at, 0.2, 'square', 0.022, to); note(TUNE[n % 4][i], at, 0.3, 'triangle', 0.06, to); }
  }
  return 16 * STEP;
}
let loop = null; let bus = null;
export function music(play) {
  if (!play || !on || !ac) {
    clearInterval(loop); loop = null;
    if (bus && ac) { const b = bus; b.gain.cancelScheduledValues(ac.currentTime); b.gain.setTargetAtTime(0, ac.currentTime, 0.12); setTimeout(() => b.disconnect(), 900); } bus = null;   // fade out, don't cut
    return;
  }
  if (loop) return;
  bus = ac.createGain(); bus.gain.value = 0.75; bus.connect(out); let n = 0; let next = ac.currentTime + 0.08;
  const fill = () => { if (!ac) return; if (next < ac.currentTime) next = ac.currentTime + 0.05; while (next < ac.currentTime + 1.2) next += bar(n++, next, bus); };
  fill(); loop = setInterval(fill, 250);
}
