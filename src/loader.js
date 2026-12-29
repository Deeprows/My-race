// Small "loading" plate, bottom left. It is painted before a slow screen change starts,
// so the game never just appears to hang.
const ACTIONS = [
  ['#solo,#retry,#setupStart,#go,#careerMapView [data-go]', 'Loading race'],
  ['#menu2,#endBack,#quit', 'Returning to menu', true], // these reload the page
  ['#car', 'Opening garage'], ['#carDone,#gBack', 'Leaving garage'],
  ['#leaderboardBtn', 'Loading leaderboard'], ['#careerBtn,#mapBtn', 'Loading career'],
  ['#host', 'Creating room'], ['#join', 'Joining room'], ['[data-replay]', 'Loading replay'],
  ['[data-go="connect"]', 'Opening connectivity', true],
  ['#setupBtn,#setupBack,#setupDone,#settingsBtn,#settingsBack,#settingsDone,#careerClose,#lbClose,#pfBack,#lgClose,[data-back],#chip button,.lb-row,.lb-pod', 'Loading']
];
const SHOW_AT_LEAST = 450;

const box = document.createElement('div'); box.id = 'loader'; box.hidden = true; box.setAttribute('role', 'status');
box.innerHTML = '<i aria-hidden="true"></i><span></span><b aria-hidden="true"></b>';
document.body.appendChild(box);
const label = box.querySelector('span');

let busy = false, running = false;
// Two frames guarantee the plate is on screen; the timeout covers a background tab.
const painted = () => new Promise(done => { requestAnimationFrame(() => requestAnimationFrame(done)); setTimeout(done, 120); });
const hide = () => { box.hidden = true; busy = false; };

addEventListener('click', async e => {
  if (running) return; // our own replayed click, or one it triggers
  const button = e.target.closest?.('button, [data-go]');
  if (!button || button.disabled) return;
  const action = ACTIONS.find(a => button.matches(a[0]));
  if (!action) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (busy) return; // no double taps while loading
  busy = true;
  const [, text, leavesPage] = action, start = performance.now();
  label.textContent = text; box.hidden = false;
  await painted();
  running = true;
  try { button.click(); } finally { running = false; }
  if (leavesPage) return setTimeout(hide, 10000); // stays up until the new page arrives
  await painted();
  // Rooms need the network: wait for the reply message.
  const msg = document.querySelector('#msg');
  while (/^(Creating|Joining)/.test(msg?.textContent) && /Creating|Joining/.test(text) && performance.now() - start < 15000) await new Promise(r => setTimeout(r, 100));
  setTimeout(hide, Math.max(0, SHOW_AT_LEAST - (performance.now() - start)));
}, true);
addEventListener('pageshow', hide); // coming back with the browser's Back button
