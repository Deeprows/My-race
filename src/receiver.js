import { Peer } from 'peerjs';
import QRCode from 'qrcode';
import { receiverBackground } from './receiverbg.js';
const $ = s => document.querySelector(s);
const background = receiverBackground($('#bg'));
let peer, connection, last = 0, newest = 0, url = '';
const status = s => ($('#status').textContent = s);
const toGame = data => $('#game').contentWindow.postMessage({ type: 'highway-rush-gamepad', ...data }, location.origin);
const panel = open => {
  $('#pair').hidden = !open; $('#chip').hidden = open;
  background(open); // no rendering cost while racing
  $('#chip').textContent = connection ? '● Phone connected' : 'Pair a phone';
  (open ? $('#hide') : $('#game')).focus();
};
const letGo = () => { last = 0; toGame({ input: {} }); };

function start() {
  const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X');
  // Render the code and QR immediately; don't wait for PeerJS signalling.
  $('#pin').innerHTML = [...code].map(c => `<b>${c}</b>`).join('');
  url = new URL('./controller.html?code=' + code, location.href).href;
  $('#qr').hidden = true;
  status('Preparing secure connection…');
  QRCode.toDataURL(url, { width: 420, margin: 2, errorCorrectionLevel: 'M' })
    .then(src => { $('#qr').src = src; $('#qr').hidden = false; })
    .catch(() => status('QR generation failed. Use the pairing code below.'));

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
      status('Phone connected ✓'); panel(false);
    });
    c.on('data', d => {
      if (c !== connection || !d) return;
      if (d.t === 'ping') c.send({ t: 'pong', at: d.at });
      if (d.t === 'input' && !(d.n <= newest)) { newest = d.n || newest; last = Date.now(); toGame({ input: d.input }); }
      if (d.t === 'cmd') toGame({ cmd: d.cmd });
    });
    c.on('close', () => {
      if (c !== connection) return;
      connection = null; letGo(); status('Phone disconnected. Waiting…'); panel(true);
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
$('#hide').onclick = () => panel(false);
$('#chip').onclick = () => panel(true);
$('#copy').onclick = async () => {
  if (!url) return status('Pairing link is not ready yet.');
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
    else {
      const input = document.createElement('textarea');
      input.value = url; input.style.position = 'fixed'; input.style.opacity = '0';
      document.body.append(input); input.select();
      const copied = document.execCommand('copy'); input.remove();
      if (!copied) throw new Error('Clipboard unavailable');
    }
    status('Phone controller link copied ✓');
  } catch { status('Copy blocked by browser. Scan the QR code instead.'); }
};
$('#renew').onclick = () => { const old = connection; connection = null; old?.close(); letGo(); peer.destroy(); $('#qr').hidden = true; $('#pin').innerHTML = ''; status('Making a new code…'); start(); };
$('#full').onclick = async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
    $('#full').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  } catch { status('Full screen is not available in this browser.'); }
};
start();
