// Garage: buy cars, upgrade them, and earn missing cash from an ad.
import { GARAGE } from './race.js';
import { showAd, adsLeft, toast } from './ad.js';
import { GUN_PRICE } from './gun.js';

const $ = s => document.querySelector(s);
const PRICE = [0, 1500, 3000, 2000, Infinity, 4500, 5200, 6200, 7000, 8200, 9500], MAX_LEVEL = 3, AD_REWARD = 300;
const EXTRAS = [{ key: 'nitroStart', name: 'Nitro Starter', price: 1800, note: 'Start each race with extra nitro' }, { key: 'extraAmmo', name: 'Ammo Pack', price: 2200, note: 'Start races with 3 shots' }, { key: 'coinBonus', name: 'Coin Magnet', price: 3000, note: 'Earn 25% more race cash' }];
const PARTS = [['max', 'Speed', 3, 90], ['acc', 'Acceleration', 2, 34], ['grip', 'Handling', 0.07, 1.46], ['nitro', 'Nitro', 1, 3]];
const PAINTS = [{name:'Factory',color:null,price:0},{name:'Racing Red',color:0xe52b35,price:350},{name:'Electric Blue',color:0x1677ff,price:350},{name:'Neon Green',color:0x75e044,price:450},{name:'Midnight',color:0x202638,price:450},{name:'Pearl White',color:0xf1f2f4,price:500},{name:'Sunset Gold',color:0xffbd32,price:500}];
const owned = save => (save.owned ||= [...new Set([0, save.car])]); // whatever a returning player already drives stays theirs
const levels = (save, i) => ((save.up ||= {})[i] ||= { max: 0, acc: 0, grip: 0, nitro: 0 });

// The car with its upgrades applied.
export function carStats(save, i = save.car) {
  const base = GARAGE[i % GARAGE.length], lv = levels(save, i);
  return { ...base, max: base.max + lv.max * 3, acc: base.acc + lv.acc * 2, grip: base.grip + lv.grip * 0.07, nitro: lv.nitro };
}

