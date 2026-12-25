// name, scene, weather, rival speed, coins needed for the second star
const STAGES = [
  ['Harbour Start', 'coast', 'clear', 0.82, 10], ['Dune Run', 'desert', 'clear', 0.88, 15],
  ['Downtown', 'city', 'clear', 0.94, 18], ['Factory Mile', 'industrial', 'fog', 0.98, 20],
  ['Wet Coast', 'coast', 'rain', 1.02, 22], ['Sandstorm Pass', 'desert', 'fog', 1.07, 25],
  ['Neon Rain', 'city', 'rain', 1.12, 28], ['Grand Final', 'industrial', 'clear', 1.18, 30]
];
const bits = n => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
export function makeCareerMap({ getSave, persist, start }) {
  const view = document.createElement('div'); view.className = 'ov'; view.hidden = true; view.id = 'careerMapView';
  document.body.appendChild(view);
  const pointsFor = place => [0,25,18,15,12,10,8,6,4,2,1,0][Math.max(1, Math.min(11, place))] || 0;
  const open = () => {
    const data = getSave(), stars = (data.stars ||= {}), champ = (data.championship ||= { stages: {}, trophyClaimed: false });
    const total = Object.values(champ.stages).reduce((a,b) => a + b, 0), played = Object.keys(champ.stages).length;
    const rank = total >= 140 ? 'ELITE' : total >= 90 ? 'PRO' : total >= 45 ? 'RISING' : 'ROOKIE';
    const podiums = Object.values(champ.stages).filter(points => points >= 15).length;
    const claims = champ.sponsorClaims ||= [];
    const contract = podiums >= 6 ? 2 : podiums >= 3 ? 1 : 0;
    view.innerHTML = `<div class="panel"><div class="cm-head"><button class="sec" data-back>‹ Back</button><h2>Career map</h2><small>Stars: top 3, collect coins, no crashes</small></div><div class="cm-champ"><div><b>🏆 CAREER CHAMPIONSHIP</b><small>${rank} · ${played}/${STAGES.length} rounds completed</small></div><strong>${total} PTS</strong></div><div class="cm-sponsor"><div><b>✦ SPONSOR CONTRACT</b><small>${podiums}/3 podium finishes · ${claims.includes(1) ? 'First contract claimed' : 'Reward: 1,200 cash'}</small></div><strong>${podiums >= 3 ? '✓' : Math.min(podiums,3)+'/3'}</strong></div><div class="cm-sponsor"><div><b>★ ELITE SPONSOR</b><small>${podiums}/6 podium finishes · ${claims.includes(2) ? 'Reward claimed' : 'Reward: 2,500 cash'}</small></div><strong>${podiums >= 6 ? '✓' : Math.min(podiums,6)+'/6'}</strong></div><div class="cm-grid">`${STAGES.map(([name, , weather, , need], i) => {
      const locked = i > 0 && !stars[i - 1], n = bits(stars[i] || 0);
      return `<button class="sec" data-i="${i}" ${locked ? 'disabled' : ''}><em>${locked ? '🔒' : i + 1}</em><b>${name}</b><small>${weather}, ${need} coins</small><span>${'★'.repeat(n)}${'☆'.repeat(3 - n)}</span></button>`;
    }).join('')}</div></div>`;
    view.hidden = false; document.querySelector('#menu').hidden = document.querySelector('#chip').hidden = true;
  };
  view.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    view.hidden = true;
    if (b.dataset.i === undefined) document.querySelector('#menu').hidden = document.querySelector('#chip').hidden = false; else start(+b.dataset.i, STAGES[b.dataset.i]);
  };
  // Stars count only on a top-3 finish; each new star pays 100 cash.
  const result = (i, done, place, coins, crashes) => {
    if (!done) return `\n${STAGES[i][0]}: finish the race to earn championship points`;
    const save = getSave(), champ = (save.championship ||= { stages: {}, trophyClaimed: false });
    const earned = pointsFor(place), previous = champ.stages[i] || 0;
    if (earned > previous) champ.stages[i] = earned;
    const total = Object.values(champ.stages).reduce((a,b) => a + b, 0);
    let championshipPrize = '';
    const podiums = Object.values(champ.stages).filter(points => points >= 15).length;
    champ.sponsorClaims ||= [];
    if (podiums >= 3 && !champ.sponsorClaims.includes(1)) { champ.sponsorClaims.push(1); save.cash += 1200; championshipPrize += '\n✦ Sponsor contract completed! +1,200 cash.'; }
    if (podiums >= 6 && !champ.sponsorClaims.includes(2)) { champ.sponsorClaims.push(2); save.cash += 2500; championshipPrize += '\n★ Elite sponsor completed! +2,500 cash.'; }
    if (Object.keys(champ.stages).length === STAGES.length && !champ.trophyClaimed) {
      champ.trophyClaimed = true; save.cash += 2500;
      championshipPrize = '\n🏆 CAREER CHAMPION! Season trophy and 2,500 bonus cash unlocked!';
    }
    if (place > 3) { persist(); return `${STAGES[i][0]}: +${earned} championship points · Total ${total} pts` + championshipPrize; }
    const stars = (save.stars ||= {}), got = 1 | (coins >= STAGES[i][4] ? 2 : 0) | (crashes === 0 ? 4 : 0);
    const gained = bits(got & ~(stars[i] || 0)); stars[i] = (stars[i] || 0) | got; save.cash += gained * 100;
    let prize = '';
    const owned = (save.owned ||= [...new Set([0, save.car])]);
    if (i === STAGES.length - 1 && place === 1 && !owned.includes(4)) { owned.push(4); prize = '\n🏆 Champion car unlocked! Pick it in the Garage.'; }
    persist();
    return prize + championshipPrize + `\n${STAGES[i][0]}: +${earned} championship points · Total ${total} pts · ${'★'.repeat(bits(got))}${gained ? `  +${gained * 100} cash` : ''}`;
  };
  return { open, result };
}
