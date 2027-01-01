import { Peer } from 'peerjs';
import jsQR from 'jsqr';
import { pageMusic } from './music.js';
const $ = s => document.querySelector(s);
const state = { gas: false, brake: false, nitro: false, horn: false, steer: 0 };
const status = s => ($('#status').textContent = s);
const portrait = matchMedia('(orientation:portrait)');
let peer, conn, timeout;
let seq = 0, tries = 0, path = '';
const send = (msg = { t: 'input', input: { ...state }, n: ++seq }) => { if (conn?.open) conn.send(msg); };
// The phone plays music until it is connected; from then on only the TV does.
const music = pageMusic('controller', () => !conn?.open);
const buzz = () => navigator.vibrate?.(15);
// Button presses go twice with one id, so a dropped packet does not lose them.
const command = cmd => { const m = { t: 'cmd', cmd, id: Math.random().toString(36).slice(2) }; send(m); setTimeout(() => send(m), 60); };
let driving = null;
function setMode(drive) {
  if (drive === driving) return;
  driving = drive; release();
  $('#play').hidden = !drive; $('#menu').hidden = drive;
  $('#mode').textContent = drive ? '☰ Menu' : '🎮 Drive';
}

function drop(message) {
  clearTimeout(timeout);
  const old = peer; peer = conn = null; old?.destroy();
  release();
  $('#pad').hidden = true; $('#connect').hidden = false; $('#join').disabled = false;
  status(message);
  music.sync();
}

function connect() {
  const code = $('#code').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return status('Enter the 6-character TV code.');
  $('#join').disabled = true; status('Connecting…');
  const p = (peer = new Peer());
  timeout = setTimeout(() => drop('TV not found. Check the code and try again.'), 12000);
  p.on('open', () => {
    conn = p.connect('hrtv-' + code.toLowerCase(), { reliable: false, serialization: 'json' }); // unordered: a late packet never blocks newer steering
    conn.on('open', () => { clearTimeout(timeout); $('#connect').hidden = true; $('#pad').hidden = false; tries = 0; path = ''; driving = null; setMode(false); music.sync(); send(); navigator.wakeLock?.request('screen').catch(() => {}); });
    conn.on('data', d => { if (d?.t === 'state') { const auto = d.drive !== conn.tvDrive; conn.tvDrive = d.drive; if (auto) setMode(!!d.drive); $('#typed').hidden = d.text == null; if (d.text != null && document.activeElement !== $('#typed')) $('#typed').value = d.text; } if (d?.t === 'pong') $('#link').textContent = `● ${path || 'Connected'} · ${Math.round(performance.now() - d.at)} ms`; });
    conn.on('close', () => {
      if (p !== peer) return;
      drop('Connection lost. Reconnecting…');
      if (tries++ < 3) setTimeout(() => { if (!peer) connect(); }, 1000);
    });
  });
  p.on('error', e => { if (p === peer) drop('Could not connect: ' + e.type); });
}

// Every held control registers a way to let go, so nothing can stick.
const releases = [];
const release = () => releases.forEach(f => f());
function hold(el, down, up, move) {
  let id = null;
  const end = () => { if (id === null) return; id = null; el.classList.remove('on'); up(); send(); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); el.classList.add('on'); buzz(); down(e); send(); });
  if (move) el.addEventListener('pointermove', e => { if (e.pointerId === id) { move(e); send(); } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, end);
  releases.push(end);
}
for (const key of ['gas', 'brake', 'nitro', 'horn']) hold($('#' + key), () => (state[key] = true), () => (state[key] = false));

// Analog steering: the further from the centre, the sharper the turn.
const wheel = $('#wheel'), knob = $('#knob');
const steer = e => {
  const r = wheel.getBoundingClientRect(), turned = portrait.matches;
  const at = turned ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width;
  state.steer = Math.round(Math.max(-1, Math.min(1, (at - 0.5) * 2.6)) * 100) / 100;
  knob.style.left = 50 + state.steer * 34 + '%';
};
hold(wheel, steer, () => { state.steer = 0; knob.style.left = '50%'; }, steer);

document.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); buzz(); command(b.dataset.cmd); }));
document.querySelectorAll('[data-nav]').forEach(b => {
  let wait, again;
  hold(b, () => { command(b.dataset.nav); if (b.dataset.nav !== 'ok') wait = setTimeout(() => (again = setInterval(() => command(b.dataset.nav), 160)), 400); },
    () => { clearTimeout(wait); clearInterval(again); });
});
$('#mode').onclick = () => setMode(!driving);
$('#typed').oninput = e => command('text:' + e.target.value);
setInterval(() => send(), 150); // heartbeat: the TV releases the car if this stops

$('#join').onclick = async () => {
  try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } catch {}
  connect();
};
$('#disconnect').onclick = () => { tries = 3; drop('Disconnected.'); };
setInterval(async () => {
  if (!conn?.open) return;
  send({ t: 'ping', at: performance.now() });
  try {
    const stats = await conn.peerConnection.getStats();
    stats.forEach(s => {
      if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded')
        path = [s.localCandidateId, s.remoteCandidateId].some(id => stats.get(id)?.candidateType === 'relay') ? 'Relayed, join the same Wi-Fi' : 'Direct link';
    });
  } catch { /* stats are optional */ }
}, 2000);

// QR scanner. It sits outside <body> so the forced-landscape rotation never turns the camera picture.
let stopScan = () => {};
async function scan() {
  stopScan();
  const box = document.createElement('div'); box.id = 'scanner';
  box.innerHTML = '<p>Point the camera at the code on your TV</p><video playsinline muted></video><button>Cancel</button>';
  document.documentElement.append(box);
  const video = box.querySelector('video'), canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
  let stream, timer, done = false;
  const stop = (stopScan = () => { done = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); box.remove(); });
  box.querySelector('button').onclick = stop;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    if (done) return stream.getTracks().forEach(t => t.stop());
    video.srcObject = stream; await video.play();
  } catch { stop(); return status('Camera unavailable. Allow camera access or type the code.'); }
  timer = setInterval(() => {
    if (!video.videoWidth) return;
    const k = Math.min(1, 640 / video.videoWidth);
    canvas.width = video.videoWidth * k; canvas.height = video.videoHeight * k;
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    const hit = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    const code = hit?.data.match(/[?&]code=([A-Z0-9]{6})(?![A-Z0-9])/i)?.[1];
    if (!code) return;
    stop(); buzz(); $('#code').value = code.toUpperCase(); tries = 0; if (peer) drop(''); connect();
  }, 200);
}
$('#scan').onclick = scan;
document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); send(); } });
// The page ignores touches for steering, so the text box has to take focus itself.
$('#typed').addEventListener('pointerup', e => e.target.focus());
document.addEventListener('contextmenu', e => e.preventDefault());
$('#code').value = new URLSearchParams(location.search).get('code') || '';
if ($('#code').value) connect(); // arrived by QR code
else if (new URLSearchParams(location.search).has('scan')) scan();
