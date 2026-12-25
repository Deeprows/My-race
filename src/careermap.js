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
  // where each stop sits on the road, in % of the map
  const SPOTS = [[11, 27], [35, 17], [60, 29], [84, 19], [85, 72], [61, 82], [36, 70], [12, 80]];
  const ROAD = 'M2 34C6 28 8 27 11 27S27 17 35 17S51 29 60 29S76 19 84 19C101 19 101 72 85 72S70 82 61 82S45 70 36 70S20 80 12 80';
  let picked = 0;
  const unlocked = (stars, i) => i === 0 || !!stars[i - 1];
  const starRow = n => [0, 1, 2].map(j => `<i class="${j < n ? 'on' : ''}">★</i>`).join('');
  function render() {
    const data = getSave(), stars = (data.stars ||= {}), champ = (data.championship ||= { stages: {}, trophyClaimed: false });
    const total = Object.values(champ.stages).reduce((a,b) => a + b, 0), played = Object.keys(champ.stages).length;
    const rank = total >= 140 ? 'Elite' : total >= 90 ? 'Pro' : total >= 45 ? 'Rising' : 'Rookie';
    const podiums = Object.values(champ.stages).filter(points => points >= 15).length;
    const claims = champ.sponsorClaims ||= [];
    const [name, scene, weather, , need] = STAGES[picked], got = stars[picked] || 0, open = unlocked(stars, picked);
    const sponsor = (title, goal, id, cash) => `<div class="cm-goal"><span>${title}<small>${claims.includes(id) ? 'Paid out' : `${cash} cash`}</small></span><b>${Math.min(podiums, goal)}/${goal}</b><i><u style="width:${Math.min(100, podiums / goal * 100)}%"></u></i></div>`;
    const goal = (bit, text) => `<li class="${got & bit ? 'on' : ''}">${text}</li>`;
    view.innerHTML = `<header class="bar"><button class="back" data-back>Back</button><h2>Career map</h2><span class="cm-points"><b>${total}</b> points, ${rank}</span></header>
      <aside class="cm-side"><p>${played} of ${STAGES.length} rounds raced</p>${sponsor('Sponsor podiums', 3, 1, '1,200')}${sponsor('Elite podiums', 6, 2, '2,500')}</aside>
      <div class="cm-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="edge" d="${ROAD}"/><path class="tar" d="${ROAD}"/><path class="line" d="${ROAD}"/></svg>${STAGES.map(([label], i) => `<button class="cm-stop ${unlocked(stars, i) ? '' : 'locked'} ${stars[i] ? 'done' : ''}" style="left:${SPOTS[i][0]}%;top:${SPOTS[i][1]}%" data-i="${i}" aria-pressed="${i === picked}"><em>${i + 1}</em><span>${label}</span><small>${unlocked(stars, i) ? starRow(bits(stars[i] || 0)) : 'Locked'}</small></button>`).join('')}</div>
      <footer class="cm-brief"><div><h3>${name}</h3><p>${scene[0].toUpperCase() + scene.slice(1)}, ${weather} weather</p></div>
        <ul>${goal(1, 'Finish top 3')}${goal(2, `Collect ${need} coins`)}${goal(4, 'No crashes')}</ul>
        <button data-go ${open ? '' : 'disabled'}>${open ? 'Race' : `Finish round ${picked} in the top 3`}</button></footer>`;
  }
  const home = show => { document.querySelector('#menu').hidden = document.querySelector('#chip').hidden = !show; };
  const open = () => {
    const stars = getSave().stars || {};
    picked = STAGES.findIndex((_, i) => !stars[i]); if (picked < 0) picked = STAGES.length - 1; // the next round to beat
    render(); view.hidden = false; home(false);
  };
  view.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.i !== undefined) { picked = +b.dataset.i; render(); view.querySelector(`[data-i="${picked}"]`).focus(); return; }
    view.hidden = true;
    if (b.hasAttribute('data-go')) start(picked, STAGES[picked]); else home(true);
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
