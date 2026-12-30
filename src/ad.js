// Ad destination is managed remotely in public/ad-config.json.
import * as sfx from './sfx.js';
export let AD_URL = '';
const SKIP_AFTER = 15, PER_DAY = 5, LOAD_TIMEOUT = 14000, LOAD_SETTLE = 450;
let adUrlPromise = null;

function loadAdUrl() {
  if (adUrlPromise) return adUrlPromise;
  adUrlPromise = (async () => {
  try {
    // Resolve from the game page so GitHub Pages project paths and receiver embeds work.
    const response = await fetch(new URL('./ad-config.json', location.href), { cache: 'force-cache' });
    if (!response.ok) throw new Error('Ad configuration unavailable');
    const config = await response.json();
    AD_URL = config.enabled !== false && /^https:\/\//.test(config.url || '') ? config.url : '';
  } catch { AD_URL = ''; }
  return AD_URL;
  })();
  return adUrlPromise;
}
const $ = s => document.querySelector(s);
const today = () => new Date().toDateString();
export const adsLeft = save => PER_DAY - (save.ads?.day === today() ? save.ads.n : 0);

// Rewards are available only after the ad iframe reports a load and has had time to render.
export async function showAd(save, reward) {
  const adUrl = await loadAdUrl();
  const problem = !adUrl ? 'Advertisement unavailable. Please come back later.' : !navigator.onLine ? 'Network unavailable. Please come back later.' : adsLeft(save) <= 0 ? 'Daily ad limit reached. Come back tomorrow.' : '';
  if (problem) { sfx.error(); toast(problem); return false; }
  return new Promise(resolve => {
    const box = $('#ad'), frame = $('#adFrame'), skip = $('#adSkip');
    let settled = false, loaded = false, countdown = null, timeout = null;
    $('#adTitle').textContent = 'Advertisement · loading…';
    skip.disabled = true; skip.textContent = 'Loading ad…'; box.hidden = false;
    const finish = ok => {
      if (settled) return;
      settled = true; clearTimeout(timeout); clearInterval(countdown);
      frame.onload = null; frame.onerror = null; box.hidden = true; frame.src = 'about:blank';
      if (ok) {
        sfx.reward();
        save.ads = { day: today(), n: (save.ads?.day === today() ? save.ads.n : 0) + 1 };
      } else {
        sfx.error(); toast('The advertisement did not load properly. Please come back later.');
      }
      resolve(ok);
    };
    const beginCountdown = () => {
      if (loaded || settled) return;
      loaded = true; clearTimeout(timeout);
      $('#adTitle').textContent = 'Advertisement · reward ' + reward + ' cash';
      const end = Date.now() + SKIP_AFTER * 1000;
      const tick = () => {
        const left = Math.ceil((end - Date.now()) / 1000);
        skip.disabled = left > 0;
        skip.textContent = left > 0 ? 'Claim available in ' + left + 's' : 'Claim reward ✓';
      };
      countdown = setInterval(tick, 250); tick();
    };
    frame.onload = () => setTimeout(() => {
      if (!settled && navigator.onLine) beginCountdown();
      else if (!settled) finish(false);
    }, LOAD_SETTLE);
    frame.onerror = () => finish(false);
    timeout = setTimeout(() => finish(false), LOAD_TIMEOUT);
    skip.onclick = () => { if (loaded && !skip.disabled) finish(true); };
    $('#adClose').onclick = () => finish(false);
    $('#adOpen').onclick = () => {
      const opened = window.open(adUrl, '_blank', 'noopener');
      if (!opened) toast('Allow pop-ups to open the advertisement.');
    };
    frame.src = adUrl;
  });
}
let toastTimer;
export function toast(text) {
  const t = $('#toast'); t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 3200);
}