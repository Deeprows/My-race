// Minimal opening screen: no legacy 3D hero car or animated car showcase.
// The game module waits briefly, then reveals the menu after its normal assets load.
let done;
export const bootShown = new Promise(resolve => { done = resolve; });

function start() {
  const cover = document.querySelector('#boot-screen');
  if (!cover) return done();
  const bar = cover.querySelector('.boot-track i');
  const pct = cover.querySelector('.boot-foot b');
  let value = 4;
  const progress = () => {
    if (!cover.isConnected) return;
    value = Math.min(90, value + 14);
    if (bar) bar.style.transform = `scaleX(${value / 100})`;
    if (pct) pct.textContent = value + '%';
    if (value < 90) setTimeout(progress, 180);
  };
  progress();
  setTimeout(() => done(), 900);
}
try { start(); } catch { done(); }