export function initGarage({ getSave, persist, preview, onClose }) {
  let view = 0;
  function render() {
    const save = getSave(), k = carStats(save, view), lv = levels(save, view), mine = owned(save).includes(view);
    $('#gCash').textContent = `🪙 ${save.cash}`;
    $('#carName').textContent = k.name + (mine ? '' : ' 🔒');
    $('#carStats').innerHTML = PARTS.map(([key, name, , top]) => {
      const price = 400 * (lv[key] + 1), full = lv[key] >= MAX_LEVEL, value = key === 'nitro' ? lv.nitro / top : k[key] / top;
      return `<div class="stat"><span>${name}</span><i><b style="width:${Math.max(4, value * 100)}%"></b></i><button data-part="${key}" ${!mine || full ? 'disabled' : ''}>${full ? 'MAX' : '+ ' + price}</button></div>`;
    }).join('');
    const ownedPaints = (save.paintOwned ||= {})[view] ||= [0];
    const activePaint = (save.paint ||= {})[view] ?? 0;
    const paintHost = $('#garagePaint');
    if (paintHost) paintHost.innerHTML = PAINTS.map((p,i) => `<button class="paint-swatch ${activePaint===i?'active':''}" data-paint="${i}" title="${p.name}" aria-label="${p.name}" style="--paint:${p.color===null?'#aab4c2':'#'+p.color.toString(16).padStart(6,'0')}">${ownedPaints.includes(i)?'✓': '🪙 '+p.price}</button>`).join('');
    const buy = $('#carDone');
    const championUnlocked = view === 4 && (save.bossWins || 0) > 0;
    buy.textContent = mine ? (save.car === view ? '✓ Selected · Done' : 'Use this car') : PRICE[view] === Infinity ? (championUnlocked ? 'Unlock Champion car' : '👑 Defeat the Boss') : `Buy for ${PRICE[view]}`;
    buy.disabled = !mine && PRICE[view] === Infinity && !championUnlocked;
    const extraHost = $('#garageExtras');
    if (extraHost) extraHost.innerHTML = EXTRAS.map(x => `<div class="g-extra"><span><b>${x.name}</b><small>${x.note}</small></span><button data-extra="${x.key}" ${save[x.key] ? 'disabled' : ''}>${save[x.key] ? 'UNLOCKED' : '🪙 ' + x.price}</button></div>`).join('');
    const need = mine ? Math.min(...PARTS.filter(([key]) => lv[key] < MAX_LEVEL).map(([key]) => 400 * (lv[key] + 1))) : PRICE[view];
    const cheapest = save.gun ? need : Math.min(need, GUN_PRICE);
    const short = Number.isFinite(cheapest) ? cheapest - save.cash : 0, offer = $('#gAd');
    $('#gGun').textContent = save.gun ? '🔫 Gun ready ✓' : `🔫 Gun · ${GUN_PRICE}`; $('#gGun').disabled = !!save.gun;
    offer.hidden = short <= 0 || adsLeft(save) <= 0;
    offer.textContent = `📺 ${short} short? Watch ad · +${AD_REWARD}`;
  }
  const spend = cost => {
    const save = getSave();
    if (save.cash < cost) { toast(`You need ${cost - save.cash} more cash`); return false; }
    save.cash -= cost; return true;
  };
  const browse = d => { view = (view + d + GARAGE.length) % GARAGE.length; preview(view); render(); };
  $('#prevCar').onclick = () => browse(-1); $('#nextCar').onclick = () => browse(1);
  $('#garageExtras')?.addEventListener('click', e => {
    const key = e.target.closest('[data-extra]')?.dataset.extra, item = EXTRAS.find(x => x.key === key);
    if (!item || getSave()[key]) return;
    if (spend(item.price)) { getSave()[key] = true; persist(); toast(item.name + ' unlocked!'); render(); }
  });
  $('#garagePaint')?.addEventListener('click', e => {
    const index = Number(e.target.closest('[data-paint]')?.dataset.paint);
    if (!Number.isInteger(index) || !PAINTS[index]) return;
    const save = getSave(), ownedPaints = (save.paintOwned ||= {})[view] ||= [0];
    if (!ownedPaints.includes(index)) {
      if (!spend(PAINTS[index].price)) return;
      ownedPaints.push(index);
    }
    (save.paint ||= {})[view] = index;
    persist(); preview(view); render(); toast(PAINTS[index].name + ' paint selected');
  });
  $('#carStats').onclick = e => {
    const key = e.target.closest('[data-part]')?.dataset.part; if (!key) return;
    const lv = levels(getSave(), view);
    if (lv[key] < MAX_LEVEL && spend(400 * (lv[key] + 1))) { lv[key]++; persist(); toast('Upgraded!'); render(); }
  };
  $('#carDone').onclick = () => {
    const save = getSave();
    if (!owned(save).includes(view)) {
      if (PRICE[view] === Infinity && view === 4 && (save.bossWins || 0) > 0) {
        owned(save).push(view); save.car = view; persist(); toast('CHAMPION UNLOCKED · BOSS REWARD!'); render(); return;
      }
      if (Number.isFinite(PRICE[view]) && spend(PRICE[view])) { owned(save).push(view); save.car = view; persist(); toast('New car unlocked! 🎉'); render(); }
      return;
    }
    save.car = view; persist(); onClose();
  };
  $('#gBack').onclick = onClose;
  $('#gGun').onclick = () => {
    const save = getSave();
    if (!save.gun && spend(GUN_PRICE)) { save.gun = true; persist(); preview(view); toast('Gun unlocked! Load it at the red crates'); render(); }
  };
  $('#gAd').onclick = async () => {
    const save = getSave();
    if (await showAd(save, AD_REWARD)) { save.cash += AD_REWARD; persist(); toast(`+${AD_REWARD} cash`); render(); }
  };
  return { open() { view = getSave().car; preview(view); render(); } };
}
