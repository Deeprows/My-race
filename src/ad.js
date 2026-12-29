// Ad destination is managed remotely in public/ad-config.json.
import * as sfx from './sfx.js';
export let AD_URL = '';
const SKIP_AFTER = 15, PER_DAY = 5;

async function loadAdUrl() {
  try {
    const response = await fetch('/ad-config.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Ad configuration unavailable');
    const config = await response.json();
    AD_URL = config.enabled !== false && /^https:\/\//.test(config.url || '') ? config.url : '';
  } catch {
    AD_URL = '';
  }
  return AD_URL;
}

const $ = s => document.querySelector(s);
const today = () => new Date().toDateString();
export const adsLeft = save => PER_DAY - (save.ads?.day === today() ? save.ads.n : 0);

// Resolves true only if the player waited the full time and claimed the reward.
export async function showAd(save, reward) {
  const adUrl = await loadAdUrl();
  const problem = !adUrl ? 'No ad page set yet (see public/ad-config.json)' : !navigator.onLine ? 'Connect to the internet to watch an ad' : adsLeft(save) <= 0 ? 'Daily ad limit reached. Come back tomorrow.' : '';
  if (problem) { sfx.error(); toast(problem); return false; }
  return new Promise(res => {
    const box = $('#ad'), skip = $('#adSkip'), end = Date.now() + SKIP_AFTER * 1000;
    $('#adTitle').textContent = `Advertisement · reward ${reward} cash`;
    $('#adFrame').src = adUrl; box.hidden = false;
    const tick = () => {
      const left = Math.ceil((end - Date.now()) / 1000);
      skip.disabled = left > 0; skip.textContent = left > 0 ? `Skip in ${left}s` : 'Skip · claim reward ✓';
    };
    const timer = setInterval(tick, 250); tick();
    const close = ok => {
      clearInterval(timer); box.hidden = true; $('#adFrame').src = 'about:blank';
      if (ok) sfx.reward();
      if (ok) { save.ads = { day: today(), n: PER_DAY - adsLeft(save) + 1 }; }
      res(ok);
    };
    skip.onclick = () => Date.now() >= end && close(true);
    $('#adClose').onclick = () => close(false);
    $('#adOpen').onclick = () => window.open(adUrl, '_blank', 'noopener'); // fallback for sites that block iframe embedding
  });
}
let toastTimer;
export function toast(text) {
  const t = $('#toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600);
}
