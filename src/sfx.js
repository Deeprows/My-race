// Synthesised sound effects: no audio files needed.
let ac, out, echo, noise, eng = [], engGain, filter, windGain, skidGain, rumbleGain, rainGain;
let level = () => 0, lastSiren = 0, lastTick = 0;
export function initSfx(ctx, getLevel) {
  ac = ctx; level = getLevel;
  out = ac.createDynamicsCompressor(); out.connect(ac.destination);
  echo = ac.createDelay(1); echo.delayTime.value = 0.13; // short tail that makes chimes and rewards sound wider
  const back = gain(0.3), damp = ac.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 3200;
  echo.connect(damp); damp.connect(back).connect(echo); damp.connect(out);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  filter = ac.createBiquadFilter(); filter.type = 'lowpass';
  engGain = gain(0); filter.connect(engGain).connect(out);
  eng = [['sawtooth', 1], ['square', 0.5], ['sawtooth', 1.51]].map(([type, ratio]) => { const o = ac.createOscillator(); o.type = type; o.connect(filter); o.start(); return { o, ratio }; });
  windGain = loop('lowpass', 900); skidGain = loop('bandpass', 2300); rumbleGain = loop('lowpass', 140); rainGain = loop('highpass', 4200);
}
export const tapInto = node => out.connect(node); // copy of all effects, for replay clips
function gain(v) { const g = ac.createGain(); g.gain.value = v; return g; }
function loop(type, freq) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = gain(0);
  s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; s.connect(f).connect(g).connect(out); s.start(); return g;
}
export function engine(speed, on, boost, skid = 0, offroad = false, rain = false) {
  if (!ac) return;
  const t = ac.currentTime, v = on ? level() : 0, gear = Math.min(5, Math.floor(speed / 16)), rev = (speed - gear * 16) / 16;
  const f = 48 + gear * 9 + rev * 55 + (boost ? 25 : 0);
  for (const e of eng) e.o.frequency.setTargetAtTime(f * e.ratio, t, 0.05);
  filter.frequency.setTargetAtTime(350 + speed * 14 + (boost ? 900 : 0), t, 0.08);
  engGain.gain.setTargetAtTime(0.05 * v, t, 0.08);
  windGain.gain.setTargetAtTime(Math.min(1, speed / 80) ** 2 * 0.12 * v, t, 0.15);
  skidGain.gain.setTargetAtTime(skid * 0.09 * v, t, 0.06);
  rumbleGain.gain.setTargetAtTime(offroad ? 0.5 * v : 0, t, 0.05);
  rainGain.gain.setTargetAtTime(rain ? 0.05 * v : 0, t, 0.3);
}
export const quiet = () => engine(0, false, false); // pause screen: stop every looping sound

// Where a sound goes: optionally placed left or right, optionally with the echo tail.
function route(node, pan, wet) {
  if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; node.connect(p); node = p; }
  node.connect(out); if (wet) node.connect(echo);
}
function envelope(vol, t, len, attack) {
  const g = gain(0);
  g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol * level(), t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  return g;
}
function tone(freq, len, type, vol, { delay = 0, to = freq, attack = 0.006, pan = 0, wet = false } = {}) {
  if (!ac || !level()) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = envelope(vol, t, len, attack);
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  o.connect(g); route(g, pan, wet); o.start(t); o.stop(t + len);
}
function burst(len, from, to, vol, { delay = 0, attack = 0.006, type = 'lowpass', pan = 0, wet = false } = {}) {
  if (!ac || !level()) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = envelope(vol, t, len, attack);
  s.buffer = noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  s.connect(f).connect(g); route(g, pan, wet); s.start(t); s.stop(t + len);
}
const notes = (list, step, len, type, vol, delay = 0) => list.forEach((f, i) => tone(f, len, type, vol, { delay: delay + i * step, wet: true }));

