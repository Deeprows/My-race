// Instant replay: records where every car was, then plays it back from several camera angles.
import { spinCar } from './assets.js';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const STEP = 0.05, KEEP = 400; // 20 samples a second, last 20 seconds
const ANGLES = ['Auto', 'TV', 'Chase', 'Side', 'Front', 'Wheel', 'Heli'];
const AUTO = ['TV', 'Side', 'Chase', 'Front', 'Wheel', 'Heli'];
const mix = (a, b, k) => a + (b - a) * k;
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// The "Highway Rush" badge stamped on saved clips: slanted plate, speed stripes and a chequered flag.
export function drawMark(g, w, h) {
  const u = Math.min(w, h * 1.8) / 1000; // design units, so it looks the same on every screen
  g.save();
  g.translate(w - 318 * u, h - 112 * u); g.scale(u, u);
  const slant = (x, y, width, height, lean) => {
    g.beginPath(); g.moveTo(x + lean, y); g.lineTo(x + width + lean, y); g.lineTo(x + width, y + height); g.lineTo(x, y + height); g.closePath(); g.fill();
  };
  g.fillStyle = 'rgba(7,10,18,.78)'; slant(0, 0, 280, 86, 22);
  g.fillStyle = '#ff5a1f'; slant(-16, 0, 8, 86, 22); slant(-34, 0, 8, 86, 22);
  for (let col = 0; col < 3; col++) for (let row = 0; row < 6; row++) { // chequered flag
    g.fillStyle = (row + col) % 2 ? '#10131c' : '#fff';
    slant(240 + col * 12 + (5 - row) * 2.6, 16 + row * 9, 12, 9, 2.6);
  }
  g.textBaseline = 'alphabetic'; g.shadowColor = '#000a'; g.shadowBlur = 6 * u; g.shadowOffsetY = 2 * u;
  const font = size => `italic 700 ${size}px "Chakra Petch", "Arial Black", sans-serif`;
  g.fillStyle = '#fff'; g.font = font(24); g.fillText('H I G H W A Y', 34, 30, 196);
  const gold = g.createLinearGradient(0, 34, 0, 78);
  gold.addColorStop(0, '#fff3a6'); gold.addColorStop(0.5, '#ffc928'); gold.addColorStop(1, '#ff6b19');
  g.fillStyle = gold; g.font = font(54); g.fillText('RUSH', 30, 76, 196);
  g.restore();
}

