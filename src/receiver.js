import { Peer } from 'peerjs';
import { receiverBackground } from './receiverbg.js';
const $ = s => document.querySelector(s);
const background = receiverBackground($('#bg'));
let peer, connection, last = 0;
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
  peer = new Peer('hrtv-' + code.toLowerCase());
  peer.on('open', () => {
    $('#pin').innerHTML = [...code].map(c => `<b>${c}</b>`).join('');
    const url = new URL('./controller.html?code=' + code, location.href).href;
    $('#qr').onload = () => ($('#qr').hidden = false);
    $('#qr').src = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=' + encodeURIComponent(url);
    if (!connection) status('Waiting for your phone…');
  });
  peer.on('connection', c => {
    c.on('open', () => { const old = connection; connection = c; old?.close(); status('Phone connected ✓'); panel(false); });
    c.on('data', d => {
      if (c !== connection || !d) return;
      if (d.t === 'input') { last = Date.now(); toGame({ input: d.input }); }
      if (d.t === 'cmd') toGame({ cmd: d.cmd });
    });
    c.on('close', () => { if (c !== connection) return; connection = null; letGo(); status('Phone disconnected. Waiting…'); panel(true); });
  });
  peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => peer.reconnect(), 2000); });
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { peer.destroy(); start(); }
    else status('Receiver error: ' + e.type + '. Check the internet connection.');
  });
}
setInterval(() => { if (last && Date.now() - last > 700) letGo(); }, 200);
$('#hide').onclick = () => panel(false);
$('#chip').onclick = () => panel(true);
$('#full').onclick = () => document.documentElement.requestFullscreen?.().catch(() => {});
start();