// ----- menus -----
export const tap = () => { tone(720, 0.07, 'sine', 0.16, { to: 960 }); burst(0.025, 6000, 3000, 0.08, { type: 'highpass' }); };
export const back = () => tone(620, 0.1, 'sine', 0.16, { to: 390 });
export const toggle = () => { tone(520, 0.05, 'triangle', 0.14); tone(830, 0.08, 'triangle', 0.14, { delay: 0.045 }); };
export const swipe = () => { burst(0.18, 500, 4000, 0.12, { type: 'bandpass', attack: 0.08 }); tone(300, 0.14, 'sine', 0.1, { to: 600 }); };
export const tick = () => { if (ac && ac.currentTime - lastTick > 0.07) { lastTick = ac.currentTime; tone(1200, 0.035, 'sine', 0.1); } };
export const error = () => { tone(180, 0.13, 'square', 0.12); tone(140, 0.2, 'square', 0.12, { delay: 0.11 }); };
export const buy = () => { notes([1047, 1319, 1568, 2093], 0.07, 0.3, 'triangle', 0.14); burst(0.4, 5000, 9000, 0.06, { type: 'highpass', delay: 0.1 }); };
export const reward = () => notes([784, 988, 1175, 1568], 0.09, 0.35, 'sine', 0.2);
export const join = () => notes([660, 990], 0.1, 0.25, 'sine', 0.2);
export const leave = () => notes([660, 440], 0.1, 0.25, 'sine', 0.18);
export const pause = () => notes([700, 470], 0.07, 0.18, 'triangle', 0.15);
export const resume = () => notes([470, 700], 0.07, 0.18, 'triangle', 0.15);

// ----- race -----
export const count = () => { tone(440, 0.25, 'square', 0.1); tone(220, 0.25, 'sine', 0.2); };
export const go = () => { tone(880, 0.6, 'square', 0.1, { wet: true }); tone(440, 0.6, 'sawtooth', 0.08); burst(0.7, 400, 5000, 0.18, { attack: 0.15 }); };
export const horn = () => { for (const f of [349, 440, 441.5]) tone(f, 0.55, 'sawtooth', 0.085, { attack: 0.02 }); };
export const nitro = () => { burst(1, 300, 6500, 0.28, { attack: 0.08 }); tone(90, 0.7, 'sawtooth', 0.12, { to: 420, attack: 0.1 }); };
export const coin = () => { tone(1319, 0.07, 'sine', 0.16); tone(1976, 0.22, 'sine', 0.16, { delay: 0.055, wet: true }); };
export const whoosh = (pan = 0, strength = 1) => burst(0.32, 350, 2600, 0.22 * strength, { type: 'bandpass', attack: 0.14, pan });
export const nearMiss = combo => { tone(700 + combo * 150, 0.14, 'triangle', 0.14, { to: 1100 + combo * 180, wet: true }); };
export const overtake = () => notes([587, 880], 0.07, 0.16, 'triangle', 0.14);
export const crash = heavy => {
  burst(heavy ? 0.8 : 0.35, 3500, 120, heavy ? 0.65 : 0.36);
  tone(120, heavy ? 0.45 : 0.25, 'sine', 0.45, { to: 38 });
  for (const f of [317, 523, 871]) tone(f, heavy ? 0.3 : 0.15, 'square', 0.035, { to: f * 0.6 }); // bent metal
  if (heavy) burst(0.5, 7000, 4000, 0.18, { type: 'highpass', delay: 0.05 }); // glass
};
export const shot = () => { burst(0.18, 5000, 400, 0.42); tone(220, 0.15, 'square', 0.2, { to: 55 }); };
export const empty = () => { tone(1800, 0.025, 'square', 0.1); tone(900, 0.04, 'square', 0.08, { delay: 0.05 }); };
export const explode = () => { burst(0.9, 1800, 60, 0.6); tone(90, 0.8, 'sine', 0.5, { to: 28 }); };
export const hit = () => { crash(false); tone(500, 0.4, 'sawtooth', 0.12, { to: 80 }); };
export const load = () => { burst(0.06, 3000, 1500, 0.2); burst(0.08, 2000, 900, 0.25, { delay: 0.12 }); };
export const power = name => {
  if (name === 'shield') { tone(220, 0.6, 'sine', 0.22, { to: 880, wet: true }); tone(331, 0.6, 'triangle', 0.1, { to: 1320 }); }
  else if (name === 'magnet') for (let i = 0; i < 3; i++) tone(330, 0.18, 'triangle', 0.18, { delay: i * 0.1, to: 660, wet: true });
  else nitro();
};
export const deflect = () => { tone(1500, 0.3, 'sine', 0.2, { to: 500, wet: true }); burst(0.15, 4000, 1000, 0.15); };
export const jump = () => { tone(200, 0.4, 'sawtooth', 0.09, { to: 700 }); burst(0.4, 500, 3000, 0.2, { attack: 0.1 }); };
export const land = () => { tone(100, 0.25, 'sine', 0.45, { to: 40 }); burst(0.2, 900, 100, 0.3); notes([784, 1175], 0.08, 0.2, 'triangle', 0.12, 0.1); };
export const camera = () => { burst(0.04, 8000, 6000, 0.25, { type: 'highpass' }); burst(0.06, 5000, 3000, 0.2, { type: 'highpass', delay: 0.08 }); tone(1760, 0.25, 'sine', 0.14, { delay: 0.14, wet: true }); };
export const oil = () => { tone(300, 0.45, 'sine', 0.2, { to: 70 }); burst(0.6, 2500, 700, 0.25, { type: 'bandpass' }); };
export const drift = combo => notes([520 + combo * 80, 780 + combo * 120], 0.06, 0.2, 'sine', 0.18);
export const warn = () => { for (const delay of [0, 0.16]) tone(960, 0.1, 'square', 0.08, { delay }); };
export const alert = () => notes([880, 660, 880], 0.14, 0.14, 'sawtooth', 0.09);
export const eliminated = () => { tone(400, 0.6, 'sawtooth', 0.12, { to: 70 }); burst(0.4, 1200, 100, 0.25); };
export const siren = pan => { // one up-and-down wail; repeated while police are close
  if (!ac || ac.currentTime - lastSiren < 0.9) return;
  lastSiren = ac.currentTime;
  tone(620, 0.48, 'triangle', 0.13, { to: 1150, attack: 0.04, pan }); tone(1150, 0.46, 'triangle', 0.13, { delay: 0.45, to: 620, attack: 0.04, pan });
};

