// Non-blocking loading indicator. Never cancel and replay a user's click:
// the real button handler must receive the original event immediately.
const ACTIONS = [
  ['#solo,#retry,#setupStart,#go,#careerMapView [data-go]', 'Loading race'],
  ['#menu2,#endBack,#quit', 'Returning to menu', true],
  ['#car', 'Opening garage'], ['#carDone,#gBack', 'Leaving garage'],
  ['#leaderboardBtn', 'Loading leaderboard'], ['#careerBtn,#mapBtn', 'Loading career'],
  ['#host', 'Creating room'], ['#join', 'Joining room'], ['[data-replay]', 'Loading replay'],
  ['[data-go="connect"]', 'Opening connectivity', true],
  ['#setupBtn,#setupBack,#setupDone,#settingsBtn,#settingsBack,#settingsDone,#careerClose,#lbClose,#pfBack,#lgClose,[data-back],#chip button,.lb-row,.lb-pod', 'Loading']
];
const box = document.createElement('div');
box.id = 'loader';
box.hidden = true;
box.setAttribute('role', 'status');
box.innerHTML = '<i aria-hidden="true"></i><span></span><b aria-hidden="true"></b>';
document.body.appendChild(box);
const label = box.querySelector('span');
let hideTimer;
function hide() {
  box.hidden = true;
  clearTimeout(hideTimer);
}
addEventListener('click', e => {
  const button = e.target.closest?.('button, [data-go]');
  if (!button || button.disabled) return;
  const action = ACTIONS.find(a => button.matches(a[0]));
  if (!action) return;
  const [, message, leavesPage] = action;
  clearTimeout(hideTimer);
  label.textContent = message;
  box.hidden = false;
  // Let the page transition or async action run without blocking its click handler.
  hideTimer = setTimeout(hide, leavesPage ? 10000 : 650);
}, true);
addEventListener('pageshow', hide);
