import { Peer } from 'peerjs';
import QRCode from 'qrcode';
import { receiverBackground } from './receiverbg.js';
const $ = s => document.querySelector(s);
let peer, connection, last = 0, newest = 0, url = '', qrGeneration = 0;
const status = s => ($('#status').textContent = s);
const toGame = data => $('#game').contentWindow.postMessage({ type: 'highway-rush-gamepad', ...data }, location.origin);
const background = receiverBackground($('#bg'));
// Repeat until the game answers: it may still be loading when the phone connects.
let starter, seen = 0;
const autoStart = () => { clearInterval(starter); toGame({ cmd: 'autostart' }); starter = setInterval(() => toGame({ cmd: 'autostart' }), 500); };
addEventListener('message', e => {
  if (e.origin === location.origin && e.data?.type === 'highway-rush-state' && e.data.racing) clearInterval(starter);
});
const panel = open => {
  background(open);
  $('#pair').hidden = !open; $('#chip').hidden = open;
  $('#chip').textContent = connection ? '● Phone connected' : 'Pair a phone';
  if (!open) $('#game').focus(); else $('#renew').focus();
};
const letGo = () => { last = 0; toGame({ input: {} }); };

async function renderPairingQr(target, generation) {
  const qr = $('#qr');
  // Prefer a PNG, then fall back to an SVG so QR rendering does not depend on canvas support.
  try {
    const src = await QRCode.toDataURL(target, { width: 420, margin: 2, errorCorrectionLevel: 'M' });
    if (generation !== qrGeneration) return;
    qr.src = src;
    qr.hidden = false;
    status(connection ? 'Phone connected ✓' : 'Waiting for your phone…');
    return;
  } catch (pngError) {
    try {
      const svg = await QRCode.toString(target, { type: 'svg', width: 420, margin: 2, errorCorrectionLevel: 'M' });
      if (generation !== qrGeneration) return;
      qr.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      qr.hidden = false;
      status(connection ? 'Phone connected ✓' : 'Waiting for your phone…');
    } catch (svgError) {
      if (generation !== qrGeneration) return;
      qr.hidden = true;
      status('QR could not render on this screen. Use the six-character code below.');
    }
  }
}

function start() {
  const generation = ++qrGeneration;
  const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X');
  // Show the PIN synchronously; QR generation is independent of PeerJS/network readiness.
  $('#pin').innerHTML = [...code].map(c => `<b>${c}</b>`).join('');
  url = new URL('./controller.html?code=' + code, location.href).href;
  $('#qr').hidden = true;
  status('Generating your QR code…');
  renderPairingQr(url, generation);

  let ready = false;
  peer = new Peer('hrtv-' + code.toLowerCase());
  const readyTimer = setTimeout(() => {
    if (!ready) status('Still connecting to pairing service… Check internet, or press New code.');
  }, 12000);
  peer.on('open', () => {
    ready = true;
    clearTimeout(readyTimer);
    if (!connection) status('Waiting for your phone…');
  });
  peer.on('connection', c => {
    c.on('open', () => {
      const old = connection; connection = c; newest = 0; old?.close();
      status('Phone connected ✓'); panel(false); autoStart();
    });
    c.on('data', d => {
      if (c !== connection || !d) return;
      if (d.t === 'ping') c.send({ t: 'pong', at: d.at });
      if (d.t === 'input' && !(d.n <= newest)) { newest = d.n || newest; last = Date.now(); toGame({ input: d.input }); }
      if (d.t === 'cmd' && !(d.k && d.k === c.lastCmd)) { c.lastCmd = d.k; toGame({ cmd: d.cmd }); }
    });
    c.on('close', () => {
      if (c !== connection) return;
      connection = null; clearInterval(starter); letGo(); status('Phone disconnected. Waiting…'); panel(true);
    });
  });
  peer.on('disconnected', () => {
    if (!peer.destroyed) {
      status('Reconnecting to pairing service…');
      setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000);
    }
  });
  peer.on('error', e => {
    clearTimeout(readyTimer);
    if (e.type === 'unavailable-id') {
      peer.destroy();
      status('Pairing code already in use. Generating another…');
      setTimeout(start, 250);
    } else {
      status('Pairing service error: ' + e.type + '. QR and code are visible; check internet or press New code.');
    }
  });
}
setInterval(() => { if (last && Date.now() - last > 700) letGo(); }, 200);
$('#chip').onclick = () => panel(true);
$('#renew').onclick = () => { const old = connection; connection = null; old?.close(); letGo(); peer.destroy(); $('#qr').hidden = true; $('#pin').innerHTML = ''; status('Making a new code…'); start(); };

$('#go').onclick = () => panel(false);
$('#back').onclick = () => { location.href = './connectivity.html'; };
$('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
$('#copy').onclick = async () => {
  try { await navigator.clipboard.writeText(url); status('Phone link copied'); } catch { status('Could not copy the link'); }
};

start();
