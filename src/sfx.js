// Synthesised sound effects: no audio files needed.
let ac, out, noise, eng = [], engGain, filter, windGain, skidGain;
let level = () => 0;
export function initSfx(ctx, getLevel) {
  ac = ctx; level = getLevel;
  out = ac.createDynamicsCompressor(); out.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  filter = ac.createBiquadFilter(); filter.type = 'lowpass';
  engGain = gain(0); filter.connect(engGain).connect(out);
  eng = [['sawtooth', 1], ['square', 0.5], ['sawtooth', 1.51]].map(([type, ratio]) => { const o = ac.createOscillator(); o.type = type; o.connect(filter); o.start(); return { o, ratio }; });
  windGain = loop('lowpass', 900); skidGain = loop('bandpass', 2300);
}
function gain(v) { const g = ac.createGain(); g.gain.value = v; return g; }
function loop(type, freq) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = gain(0);
  s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; s.connect(f).connect(g).connect(out); s.start(); return g;
}
export function engine(speed, on, boost, drift) {
  if (!ac) return;
  const t = ac.currentTime, v = on ? level() : 0, gear = Math.min(5, Math.floor(speed / 16)), rev = (speed - gear * 16) / 16;
  const f = 48 + gear * 9 + rev * 55 + (boost ? 25 : 0);
  for (const e of eng) e.o.frequency.setTargetAtTime(f * e.ratio, t, 0.05);
  filter.frequency.setTargetAtTime(350 + speed * 14 + (boost ? 900 : 0), t, 0.08);
  engGain.gain.setTargetAtTime(0.05 * v, t, 0.08);
  windGain.gain.setTargetAtTime(Math.min(1, speed / 80) ** 2 * 0.12 * v, t, 0.15);
  skidGain.gain.setTargetAtTime(drift ? 0.09 * v : 0, t, 0.06);
}
function tone(freq, len, type, vol, delay = 0, to = freq) {
  if (!ac || !level()) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = gain(0);
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol * level(), t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
function burst(len, from, to, vol) {
  if (!ac || !level()) return;
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = gain(0);
  s.buffer = noise; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol * level(), t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + len);
}
export const coin = () => { tone(988, 0.08, 'square', 0.09); tone(1319, 0.22, 'square', 0.09, 0.06); };
export const crash = heavy => { burst(heavy ? 0.7 : 0.35, 3000, 120, heavy ? 0.6 : 0.35); tone(120, 0.3, 'sine', 0.4, 0, 40); };
export const nitro = () => burst(0.8, 300, 6000, 0.25);
export const shot = () => { burst(0.18, 5000, 400, 0.4); tone(220, 0.15, 'square', 0.2, 0, 60); };
export const horn = () => { tone(415, 0.4, 'sawtooth', 0.1); tone(523, 0.4, 'sawtooth', 0.1); };
export const fanfare = won => (won ? [523, 659, 784, 1047] : [392, 330, 262]).forEach((f, i) => tone(f, 0.4, 'triangle', 0.18, i * 0.15));
