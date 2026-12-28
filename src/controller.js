import { Peer } from 'peerjs';
const $ = s => document.querySelector(s);
const state = { gas: false, brake: false, nitro: false, horn: false, steer: 0 };
const status = s => ($('#status').textContent = s);
const portrait = matchMedia('(orientation:portrait)');
let peer, conn, timeout;
const send = (msg = { t: 'input', input: { ...state } }) => { if (conn?.open) conn.send(msg); };
const buzz = () => navigator.vibrate?.(15);

function drop(message) {
  clearTimeout(timeout);
  const old = peer; peer = conn = null; old?.destroy();
  release();
  $('#pad').hidden = true; $('#connect').hidden = false; $('#join').disabled = false;
  status(message);
}

function connect() {
  const code = $('#code').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return status('Enter the 6-character TV code.');
  $('#join').disabled = true; status('Connecting…');
  const p = (peer = new Peer());
  timeout = setTimeout(() => drop('TV not found. Check the code and try again.'), 12000);
  p.on('open', () => {
    conn = p.connect('hrtv-' + code.toLowerCase(), { reliable: true });
    conn.on('open', () => { clearTimeout(timeout); $('#connect').hidden = true; $('#pad').hidden = false; send(); });
    conn.on('close', () => { if (p === peer) drop('Connection closed. Connect again.'); });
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

document.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); buzz(); send({ t: 'cmd', cmd: b.dataset.cmd }); }));
setInterval(() => send(), 150); // heartbeat: the TV releases the car if this stops

$('#join').onclick = async () => {
  try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } catch {}
  connect();
};
$('#disconnect').onclick = () => drop('Disconnected.');
document.addEventListener('visibilitychange', () => { if (document.hidden) { release(); send(); } });
document.addEventListener('contextmenu', e => e.preventDefault());
$('#code').value = new URLSearchParams(location.search).get('code') || '';
if ($('#code').value) connect(); // arrived by QR code
