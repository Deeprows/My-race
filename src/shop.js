// Coin store. GP is earned by racing; Coins are bought (or claimed daily) and can be exchanged for GP.
import { toast } from './ad.js';
import * as sfx from './sfx.js';

const EXCHANGE = [[100, 1000], [500, 5500], [1000, 12000]];
const DAILY = [10, 10, 20, 20, 30, 30, 100];
const day = (offset = 0) => new Date(Date.now() - offset * 864e5).toLocaleDateString('en-CA');
const n = v => (v || 0).toLocaleString();

export function initShop({ getSave, persist, onChange }) {
  const el = document.createElement('div');
  el.className = 'ov'; el.id = 'shop'; el.hidden = true;
  el.innerHTML = '<header class="bar"><button class="back" data-close>‹ Back</button><h2>Store</h2><b class="sh-gp"></b><b class="sh-coins"></b></header>' +
    '<nav class="sh-tabs"><button data-page="buy">Buy Coins</button><button data-page="swap">Get GP</button><button data-page="daily">Daily bonus</button></nav>' +
    '<div class="sh-body"></div><p class="sh-note" role="status"></p>';
  document.body.append(el);
  const $ = s => el.querySelector(s);
  let page = 'buy', config = { packs: [] }, busy = false, email = '';
  const say = t => ($('.sh-note').textContent = t);
  const ready = () => config.publicKey && config.verifyUrl;
  fetch('./store-config.json', { cache: 'no-store' }).then(r => r.json()).then(c => { config = c; if (!el.hidden) render(); }).catch(() => {});

  const streak = s => (s.login?.date === day() || s.login?.date === day(1) ? s.login.streak : 0);
  const card = (attr, big, small, button, off) => `<article><b>${big}</b><small>${small}</small><button ${attr} ${off ? 'disabled' : ''}>${button}</button></article>`;

  function render() {
    const s = getSave();
    $('.sh-gp').textContent = `GP ${n(s.cash)}`; $('.sh-coins').textContent = `🪙 ${n(s.coins)}`;
    el.querySelectorAll('[data-page]').forEach(b => b.setAttribute('aria-pressed', b.dataset.page === page));
    let html = '';
    if (page === 'buy') {
      const money = v => new Intl.NumberFormat(undefined, { style: 'currency', currency: config.currency || 'NGN', maximumFractionDigits: 0 }).format(v);
      html = config.packs.map(p => card(`data-buy="${p.id}"`, `🪙 ${n(p.coins)}`, 'Coins', money(p.amount), !ready())).join('');
      say(ready() ? 'Secure payment by Paystack.' : 'Coin purchases are not open yet.');
    } else if (page === 'swap') {
      html = EXCHANGE.map(([coins, gp], i) => card(`data-swap="${i}"`, `GP ${n(gp)}`, 'For cars, paint and weapons', `🪙 ${n(coins)}`)).join('');
      say('Exchange Coins for GP.');
    } else {
      const claimed = s.login?.date === day(), at = streak(s);
      html = DAILY.map((coins, i) => {
        const done = i < ((at - 1) % 7) + 1 && at > 0 && (claimed || at % 7 !== 0), next = !claimed && i === at % 7;
        return card(next ? 'data-claim' : '', `🪙 ${coins}`, `Day ${i + 1}`, done ? '✓' : next ? 'Claim' : 'Locked', !next);
      }).join('');
      say(claimed ? 'Come back tomorrow for the next reward.' : 'Log in daily. Day 7 pays 100 Coins.');
    }
    $('.sh-body').innerHTML = (page === 'buy' && ready() ? `<input type="email" placeholder="Email for your receipt" autocomplete="email" value="${email.replace(/"/g, '')}">` : '') + `<div class="sh-grid">${html}</div>`;
  }
  const changed = () => { persist(); render(); onChange(); };

  // A paid reference stays on the save until the server confirms it, so a dropped connection loses nothing.
  async function settle() {
    const s = getSave();
    for (const reference of [...(s.pendingPay || [])]) {
      try {
        const r = await fetch(config.verifyUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reference, wallet: s.wallet }) });
        const d = await r.json();
        if (!d.ok) { say('Payment not confirmed yet. Reopen the Store to try again.'); continue; }
        s.pendingPay = s.pendingPay.filter(x => x !== reference); s.paidRefs ||= [];
        if (!s.paidRefs.includes(reference)) { s.paidRefs.push(reference); s.coins = (s.coins || 0) + d.coins; sfx.buy(); toast(`+${n(d.coins)} Coins`); }
        changed();
      } catch { say('Could not reach the payment server. Reopen the Store to try again.'); }
    }
  }
  const loadPaystack = () => window.PaystackPop ? Promise.resolve() : new Promise((ok, fail) => {
    const t = document.createElement('script'); t.src = 'https://js.paystack.co/v2/inline.js'; t.onload = ok; t.onerror = () => { t.remove(); fail(); }; document.head.append(t);
  });
  async function buy(id) {
    const pack = config.packs.find(p => p.id === id), s = getSave();
    email = $('input')?.value.trim() || '';
    if (!pack || busy || !ready()) return;
    if (!/^\S+@\S+\.\S+$/.test(email)) return say('Enter your email first.');
    busy = true; s.wallet ||= crypto.randomUUID(); persist();
    try {
      await loadPaystack();
      new window.PaystackPop().newTransaction({
        key: config.publicKey, email, amount: pack.amount * 100, currency: config.currency, metadata: { pack: id, wallet: s.wallet },
        onSuccess: t => { busy = false; (s.pendingPay ||= []).push(t.reference); persist(); settle(); },
        onCancel: () => { busy = false; say('Payment cancelled.'); },
        onError: () => { busy = false; say('Payment could not start.'); }
      });
    } catch { busy = false; say('Payment could not load. Check your connection.'); }
  }

  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const s = getSave(), d = b.dataset;
    if ('close' in d) { el.hidden = true; return; }
    if (d.page) { page = d.page; return render(); }
    if (d.buy) return buy(d.buy);
    if (d.swap) {
      const [coins, gp] = EXCHANGE[d.swap];
      if ((s.coins || 0) < coins) { sfx.error(); return say(`You need ${n(coins - (s.coins || 0))} more Coins.`); }
      s.coins -= coins; s.cash = (s.cash || 0) + gp; sfx.buy(); toast(`+${n(gp)} GP`); return changed();
    }
    if ('claim' in d && s.login?.date !== day()) {
      const at = streak(s) + 1, coins = DAILY[(at - 1) % 7];
      s.login = { date: day(), streak: at }; s.coins = (s.coins || 0) + coins; sfx.buy(); toast(`+${coins} Coins`); changed();
    }
  });
  const openStore = () => { el.hidden = false; render(); if (ready()) settle(); };
  addEventListener('click', e => {
    if (e.target.closest('[data-shop], #gCash, #armCash')) openStore();
  });
  for (const trigger of document.querySelectorAll('#gCash, #armCash')) {
    trigger.setAttribute('role', 'button');
    trigger.setAttribute('tabindex', '0');
    trigger.setAttribute('aria-label', 'Open coin store');
    trigger.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStore(); }
    });
  }
}
