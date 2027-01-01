import { pageMusic } from './music.js';
const $ = s => document.querySelector(s);
$('#back').onclick = () => { location.href = './'; };
$('#receiver').onclick = () => { location.href = './controller.html?scan=1'; };
$('#astv').onclick = () => { location.href = './receiver.html'; };
$('#copy').onclick = async () => {
  const url = 'https://deeprows.github.io/My-race/receiver.html';
  try { await navigator.clipboard.writeText(url); $('#copy').textContent = 'Copied'; }
  catch { $('#copy').textContent = 'Copy failed'; }
};
const online = () => { $('#net').textContent = navigator.onLine ? '● Online' : '● Offline: pairing needs internet'; };
addEventListener('online', online); addEventListener('offline', online); online();
$('#controller').onclick = () => { location.href = './controller.html'; };
$('#create').onclick = () => { location.href = './?connect=host'; };
$('#join').onclick = () => {
  const code = $('#room').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(code)) {
    $('#room').setCustomValidity('Enter the 4-character room code.');
    $('#room').reportValidity();
    $('#room').setCustomValidity('');
    return;
  }
  location.href = './?room=' + encodeURIComponent(code);
};
$('#room').addEventListener('input', () => {
  $('#room').value = $('#room').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
});
const code = new URLSearchParams(location.search).get('room');
if (code) $('#room').value = code.slice(0, 4).toUpperCase();


pageMusic('connectivity');
