// Instant replay: records where every car was, then plays it back from several camera angles.
import { spinCar } from './assets.js';

const STEP = 0.05, KEEP = 400; // 20 samples a second, last 20 seconds
const ANGLES = ['Auto', 'TV', 'Chase', 'Side', 'Front', 'Wheel', 'Heli'];
const AUTO = ['TV', 'Side', 'Chase', 'Front', 'Wheel', 'Heli'];
const mix = (a, b, k) => a + (b - a) * k;
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function makeReplay({ scene, camera, trackX, trackY, cars, player, stage, open: onOpen, close: onClose }) {
  let frames = [], clock = 0, wait = 0, t = 0, speed = 1, playing = true, angle = 'Auto', saved = null;

  const ui = document.createElement('div'); ui.id = 'replay'; ui.hidden = true;
  ui.innerHTML = `<header><button class="navback" data-exit aria-label="Back">‹ Back</button><h2>Replay</h2><span class="rp-shot"></span></header>
    <footer><div class="rp-bar"><button data-play>Pause</button><input type="range" min="0" max="1000" value="0" aria-label="Replay position"><button data-speed>1×</button></div>
    <div class="rp-angles">${ANGLES.map(a => `<button data-angle="${a}">${a}</button>`).join('')}</div></footer>`;
  document.body.appendChild(ui);
  const slider = ui.querySelector('input'), shot = ui.querySelector('.rp-shot'), playBtn = ui.querySelector('[data-play]');
  const length = () => frames.length ? frames[frames.length - 1].t - frames[0].t : 0;
  const sync = () => {
    playBtn.textContent = playing ? 'Pause' : 'Play';
    for (const b of ui.querySelectorAll('[data-angle]')) b.setAttribute('aria-pressed', b.dataset.angle === angle);
  };

  function record(dt) {
    clock += dt;
    if ((wait -= dt) > 0) return;
    wait = STEP;
    const items = new Map();
    for (const m of cars()) if (m && m.parent === scene && (m.visible || m === player())) {
      const p = m.position, r = m.rotation;
      items.set(m, [p.x, p.y, p.z, r.x, r.y, r.z]);
    }
    frames.push({ t: clock, items });
    if (frames.length > KEEP) frames.shift();
  }
  function clear() { if (saved) close(); frames = []; clock = wait = 0; }

  function open() {
    if (frames.length < 10) return false;
    // Remember how the live scene looked, so closing the replay changes nothing.
    saved = new Map();
    const all = new Set(cars().filter(Boolean));
    for (const f of frames) for (const m of f.items.keys()) all.add(m);
    for (const m of all) {
      saved.set(m, { p: m.position.clone(), r: m.rotation.clone(), visible: m.visible, attached: m.parent === scene });
      if (m.parent !== scene) scene.add(m);
    }
    t = 0; speed = 1; playing = true; angle = 'Auto'; ui.hidden = false;
    ui.querySelector('[data-speed]').textContent = '1×';
    sync(); onOpen();
    return true;
  }
  function close() {
    if (!saved) return;
    for (const [m, s] of saved) {
      m.position.copy(s.p); m.rotation.copy(s.r); m.visible = s.visible;
      if (!s.attached) scene.remove(m);
    }
    saved = null; ui.hidden = true; onClose();
  }

  function render(dt) {
    const total = length();
    if (playing) t = t >= total ? 0 : Math.min(total, t + dt * speed);
    const at = frames[0].t + t;
    let lo = 0, hi = frames.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (frames[mid].t <= at) lo = mid; else hi = mid - 1; }
    const a = frames[lo], b = frames[Math.min(lo + 1, frames.length - 1)];
    const span = b.t - a.t, k = span ? Math.min(1, (at - a.t) / span) : 0;
    for (const m of saved.keys()) {
      const x = a.items.get(m), y = b.items.get(m) || x;
      m.visible = !!x;
      if (!x) continue;
      m.position.set(mix(x[0], y[0], k), mix(x[1], y[1], k), mix(x[2], y[2], k));
      m.rotation.set(turn(x[3], y[3], k), turn(x[4], y[4], k), turn(x[5], y[5], k));
      if (playing && span && m.userData.wheels) spinCar(m, Math.hypot(y[0] - x[0], y[2] - x[2]) / span, dt * speed);
    }
    const p = player().position;
    const view = angle === 'Auto' ? AUTO[Math.floor(t / 2.5) % AUTO.length] : angle;
    const side = p.x - trackX(p.z) > 0 ? -1 : 1; // shoot from the side with more road
    const anchor = Math.floor(p.z / 55) * 55; // trackside camera post
    const [from, to] = {
      TV: [[trackX(anchor) + side * 8.5, trackY(anchor) + 3, anchor], [p.x, p.y + 0.8, p.z]],
      Chase: [[p.x, p.y + 2.7, p.z + 6.6], [p.x, p.y + 1, p.z - 10]],
      Side: [[p.x + side * 6.5, p.y + 1.8, p.z - 0.5], [p.x, p.y + 0.7, p.z]],
      Front: [[p.x + side * 1.6, p.y + 1.6, p.z - 8], [p.x, p.y + 0.8, p.z + 1]],
      Wheel: [[p.x + side * 2, p.y + 0.6, p.z + 2.4], [p.x + side * 0.6, p.y + 0.7, p.z - 8]],
      Heli: [[p.x + side * 5, p.y + 15, p.z + 10], [p.x, p.y, p.z - 6]]
    }[view];
    camera.clearViewOffset(); camera.up.set(0, 1, 0);
    camera.position.set(...from); camera.lookAt(...to);
    camera.fov = view === 'TV' ? 50 : 58; camera.updateProjectionMatrix();
    stage(p);
    slider.value = total ? Math.round(t / total * 1000) : 0;
    const label = angle === 'Auto' ? `${view} camera` : '';
    if (shot.textContent !== label) shot.textContent = label;
  }

  ui.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-exit')) return close();
    if (b.hasAttribute('data-play')) playing = !playing;
    else if (b.hasAttribute('data-speed')) { speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1; b.textContent = speed + '×'; }
    else if (b.dataset.angle) angle = b.dataset.angle;
    sync();
  });
  slider.addEventListener('input', () => { t = slider.value / 1000 * length(); playing = false; sync(); });
  addEventListener('keydown', e => { if (saved && e.code === 'Escape') close(); });

  return { record, clear, open, close, render, get active() { return !!saved; }, get ready() { return frames.length >= 10; } };
}
