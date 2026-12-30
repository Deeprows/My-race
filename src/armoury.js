import { toast } from './ad.js';
const $ = s => document.querySelector(s);
const ITEMS = {
  gun: { price:1200, label:'Twin-barrel blaster', note:'Blaster unlocked. Collect red ammo crates during races.' },
  extraAmmo: { price:2200, label:'Ammo pack', note:'You will start each race with 3 shots.' },
  nitroStart: { price:1800, label:'Nitro starter', note:'Your starting nitro reserve has increased.' },
  coinBonus: { price:3000, label:'Coin multiplier', note:'Race cash rewards are increased by 25%.' }
};
export function initArmoury({getSave,persist,onBack}) {
  function render() {
    const s=getSave(); $('#armCash').textContent='🪙 '+(s.cash||0).toLocaleString();
    document.querySelectorAll('[data-arm]').forEach(b=>{const k=b.dataset.arm;b.disabled=!!s[k];b.textContent=s[k]?'OWNED':'BUY · '+ITEMS[k].price.toLocaleString();});
  }
  $('#openArmoury').onclick=()=>{ $('#garage').hidden=true; $('#armoury').hidden=false; render(); };
  $('#armouryBack').onclick=onBack;
  $('#armoury').addEventListener('click',e=>{
    const key=e.target.closest('[data-arm]')?.dataset.arm, item=ITEMS[key]; if(!item)return;
    const s=getSave(); if(s[key])return;
    if((s.cash||0)<item.price){$('#armNote').textContent='Not enough coins. Earn more in races.';return;}
    s.cash-=item.price;s[key]=true;persist();render();$('#armNote').textContent=item.note;toast(item.label+' unlocked!');
  });
  return {render};
}
