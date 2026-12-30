// Opening page: a real GLB supercar and true loading progress.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let done;
// Resolves once the car has been on screen long enough to be seen.
export const bootShown = new Promise(r => { done = r; });
setTimeout(() => done(), 8000); // never hold the game up for longer than this

function start() {
  const cover = document.querySelector('#boot-screen');
  if (!cover) return done();
  const bar = cover.querySelector('.boot-track i'), pct = cover.querySelector('.boot-foot b');
  let top = 4;
  THREE.DefaultLoadingManager.onProgress = (_, loaded, total) => {
    if (!cover.isConnected) return;
    top = Math.max(top, Math.round(loaded / total * 95)); // never runs backwards
    bar.style.transform = `scaleX(${top / 100})`; pct.textContent = top + '%';
  };
  if (cover.classList.contains('quick')) return done();
  // The receiver already needs the game renderer. Avoid a second WebGL context on TV screens.
  if (new URLSearchParams(location.search).has('tv')) return done();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  cover.querySelector('canvas').replaceWith(canvas);
  const reveal3d = () => cover.classList.add('hero'); // fade the 2D race once the 3D car is ready

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100), car = new THREE.Group();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  for (const [color, x, z] of [[0xff1f3d, -5, -3], [0x3ee6ff, 5, -3], [0xfff0dd, 1, 6]]) {
    const light = new THREE.DirectionalLight(color, 2.5); light.position.set(x, 3, z); scene.add(light);
  }
  scene.add(car);

  let t0;
  new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/garage/flowing-red-supercar.glb`).then(({ scene: m }) => {
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const s = 4.6 / Math.max(size.x, size.z);
    m.position.set(-mid.x, -box.min.y, -mid.z).multiplyScalar(s); m.scale.multiplyScalar(s);
    car.add(m); t0 = performance.now(); reveal3d();
    setTimeout(done, 2400);
  }).catch(() => done());

  renderer.setAnimationLoop(now => {
    if (!cover.isConnected) { renderer.setAnimationLoop(null); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss(); return; }
    const w = cover.clientWidth, h = cover.clientHeight, tan = Math.tan(THREE.MathUtils.degToRad(16));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const wide = w > h;
    camera.setViewOffset(w, h, wide ? -w * 0.2 : 0, wide ? -h * 0.04 : -h * 0.08, w, h); // beside the title when wide, below it when tall
    const d = Math.max((wide ? 4.6 : 2.9) / (tan * camera.aspect), 2.3 / tan);
    camera.position.set(0, d * 0.22, d); camera.lookAt(0, 0.7, 0);
    if (t0 !== undefined) {
      const t = Math.max(0, (now - t0) / 1000), k = 1 - Math.pow(1 - Math.min(t / 1.4, 1), 3);
      car.position.z = -30 * (1 - k); // charges in from the horizon
      car.rotation.y = -1.9 * (1 - k) - 0.6 + Math.sin(t * 0.9) * 0.12; // then drifts to a front three-quarter pose
    }
    renderer.render(scene, camera);
  });
}
try { start(); } catch { done(); } // no WebGL: keep the plain animated background
