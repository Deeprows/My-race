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
  const open = () => {
    const stars = (getSave().stars ||= {});
    view.innerHTML = `<div class="panel"><div class="cm-head"><button class="sec" data-back>‹ Back</button><h2>Career map</h2><small>Stars: top 3, collect coins, no crashes</small></div><div class="cm-grid">${STAGES.map(([name, , weather, , need], i) => {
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
    if (!done || place > 3) return `\n${STAGES[i][0]}: finish top 3 to earn stars`;
    const save = getSave(), stars = (save.stars ||= {}), got = 1 | (coins >= STAGES[i][4] ? 2 : 0) | (crashes === 0 ? 4 : 0);
    const gained = bits(got & ~(stars[i] || 0)); stars[i] = (stars[i] || 0) | got; save.cash += gained * 100;
    let prize = '';
    const owned = (save.owned ||= [...new Set([0, save.car])]);
    if (i === STAGES.length - 1 && place === 1 && !owned.includes(4)) { owned.push(4); prize = '\n🏆 Champion car unlocked! Pick it in the Garage.'; }
    persist();
    return prize + `\n${STAGES[i][0]}: ${'★'.repeat(bits(got))}${gained ? `  +${gained * 100} cash` : ''}`;
  };
  return { open, result };
}
