import { Peer } from 'peerjs';
const $ = s => document.querySelector(s);
const frame = $('#game');
let peer, connection;
const pin = () => Math.random().toString(36).slice(2,8).toUpperCase();
async function start() {
  const code = pin(), id = 'hrtv-' + code.toLowerCase();
  peer = new Peer(id);
  peer.on('open', () => {
    $('#pin').textContent = code;
    const url = new URL('./controller.html?code=' + code, location.href).href;
    $('#qr').src = 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' + encodeURIComponent(url);
    $('#status').textContent = 'Waiting for phone controller…';
  });
  peer.on('connection', c => {
    if (connection && connection.open) { c.close(); return; }
    connection = c;
    c.on('open', () => { document.body.classList.add('connected'); $('#status').textContent = 'Phone gamepad connected ✓'; });
    c.on('data', data => {
      if (!data || data.t !== 'input') return;
      frame.contentWindow.postMessage({ type:'highway-rush-gamepad', input:data.input }, location.origin);
    });
    c.on('close', () => { connection = null; $('#status').textContent = 'Controller disconnected. Waiting for phone…'; });
  });
  peer.on('error', e => { $('#status').textContent = 'Receiver error: ' + (e.message || e.type) + '. Refresh to retry.'; });
}
$('#hide').onclick = () => { $('#pair').hidden = true; };
start();
