// Garage: buy cars, upgrade them, and earn missing cash from an ad.
import { GARAGE } from './race.js';
import * as sfx from './sfx.js';
import { showAd, adsLeft, toast } from './ad.js';
import { GUN_PRICE } from './gun.js';

const $ = s => document.querySelector(s);
const PRICE = [0, 1500, 3000, 2000, Infinity, 4500, 5200, 6200, 7000, 8200, 9500, 10500, 11250, 12000, 13000, 14000, 15000, 16000], MAX_LEVEL = 3, AD_REWARD = 300;
const EXTRAS = [{ key: 'nitroStart', name: 'Nitro Starter', price: 1800, note: 'Start each race with extra nitro' }, { key: 'extraAmmo', name: 'Ammo Pack', price: 2200, note: 'Start races with 3 shots' }, { key: 'coinBonus', name: 'Coin Magnet', price: 3000, note: 'Earn 25% more race cash' }];
const PARTS = [['max', 'Speed', 3, 105], ['acc', 'Acceleration', 2, 42], ['grip', 'Handling', 0.07, 1.65], ['nitro', 'Nitro', 1, 3]];
const PAINTS = [{name:'Factory',color:null,price:0},{name:'Racing Red',color:0xe52b35,price:350},{name:'Electric Blue',color:0x1677ff,price:350},{name:'Neon Green',color:0x75e044,price:450},{name:'Midnight',color:0x202638,price:450},{name:'Pearl White',color:0xf1f2f4,price:500},{name:'Sunset Gold',color:0xffbd32,price:500}];
const owned = save => (save.owned ||= [...new Set([0, save.car])]); // whatever a returning player already drives stays theirs
const levels = (save, i) => ((save.up ||= {})[i] ||= { max: 0, acc: 0, grip: 0, nitro: 0 });

// The car with its upgrades applied.
export function carStats(save, i = save.car) {
  const base = GARAGE[i % GARAGE.length], lv = levels(save, i);
  return { ...base, max: base.max + lv.max * 3, acc: base.acc + lv.acc * 2, grip: base.grip + lv.grip * 0.07, nitro: lv.nitro };
}

export function initGarage({ getSave, persist, preview, thumb, onClose }) {
  let view = 0;
  function render() {
    const save = getSave(), k = carStats(save, view), lv = levels(save, view), mine = owned(save).includes(view);
    $('#gCash').textContent = `🪙 ${save.cash.toLocaleString()}`;
    $('#carName').textContent = k.name;
    $('#carName').dataset.state = mine ? (save.car === view ? 'Your car' : 'Owned') : 'Locked';
    $('#carStats').innerHTML = PARTS.map(([key, name, , top]) => {
      const price = 400 * (lv[key] + 1), full = lv[key] >= MAX_LEVEL, value = key === 'nitro' ? lv.nitro / top : k[key] / top;
      const shown = key === 'max' ? `${Math.round(k.max * 3.6)} <u>km/h</u>` : key === 'acc' ? `${k.acc} <u>m/s²</u>` : key === 'grip' ? `${k.grip.toFixed(2)} <u>grip</u>` : `${lv.nitro} <u>of ${MAX_LEVEL}</u>`;
      return `<div class="stat"><span>${name}</span><strong>${shown}</strong><i><b style="width:${Math.min(100, Math.max(3, value * 100))}%"></b></i><button data-part="${key}" aria-label="${full ? name + ' fully upgraded' : `Upgrade ${name} for ${price} coins`}" ${!mine || full ? 'disabled' : ''}>${full ? 'Max' : '+ ' + price}</button></div>`;
    }).join('');
    const ownedPaints = (save.paintOwned ||= {})[view] ||= [0];
    const activePaint = (save.paint ||= {})[view] ?? 0;
    const paintHost = $('#garagePaint');
    if (paintHost) paintHost.innerHTML = PAINTS.map((p,i) => `<button class="paint-swatch ${activePaint===i?'active':''}" data-paint="${i}" title="${p.name}" aria-label="${p.name}" style="--paint:${p.color===null?'#aab4c2':'#'+p.color.toString(16).padStart(6,'0')}">${activePaint===i?'✓':ownedPaints.includes(i)?'':p.price}</button>`).join('');
    renderList(save);
    const buy = $('#carDone');
    const championUnlocked = view === 4 && (save.bossWins || 0) > 0;
    buy.textContent = mine ? (save.car === view ? 'Done' : 'Use this car') : PRICE[view] === Infinity ? (championUnlocked ? 'Unlock Champion car' : 'Beat the Boss to unlock') : `Buy for ${PRICE[view]}`;
    buy.disabled = !mine && PRICE[view] === Infinity && !championUnlocked;
    const extraHost = $('#garageExtras');
    if (extraHost) extraHost.innerHTML = EXTRAS.map(x => `<div class="g-extra"><span><b>${x.name}</b><small>${x.note}</small></span><button data-extra="${x.key}" ${save[x.key] ? 'disabled' : ''}>${save[x.key] ? 'Owned' : x.price}</button></div>`).join('');
    const need = mine ? Math.min(...PARTS.filter(([key]) => lv[key] < MAX_LEVEL).map(([key]) => 400 * (lv[key] + 1))) : PRICE[view];
    const cheapest = save.gun ? need : Math.min(need, GUN_PRICE);
    const short = Number.isFinite(cheapest) ? cheapest - save.cash : 0, offer = $('#gAd');
    $('#gGun').textContent = save.gun ? 'Owned' : GUN_PRICE; $('#gGun').disabled = !!save.gun;
    offer.hidden = short <= 0 || adsLeft(save) <= 0;
    offer.textContent = `Watch ad for +${AD_REWARD}`;
  }
  // Every car, side by side. Thumbnails are rendered from the real 3D models.
  function renderList(save) {
    const list = $('#carList');
    list.innerHTML = GARAGE.map((car, i) => {
      const color = PAINTS[save.paint?.[i] ?? 0]?.color ?? car.color, src = thumb(car, color), mine = owned(save).includes(i);
      const art = src ? `<img src="${src}" alt="">` : `<i style="background:#${color.toString(16).padStart(6, '0')}"></i>`;
      return `<button data-car="${i}" class="${mine ? '' : 'locked'}" aria-pressed="${i === view}">${art}<span>${car.name}</span></button>`;
    }).join('');
    const on = list.children[view];
    list.scrollLeft = on.offsetLeft - (list.clientWidth - on.offsetWidth) / 2;
  }
  const spend = cost => {
    const save = getSave();
    if (save.cash < cost) { toast(`You need ${cost - save.cash} more cash`); sfx.error(); return false; }
    save.cash -= cost; sfx.buy(); return true;
  };
  const browse = d => { view = (view + d + GARAGE.length) % GARAGE.length; preview(view); render(); };
  $('#prevCar').onclick = () => browse(-1); $('#nextCar').onclick = () => browse(1);
  $('#carList').onclick = e => { const i = e.target.closest('[data-car]')?.dataset.car; if (i !== undefined) browse(i - view); };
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
        owned(save).push(view); save.car = view; persist(); sfx.buy(); toast('CHAMPION UNLOCKED · BOSS REWARD!'); render(); return;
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
  return { open() { view = getSave().car; preview(view); render(); }, refresh() { preview(view); render(); } };
}
