import { Peer } from 'peerjs';
import QRCode from 'qrcode';
import { receiverBackground } from './receiverbg.js';
import { pageMusic } from './music.js';
const $ = s => document.querySelector(s);
const background = receiverBackground($('#bg'));
let peer, connection, last = 0, newest = 0, url = '', openTimer, retryTimer, attempts = 0;
const status = s => { $('#status').textContent = s; };
const toGame = data => $('#game').contentWindow.postMessage({ type: 'highway-rush-gamepad', ...data }, location.origin);
addEventListener('message', e => {
  if (e.origin !== location.origin || e.data?.type !== 'highway-rush-state' || !connection?.open) return;
  connection.send({ t: 'state', drive: e.data.drive, text: e.data.text });
});
const seen = new Set();
const music = pageMusic('receiver', () => !$('#pair').hidden);
const panel = open => {
  $('#pair').hidden = !open; music.sync(); $('#chip').hidden = open;
  background(open);
  $('#chip').textContent = connection ? '● Phone connected' : 'Pair a phone';
  (open ? $('#hide') : $('#game')).focus();
};
const letGo = () => { last = 0; toGame({ input: {} }); };

function clearStartup() {
  clearTimeout(openTimer);
  clearTimeout(retryTimer);
}
function retry(message) {
  clearStartup();
  status(message);
  $('#pin').innerHTML = '';
  $('#qr').hidden = true;
  if (peer && !peer.destroyed) peer.destroy();
  peer = null;
  retryTimer = setTimeout(() => start(), 2500);
}
function start() {
  clearStartup();
  const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X');
  status('Contacting pairing server…');
  try {
    peer = new Peer('hrtv-' + code.toLowerCase(), {
      host: '0.peerjs.com', port: 443, path: '/', secure: true,
      debug: 1
    });
  } catch (e) {
    retry('Could not start receiver. Retrying…');
    return;
  }
  const activePeer = peer;
  openTimer = setTimeout(() => {
    if (peer === activePeer && !activePeer.open) {
      attempts++;
      retry('Pairing server did not respond. Retrying (' + attempts + ')…');
    }
  }, 12000);
  activePeer.on('open', async () => {
    if (peer !== activePeer) return;
    clearTimeout(openTimer);
    attempts = 0;
    $('#pin').innerHTML = [...code].map(c => `<b>${c}</b>`).join('');
    url = new URL('./controller.html?code=' + code, location.href).href;
    status('Creating your QR code…');
    try {
      const src = await QRCode.toDataURL(url, { width: 420, margin: 1, errorCorrectionLevel: 'M' });
      if (peer !== activePeer) return;
      $('#qr').src = src;
      $('#qr').hidden = false;
      status(connection ? 'Phone connected ✓' : 'Waiting for your phone…');
    } catch {
      status('Code ready: enter it manually on your phone. QR could not load.');
    }
  });
  activePeer.on('connection', c => {
    c.on('open', () => {
      if (peer !== activePeer) return c.close();
      const old = connection; connection = c; newest = 0; old?.close();
      status('Phone connected ✓'); panel(false);
    });
    c.on('data', d => {
      if (c !== connection || !d) return;
      if (d.t === 'ping') c.send({ t: 'pong', at: d.at });
      if (d.t === 'input' && !(d.n <= newest)) { newest = d.n || newest; last = Date.now(); toGame({ input: d.input }); }
      if (d.t === 'cmd' && typeof d.cmd === 'string' && !seen.has(d.id)) { if (d.id) { seen.add(d.id); if (seen.size > 200) seen.delete(seen.values().next().value); } toGame({ cmd: d.cmd }); }
    });
    c.on('close', () => {
      if (c !== connection) return;
      connection = null; letGo(); status('Phone disconnected. Waiting…'); panel(true);
    });
    c.on('error', e => { if (c === connection) status('Phone link error: ' + (e.type || 'connection')); });
  });
  activePeer.on('disconnected', () => {
    if (peer !== activePeer || activePeer.destroyed) return;
    status('Pairing server disconnected. Reconnecting…');
    setTimeout(() => { if (peer === activePeer && !activePeer.destroyed) activePeer.reconnect(); }, 1500);
  });
  activePeer.on('error', e => {
    if (peer !== activePeer) return;
    if (e.type === 'unavailable-id') {
      status('Refreshing pairing code…');
      activePeer.destroy();
      peer = null;
      retryTimer = setTimeout(start, 500);
    } else {
      attempts++;
      retry('Receiver error: ' + e.type + '. Retrying…');
    }
  });
}
setInterval(() => { if (last && Date.now() - last > 700) letGo(); }, 200);
$('#hide').onclick = () => panel(false);
$('#chip').onclick = () => panel(true);
$('#copy').onclick = async () => {
  if (!url) return status('Wait for the pairing code to appear first.');
  try { await navigator.clipboard.writeText(url); status('Controller link copied'); }
  catch { status('Copy unavailable. Enter the code shown on screen.'); }
};
$('#renew').onclick = () => {
  const old = connection; connection = null; old?.close(); letGo();
  if (peer && !peer.destroyed) peer.destroy();
  peer = null; clearStartup(); $('#qr').hidden = true; $('#pin').innerHTML = '';
  status('Making a new code…'); start();
};
$('#full').onclick = () => document.documentElement.requestFullscreen?.().catch(() => {});
start();
