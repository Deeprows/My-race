import { toast } from './ad.js';
const $ = s => document.querySelector(s);
const ITEMS = {
  gun: { price:1200, label:'Twin-barrel blaster', note:'Blaster unlocked. Collect red ammo crates during races.' },
  scatter: { price:2600, label:'Scatter cannon', note:'Scatter cannon unlocked. Switch weapons with ⇄ or Q.' },
  mine: { price:2000, label:'Road mines', note:'Mines unlocked. Switch weapons with ⇄ or Q.' },
  rocket: { price:4500, label:'Rocket launcher', note:'Rockets unlocked. Switch weapons with ⇄ or Q.' },
  emp: { price:3800, label:'EMP pulse', note:'EMP unlocked. Switch weapons with ⇄ or Q.' },
  extraAmmo: { price:2200, label:'Ammo pack', note:'You will start each race with 3 shots.' },
  nitroStart: { price:1800, label:'Nitro starter', note:'Your starting nitro reserve has increased.' },
  coinBonus: { price:3000, label:'GP multiplier', note:'Race cash rewards are increased by 25%.' }
};
export function initArmoury({getSave,persist,onBack}) {
  function render() {
    const s=getSave(), cash=s.cash||0, keys=Object.keys(ITEMS);
    $('#armCash').textContent='GP '+cash.toLocaleString()+' ＋';
    $('#armOwned').textContent=keys.filter(k=>s[k]).length+' of '+keys.length+' owned';
    document.querySelectorAll('[data-arm]').forEach(b=>{
      const k=b.dataset.arm, owned=!!s[k], price=ITEMS[k].price, card=b.closest('.arm-item');
      b.disabled=owned; b.classList.toggle('short',!owned&&cash<price);
      b.textContent=owned?'✓ Owned':'Buy · GP '+price.toLocaleString();
      card.classList.toggle('owned',owned);
      card.querySelector('.arm-meter i').style.width=(owned?100:Math.min(100,cash/price*100))+'%';
    });
  }
  const show=tab=>{
    document.querySelectorAll('.arm-item').forEach(c=>c.hidden=c.dataset.tab!==tab);
    document.querySelectorAll('[data-show]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.show===tab));
    $('#armoury .arm-grid').style.setProperty('--cols',tab==='weapons'?5:3);
  };
  document.querySelectorAll('[data-show]').forEach(b=>b.onclick=()=>show(b.dataset.show));
  show('weapons');
  const say=t=>{ $('#armNote').textContent=t; };
  const hint=()=>say(['gun','scatter','mine','rocket','emp'].some(k=>getSave()[k])?'Red crates on the road refill your ammo.':'Buy a weapon first. The ammo pack needs one to work.');
  $('#openArmoury').onclick=()=>{ $('#garage').hidden=true; $('#armoury').hidden=false; render(); hint(); };
  $('#armouryBack').onclick=onBack;
  $('#armoury').addEventListener('click',e=>{
    const key=e.target.closest('[data-arm]')?.dataset.arm, item=ITEMS[key]; if(!item)return;
    const s=getSave(); if(s[key])return;
    if((s.cash||0)<item.price){say('You need '+(item.price-(s.cash||0)).toLocaleString()+' more GP. Race, or tap your balance to open the Store.');return;}
    s.cash-=item.price;s[key]=true;persist();render();say(item.note);toast(item.label+' unlocked!');
  });
  return {render};
}
