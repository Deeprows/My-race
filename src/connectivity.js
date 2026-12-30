import { carBackground } from './carbg.js';

const $ = s => document.querySelector(s);
try { carBackground($('#car')); } catch { /* no WebGL: keep the gradient */ }

const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PAGES = {
  tv: { c: '#ffd21f', title: 'Big screen', tag: 'Race on a TV or PC',
    icon: icon('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>'),
    steps: ['Open this page on the TV or PC browser.', 'Press Open receiver to show a code and QR.', 'Pair your phone using that code.'],
    go: 'Open receiver', url: './receiver.html' },
  controller: { c: '#4fdcff', title: 'Controller', tag: 'Your phone is the gamepad',
    icon: icon('<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4M16 11h.01M18 14h.01"/>'),
    steps: ['Start the receiver on your TV or PC.', 'Scan its QR code, or note the 6-character code.', 'Connect, then steer, brake and boost.'],
    go: 'Pair controller', url: './controller.html' },
  host: { c: '#ff7a45', title: 'Host race', tag: 'Invite up to 3 friends',
    icon: icon('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.7-6 6-6s6 2 6 6M18 8v6M15 11h6"/>'),
    steps: ['Create a room to get a 4-character code.', 'Share the code with your friends.', 'Start the race when everyone has joined.'],
    go: 'Create room', url: './?connect=host' },
  join: { c: '#4be3a0', title: 'Join race', tag: 'Enter a friend’s code',
    icon: icon('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>'),
    steps: ['Ask the host for the room code.', 'Type the 4 characters below.', 'Wait for the host to start.'],
    go: 'Join room' }
};

$('#hub').innerHTML = Object.entries(PAGES).map(([id, p]) =>
  `<a class="card" href="#${id}" style="--c:${p.c}"><span class="icon">${p.icon}</span><b>${p.title}</b><small>${p.tag}</small><i>›</i></a>`).join('');

const invite = (new URLSearchParams(location.search).get('room') || '').toUpperCase().slice(0, 4);
let visitedHub = false;

function render() {
  const p = PAGES[location.hash.slice(1)];
  visitedHub ||= !p;
  $('#hub').hidden = !!p;
  $('#page').hidden = !p;
  $('#title').textContent = p ? p.title : 'Connectivity';
  if (!p) return;
  $('#page').style.setProperty('--c', p.c);
  $('#page').innerHTML = `<div class="intro"><span class="icon">${p.icon}</span><h2>${p.tag}</h2></div>
    <ol>${p.steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <form>${p.url ? '' : '<input id="room" maxlength="4" placeholder="CODE" autocomplete="off" aria-label="Room code">'}
    <button>${p.go}</button><p id="error" role="alert"></p></form>`;
  const room = $('#room');
  if (room) {
    room.value = invite;
    room.oninput = () => { room.value = room.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); $('#error').textContent = ''; };
  }
  $('#page form').onsubmit = e => {
    e.preventDefault();
    if (p.url) return void (location.href = p.url);
    if (!/^[A-Z0-9]{4}$/.test(room.value)) return void ($('#error').textContent = 'Enter all 4 characters.');
    location.href = './?room=' + room.value;
  };
}

$('#back').onclick = () => {
  if (!location.hash) location.href = './';
  else if (visitedHub) history.back();
  else location.replace('#');
};
addEventListener('hashchange', render);
if (invite && !location.hash) history.replaceState(null, '', '#join');
render();
