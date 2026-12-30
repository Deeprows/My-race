// Opening page: loading.jpg (see index.html) with true loading progress.
import * as THREE from 'three';

let done;
// Resolves once the opening page has been on screen long enough to be seen.
export const bootShown = new Promise(r => { done = r; });

const cover = document.querySelector('#boot-screen');
if (!cover) done();
else {
  const bar = cover.querySelector('.boot-track i'), pct = cover.querySelector('.boot-foot b');
  let top = 4;
  THREE.DefaultLoadingManager.onProgress = (_, loaded, total) => {
    if (!cover.isConnected) return;
    top = Math.max(top, Math.round(loaded / total * 95)); // never runs backwards
    bar.style.transform = `scaleX(${top / 100})`; pct.textContent = top + '%';
  };
  setTimeout(done, cover.classList.contains('quick') ? 0 : 2000);
}
