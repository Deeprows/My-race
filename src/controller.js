import { Peer } from 'peerjs';
import jsQR from 'jsqr';
import * as sfx from './sfx.js';
// The phone's own feedback sounds; browsers only allow audio after a touch.
let audio;
addEventListener('pointerdown', () => {
  try {
    if (!audio) { audio = new (window.AudioContext || window.webkitAudioContext)(); sfx.initSfx(audio, () => 0.6); }
    audio.resume();
  } catch { /* no audio: the controller still works */ }
}, true);
sfx.bindUi();
const $ = s => document.querySelector(s);
const state = { gas: false, brake: false, nitro: false, horn: false, steer: 0 };
const status = s => ($('#status').textContent = s);
const portrait = matchMedia('(orientation:portrait)');
let peer, conn, timeout;
let seq = 0, tries = 0, path = '';
let facing = 'environment';
const send = (msg = { t: 'input', input: { ...state }, n: ++seq }) => { if (conn?.open) conn.send(msg); };
const buzz = () => navigator.vibrate?.(15);

function drop(message) {
  clearTimeout(timeout);
  if (conn?.open) sfx.leave(); else if (message) sfx.error();
  const old = peer; peer = conn = null; old?.destroy();
  release();
  $('#pad').hidden = true; $('#connect').hidden = false; $('#connectBtn').disabled = false;
  status(message);
}

function connect() {
  const code = $('#code').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return status('Enter the 6-character TV code.');
  $('#connectBtn').disabled = true;
  status('Connecting…');
  clearTimeout(timeout);
  let attempts = 0;
  const deadline = Date.now() + 18000;

  const attempt = () => {
    if (Date.now() >= deadline) {
      drop('TV not found. Make sure the receiver says “Ready. Waiting for your phone…” and try again.');
      return;
    }
    attempts++;
    const p = (peer = new Peer());
    let settled = false;
    const retry = () => {
      if (settled || p !== peer) return;
      settled = true;
      p.destroy();
      peer = null; conn = null;
      status('Receiver is still registering… retrying (' + attempts + ')');
      timeout = setTimeout(attempt, 800);
    };
    timeout = setTimeout(() => {
      if (p !== peer || settled) return;
      settled = true;
      p.destroy(); peer = null; conn = null;
      if (Date.now() < deadline) timeout = setTimeout(attempt, 500);
      else drop('TV not found. Make sure the receiver is ready and try again.');
    }, 4500);

    p.on('open', () => {
      if (p !== peer || settled) return;
      const c = (conn = p.connect('hrtv-' + code.toLowerCase(), { reliable: false, serialization: 'json' }));
      c.on('open', () => {
        if (p !== peer) return;
        settled = true; clearTimeout(timeout); sfx.join();
        $('#connect').hidden = true; $('#pad').hidden = false;
        tries = 0; path = ''; send();
        navigator.wakeLock?.request('screen').catch(() => {});
      });
      c.on('data', d => { if (d?.t === 'hud') showHud(d); if (d?.t === 'pong') $('#link').textContent = `● ${path || 'Connected'} · ${Math.round(performance.now() - d.at)} ms`; });
      c.on('close', () => {
        if (p !== peer) return;
        drop('Connection lost. Reconnecting…');
        if (tries++ < 3) setTimeout(() => { if (!peer) connect(); }, 1000);
      });
      c.on('error', e => {
        if (p !== peer) return;
        if (e.type === 'peer-unavailable') retry();
        else drop('Could not connect: ' + e.type);
      });
    });
    p.on('error', e => {
      if (p !== peer) return;
      if (e.type === 'peer-unavailable') retry();
      else drop('Could not connect: ' + e.type);
    });
  };
  attempt();
}

// Live weapon, ammo, nitro and speed from the TV.
const AMMO_COST = { gun: 1, scatter: 1, mine: 1, rocket: 2, emp: 2 };
let lastAmmo = 0;
function showHud({ weapons = [], weapon, ammo = 0, nitro = 0, speed = 0 }) {
  document.querySelectorAll('.wp').forEach(b => {
    const key = b.dataset.cmd.slice(7);
    b.hidden = !weapons.includes(key);
    b.setAttribute('aria-pressed', key === weapon);
    if (key === weapon) { $('#fireIcon').textContent = b.querySelector('i').textContent; $('#fireName').textContent = b.querySelector('span').textContent; }
  });
  $('#noWeapon').hidden = weapons.length > 0;
  if (!weapon) { $('#fireIcon').textContent = '🔒'; $('#fireName').textContent = 'No weapon'; }
  $('#fire').classList.toggle('dry', !weapon || ammo < AMMO_COST[weapon]);
  document.querySelectorAll('#ammo i').forEach((pip, i) => pip.classList.toggle('full', i < ammo));
  $('#nitro').style.setProperty('--fill', Math.round(nitro * 100) + '%');
  $('#speed').textContent = speed;
  if (ammo > lastAmmo) navigator.vibrate?.([20, 40, 20]); // crate picked up
  lastAmmo = ammo;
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

document.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); buzz(); const msg = { t: 'cmd', cmd: b.dataset.cmd, k: Date.now() }; for (const wait of [0, 90, 180]) setTimeout(() => send(msg), wait); }));
setInterval(() => send(), 150); // heartbeat: the TV releases the car if this stops

$('#connectBtn').onclick = async () => {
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
  box.innerHTML = '<div class="scan-head"><button type="button" class="x" aria-label="Back">‹</button><strong>Scan TV QR code</strong><button type="button" class="flip" aria-label="Switch camera"><svg viewBox="0 0 24 24"><path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/></svg></button></div><div class="view"><video playsinline muted></video><i class="frame"></i></div><div class="info"><h2>Line up the code</h2><p>Point your camera at the QR code on your TV or laptop. It connects automatically.</p><small>Internet is required for secure pairing.</small></div>';
  document.documentElement.append(box);
  const video = box.querySelector('video'), canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
  let stream, timer, done = false;
  const stop = (stopScan = () => { done = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); box.remove(); });
  box.querySelector('.x').onclick = stop;
  box.querySelector('.flip').onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; scan(); };
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      stop();
      return status('Camera access is unavailable here. Open the controller page in Chrome or allow camera access in the app settings.');
    }
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing } } });
    if (done) return stream.getTracks().forEach(t => t.stop());
    video.srcObject = stream; await video.play();
  } catch (error) {
    stop();
    const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
    return status(denied ? 'Camera permission was denied. Allow Camera for Highway Rush, then tap Scan again.' : 'Camera unavailable. Use the 6-character PIN instead.');
  }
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
document.addEventListener('contextmenu', e => e.preventDefault());
$('#code').value = new URLSearchParams(location.search).get('code') || '';
if ($('#code').value) connect(); // arrived by QR code
else if (new URLSearchParams(location.search).has('scan')) scan();