// ----- results -----
export const fanfare = result => { // 'win', 'finish' or 'lose'
  if (result === 'lose') return notes([392, 330, 262, 196], 0.17, 0.45, 'sawtooth', 0.09);
  notes(result === 'win' ? [523, 659, 784, 1047, 784, 1047] : [440, 554, 659], 0.13, 0.45, 'triangle', 0.18);
  if (result === 'win') { burst(1.6, 900, 2400, 0.14, { type: 'bandpass', attack: 0.5, delay: 0.3 }); for (const f of [523, 659, 784]) tone(f, 1.1, 'sawtooth', 0.05, { delay: 0.8, wet: true }); }
};
export const levelUp = () => notes([523, 784, 1047, 1568], 0.1, 0.5, 'square', 0.09);

// One listener gives every menu button, switch and slider its sound.
export function bindUi(doc = document) {
  doc.addEventListener('click', e => {
    const b = e.target.closest?.('button, a');
    if (!b || b.disabled || b.matches('#gas,#brake,#nitro,#horn,#fire,#resume,#pbtn')) return;
    if (b.matches('.back,.navback,[data-close],#lbClose,#lgClose,#adClose,#pfBack,#careerClose')) back();
    else if (b.matches('#prevCar,#nextCar,[data-car],[data-show],[data-paint]')) swipe();
    else if (b.matches('[data-tab],.seg button,[data-camera]')) toggle();
    else tap();
  }, true);
  doc.addEventListener('change', e => { if (e.target.matches('input[type=checkbox],input[type=radio],select')) toggle(); });
  doc.addEventListener('input', e => { if (e.target.matches('input[type=range]')) tick(); });
}

export const rumble = p => tone(75, 0.3 * p, 'sawtooth', 0.12 * Math.min(1.3, p), { to: 28 }); // deep body thud
