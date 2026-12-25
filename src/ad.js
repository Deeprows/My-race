// Your rewarded ad. Paste your page address between the quotes (must start with https://).
export const AD_URL = '';
const SKIP_AFTER = 15, PER_DAY = 5;

const $ = s => document.querySelector(s);
const today = () => new Date().toDateString();
export const adsLeft = save => PER_DAY - (save.ads?.day === today() ? save.ads.n : 0);

// Resolves true only if the player waited the full time and claimed the reward.
export function showAd(save, reward) {
  const problem = !/^https:\/\//.test(AD_URL) ? 'No ad page set yet (see src/ad.js)' : !navigator.onLine ? 'Connect to the internet to watch an ad' : adsLeft(save) <= 0 ? 'Daily ad limit reached. Come back tomorrow.' : '';
  if (problem) { toast(problem); return Promise.resolve(false); }
  return new Promise(res => {
    const box = $('#ad'), skip = $('#adSkip'), end = Date.now() + SKIP_AFTER * 1000;
    $('#adTitle').textContent = `Advertisement · reward ${reward} cash`;
    $('#adFrame').src = AD_URL; box.hidden = false;
    const tick = () => {
      const left = Math.ceil((end - Date.now()) / 1000);
      skip.disabled = left > 0; skip.textContent = left > 0 ? `Skip in ${left}s` : 'Skip · claim reward ✓';
    };
    const timer = setInterval(tick, 250); tick();
    const close = ok => {
      clearInterval(timer); box.hidden = true; $('#adFrame').src = 'about:blank';
      if (ok) { save.ads = { day: today(), n: PER_DAY - adsLeft(save) + 1 }; }
      res(ok);
    };
    skip.onclick = () => Date.now() >= end && close(true);
    $('#adClose').onclick = () => close(false);
    $('#adOpen').onclick = () => window.open(AD_URL, '_blank', 'noopener'); // for sites that refuse to load inside the game
  });
}
let toastTimer;
export function toast(text) {
  const t = $('#toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600);
}
