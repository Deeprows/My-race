import { Peer } from 'peerjs';
const $ = s => document.querySelector(s);
let peer, conn, steer = 0;
const state = { gas:false, brake:false, nitro:false, horn:false, steer:0 };
const status = s => $('#status').textContent = s;
const send = () => { if (conn && conn.open) conn.send({t:'input',input:{...state}}); };
function hold(el, key, value=true) {
  const down = e => { e.preventDefault(); state[key] = value; el.classList.add('active'); send(); };
  const up = () => { state[key] = key === 'steer' ? 0 : false; if(key==='steer') state.steer=0; el.classList.remove('active'); send(); };
  el.addEventListener('pointerdown', down);
  ['pointerup','pointercancel','pointerleave'].forEach(ev => el.addEventListener(ev, up));
}
$('#code').value = new URLSearchParams(location.search).get('code') || '';
$('#join').onclick = async () => {
  const code = $('#code').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return status('Enter the 6-character TV code.');
  $('#join').disabled = true; status('Connecting…');
  peer = new Peer();
  peer.on('open', () => {
    conn = peer.connect('hrtv-' + code.toLowerCase(), { reliable:true });
    conn.on('open', () => { $('#connect').style.display='none'; $('#pad').style.display='grid'; status('Connected'); send(); });
    conn.on('error', e => { $('#join').disabled=false; status('Could not connect: '+e.message); });
    conn.on('close', () => { $('#pad').style.display='none'; $('#connect').style.display='grid'; $('#join').disabled=false; status('Connection closed. Reconnect to your TV.'); });
    setTimeout(() => { if(!conn.open) { $('#join').disabled=false; status('TV not found. Check the code and try again.'); } }, 12000);
  });
  peer.on('error', e => { $('#join').disabled=false; status('Connection error: '+(e.message||e.type)); });
};
document.querySelectorAll('[data-steer]').forEach(el => {
  const value = Number(el.dataset.steer);
  const down = e => { e.preventDefault(); state.steer=value; el.classList.add('active'); send(); };
  const up = () => { state.steer=0; el.classList.remove('active'); send(); };
  el.addEventListener('pointerdown',down); ['pointerup','pointercancel','pointerleave'].forEach(ev=>el.addEventListener(ev,up));
});
hold($('#gas'),'gas'); hold($('#brake'),'brake'); hold($('#nitro'),'nitro'); hold($('#horn'),'horn');
$('#disconnect').onclick = () => { conn?.close(); peer?.destroy(); };
document.addEventListener('contextmenu', e => e.preventDefault());
