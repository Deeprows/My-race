// Opening page: a still picture of the real 3D cars and true loading progress.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

let done;
// Resolves once the picture has been on screen long enough to be seen.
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
  let saved; try { saved = localStorage.getItem('hr_still'); } catch {}
  // A photo in public/loading.jpg wins. Otherwise one still of the real 3D cars is made once and reused.
  if (saved || new URLSearchParams(location.search).has('tv')) return done();
  still(cover).catch(() => {}).finally(() => setTimeout(done, 1200));
}

async function still(cover) {
  const loader = new GLTFLoader(), cars = await Promise.all(['flowing-red-supercar', 'orange-track-special', 'sharp-yellow-wedge']
    .map(n => loader.loadAsync(`${import.meta.env.BASE_URL}models/garage/${n}.glb`)));
  const w = Math.max(innerWidth, innerHeight), h = Math.min(innerWidth, innerHeight), ratio = Math.min(devicePixelRatio || 1, 1.5);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 300), pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.background = new THREE.Color(0x1a1428); scene.fog = new THREE.Fog(0x1a1428, 18, 90);
  const sun = new THREE.DirectionalLight(0xffd2a0, 3); sun.position.set(-6, 10, 5); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); scene.add(sun);
  const box = (sx, sz, x, y, z, color, rough = 0.6) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.02, sz), new THREE.MeshStandardMaterial({ color, roughness: rough }));
    m.position.set(x, y, z); m.receiveShadow = true; scene.add(m);
  };
  box(16, 200, 0, -0.02, -60, 0x23252b, 0.38); // asphalt
  for (const x of [-7.6, 7.6]) box(0.18, 200, x, 0, -60, 0xffffff);
  for (const x of [-2.6, 2.6]) for (let z = 10; z > -110; z -= 7) box(0.14, 3, x, 0, z, 0xdddddd);
  cars.forEach(({ scene: m }, i) => {
    const b = new THREE.Box3().setFromObject(m), size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
    const s = 4.4 / Math.max(size.x, size.z), car = new THREE.Group();
    m.position.set(-mid.x, -b.min.y, -mid.z).multiplyScalar(s); m.scale.multiplyScalar(s); car.add(m);
    car.position.set([0.4, -3.9, 4][i], 0, [1, -4, -8][i]); car.rotation.y = -0.45;
    car.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(car);
  });
  camera.position.set(-5.5, 2.5, 10); camera.lookAt(0, 0.6, -2);
  camera.setViewOffset(w, h, -w * 0.14, 0, w, h); // leave room for the title
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/jpeg', 0.85);
  pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss();
  Object.assign(cover.style, { backgroundImage: `url(${url})`, backgroundSize: 'cover', backgroundPosition: 'center' });
  try { localStorage.setItem('hr_still', url); } catch {}
}

try { start(); } catch { done(); } // no WebGL: keep the plain animated background