export function makeReplay({ scene, camera, trackX, trackY, cars, player, stage, canvas, sfx, audioTrack, open: onOpen, close: onClose }) {
  let sounds = [], frames = [], clock = 0, wait = 0, t = 0, speed = 1, playing = true, angle = 'Auto', saved = null;
  let recorder = null, recordingStream = null, composite = null, compositeCtx = null, recordingLimitTimer = null, chunks = [];

  const ui = document.createElement('div'); ui.id = 'replay'; ui.hidden = true;
  ui.innerHTML = '<header><button class="navback" data-exit aria-label="Back">‹ Back</button><h2>Replay</h2><span class="rp-shot"></span></header>' +
    '<footer><p class="rp-note" role="status" hidden></p><div class="rp-bar"><button data-play>Pause</button><input type="range" min="0" max="1000" value="0" aria-label="Replay position"><button data-speed>1×</button><button data-record>● Record clip</button></div>' +
    '<div class="rp-angles">' + ANGLES.map(a => '<button data-angle="' + a + '">' + a + '</button>').join('') + '</div></footer>';
  document.body.appendChild(ui);
  const slider = ui.querySelector('input'), shot = ui.querySelector('.rp-shot'), playBtn = ui.querySelector('[data-play]'), recordBtn = ui.querySelector('[data-record]'), note = ui.querySelector('.rp-note');
  const tell = text => { note.textContent = text; note.hidden = !text; };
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
  function sound(heavy) { sounds.push({ t: clock, heavy }); if (sounds.length > 60) sounds.shift(); }
  function clear() { if (saved) close(); stopRecording(false); frames = []; sounds = []; clock = wait = 0; }

  function open() {
    if (frames.length < 10) return false;
    saved = new Map();
    const all = new Set(cars().filter(Boolean));
    for (const f of frames) for (const m of f.items.keys()) all.add(m);
    for (const m of all) {
      saved.set(m, { p: m.position.clone(), r: m.rotation.clone(), visible: m.visible, attached: m.parent === scene });
      if (m.parent !== scene) scene.add(m);
    }
    t = 0; speed = 1; playing = true; angle = 'Auto'; ui.hidden = false;
    ui.querySelector('[data-speed]').textContent = '1×';
    recordBtn.disabled = !canvas?.captureStream || !window.MediaRecorder;
    recordBtn.textContent = '● Record clip';
    tell(''); sync(); onOpen(); return true;
  }
  function close() {
    if (!saved) return;
    stopRecording(false);
    for (const [m, s] of saved) {
      m.position.copy(s.p); m.rotation.copy(s.r); m.visible = s.visible;
      if (!s.attached) scene.remove(m);
    }
    saved = null; ui.hidden = true; sfx.quiet(); onClose();
  }

  function render(dt) {
    const total = length(), before = t;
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
    // Sound of the replay: the engine follows your car's speed and your crashes happen again.
    const mine = a.items.get(player()), then = b.items.get(player()) || mine;
    sfx.engine(playing && mine && span ? Math.min(100, Math.hypot(then[0] - mine[0], then[2] - mine[2]) / span) : 0);
    if (playing && t > before) for (const s of sounds) {
      const when = s.t - frames[0].t;
      if (when > before && when <= t) sfx.crash(s.heavy);
    }
    const p = player().position;
    const view = angle === 'Auto' ? AUTO[Math.floor(t / 2.5) % AUTO.length] : angle;
    const side = p.x - trackX(p.z) > 0 ? -1 : 1;
    const anchor = Math.floor(p.z / 55) * 55;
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
    const label = angle === 'Auto' ? view + ' camera' : '';
    if (shot.textContent !== label) shot.textContent = label;
  }

  // Called right after each 3D render: later than that the WebGL picture is already cleared.
  function capture() {
    if (!recorder || !composite) return;
    const w = canvas.width || 1280, h = canvas.height || 720;
    if (composite.width !== w || composite.height !== h) { composite.width = w; composite.height = h; }
    compositeCtx.drawImage(canvas, 0, 0, w, h);
    drawMark(compositeCtx, w, h);
  }
  function stopRecording(download = true) {
    if (!recorder) return;
    const active = recorder; recorder = null;
    clearTimeout(recordingLimitTimer); recordingLimitTimer = null;
    active.onstop = async () => {
      if (download && chunks.length) await saveClip(new Blob(chunks, { type: active.mimeType || 'video/webm' }));
      else if (download) tell('Nothing was recorded. Let the replay play, then try again.');
      chunks = [];
    };
    try { if (active.state !== 'inactive') active.stop(); } catch {}
    if (recordingStream) recordingStream.getTracks().forEach(track => track.stop());
    recordingStream = null; recordBtn.textContent = '● Record clip';
  }
  async function saveClip(blob) {
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const filename = 'highway-rush-replay-' + new Date().toISOString().replace(/[:.]/g, '-') + '.' + ext;
    tell('Saving clip…');
    if (Capacitor.isNativePlatform()) return saveNative(blob, filename);
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Highway Rush replay' }); return tell('Clip shared.'); }
      catch (e) { if (e?.name === 'AbortError') return tell(''); }
    }
    downloadFile(blob, filename); tell('Clip downloaded: ' + filename);
  }
  // The Android app cannot use browser downloads, so the file is written by the phone itself.
  async function saveNative(blob, filename) {
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.slice(reader.result.lastIndexOf(',') + 1));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      let kept = false;
      try { await Filesystem.writeFile({ path: 'HighwayRush/' + filename, data, directory: Directory.Documents, recursive: true }); kept = true; }
      catch (e) { console.warn('Could not write to Documents', e); }
      const { uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache });
      tell(kept ? 'Saved to Documents/HighwayRush' : 'Choose where to save your clip');
      try { await Share.share({ title: 'Highway Rush replay', files: [uri] }); }
      catch (e) { if (!kept) tell('Clip not saved. Record again and pick an app to keep it.'); }
    } catch (e) {
      console.warn('Saving the clip failed', e); tell('Could not save the clip: ' + (e?.message || e));
    }
  }
  function downloadFile(blob, filename) {
    const href = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = href; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
  function startRecording() {
    if (!canvas?.captureStream || !window.MediaRecorder) { recordBtn.disabled = true; return; }
    const w = canvas.width || 1280, h = canvas.height || 720;
    composite = document.createElement('canvas'); composite.width = w; composite.height = h;
    compositeCtx = composite.getContext('2d');
    if (!compositeCtx) return;
    recordingStream = composite.captureStream(30);
    const track = audioTrack?.(); // the music and effects you hear
    if (track) recordingStream.addTrack(track);
    const mime = ['video/mp4','video/webm;codecs=vp8','video/webm;codecs=vp9','video/webm'].find(type => MediaRecorder.isTypeSupported(type));
    try { recorder = new MediaRecorder(recordingStream, mime ? { mimeType: mime } : undefined); }
    catch { recordBtn.textContent = 'Recording unavailable'; return; }
    chunks = [];
    recorder.ondataavailable = e => { if (e.data?.size) chunks.push(e.data); };
    recorder.start(500);
    tell('Recording… (30 seconds at most)'); playing = true; sync();
    recordBtn.textContent = '■ Stop & save';
    recordingLimitTimer = setTimeout(() => { if (recorder) stopRecording(true); }, 30000);
  }

  ui.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-exit')) return close();
    if (b.hasAttribute('data-record')) return recorder ? stopRecording(true) : startRecording();
    if (b.hasAttribute('data-play')) playing = !playing;
    else if (b.hasAttribute('data-speed')) { speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1; b.textContent = speed + '×'; }
    else if (b.dataset.angle) angle = b.dataset.angle;
    sync();
  });
  slider.addEventListener('input', () => { t = slider.value / 1000 * length(); playing = false; sync(); });
  addEventListener('keydown', e => { if (saved && e.code === 'Escape') close(); });

  return { record, sound, clear, open, close, render, capture, get active() { return !!saved; }, get ready() { return frames.length >= 10; } };
}
