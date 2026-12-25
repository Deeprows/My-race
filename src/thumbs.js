// Small pictures of each car for the garage line-up, rendered once from the in-game models.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeCar } from './assets.js';

const cache = new Map();
let renderer, scene, camera;

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(192, 108);
  renderer.toneMapping = THREE.NeutralToneMapping;
  scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-4, 6, -3); scene.add(sun);
  camera = new THREE.PerspectiveCamera(26, 16 / 9, 0.1, 100);
  camera.position.set(-9, 3.6, -7.5); camera.lookAt(0, 0.6, 0);
}

export function carThumb(car, color) {
  const key = car.name + color;
  if (cache.has(key)) return cache.get(key);
  try {
    if (!renderer) setup();
    const mesh = makeCar(color, true, car.type, true, car.name);
    mesh.userData.fl?.forEach(f => (f.visible = false)); // no exhaust flames on a parked car
    scene.add(mesh); renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL();
    scene.remove(mesh); cache.set(key, url);
    return url;
  } catch { return ''; } // no spare WebGL context: the garage shows a paint chip instead
}
export const clearThumbs = () => cache.clear(); // call when the detailed models arrive
