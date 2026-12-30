import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
// Kenney Car Kit + City Kit Industrial (CC0). Files live in public/models/ and public/models/ind/.
// Missing files are skipped; road vehicles always use imported GLB models.
const S = 1.7; // Kenney units -> metres for cars
const CARS = { sport: ['sedan-sports', 'hatchback-sports', 'race'], sedan: ['sedan', 'taxi'], suv: ['suv', 'suv-luxury', 'van'], bus: ['delivery', 'garbage-truck', 'firetruck'], truck: ['truck', 'truck-flat'] };
const PROPS = { 'building-a': 10, 'building-b': 10, 'building-c': 10, 'building-e': 10, 'building-f': 10, 'building-g': 10, 'building-l': 10, 'building-m': 10, 'apartment-block-01': 1, 'apartment-block-02': 1, 'street-light': 1, 'traffic-signal': 1, 'chimney-large': 10, 'water-tower': 10, 'shipping-container-a': 4, 'shipping-container-b': 4, windmill: 10 };
const FLIP = new URLSearchParams(location.search).has('flip'); // use if cars drive backwards
const loader = new GLTFLoader(), cars = {}, props = {}, roads = {};
const url = p => `${import.meta.env.BASE_URL}models/${p}.glb`;
const pending = {}, failed = new Set(); // one download per file, however many callers ask for it
const get = (store, key, path) => store[key] ? Promise.resolve() : (pending[path] ||= loader.loadAsync(url(path))
  .then(g => { store[key] = g.scene; failed.delete(key); })
  .catch(() => { delete pending[path]; failed.add(key); }));
// The player's car: public/models/hero.glb ("V12 Grand Coupe" by vinish.dev, CC BY 4.0). Its nose faces +z, the game drives toward -z.
const paints = new Map();
export function heroCar(color, key = 'hero') { // 'rival' is a lighter model for everyone else
  // A car that is still loading stays empty: no stand-in is ever shown first.
  if (!cars[key]) return failed.has(key) && key !== 'rival' ? heroCar(color, 'rival') : null;
  const size = new THREE.Box3().setFromObject(cars[key]).getSize(new THREE.Vector3()), scale = 4.6 / size.z;
  const { m, wrap } = normalise(cars[key], scale, FLIP ? 0 : Math.PI), wheels = [];
  m.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    if (/^paint_(?!black)/i.test(o.material.name)) {
      const id = key + color;
      if (!paints.has(id)) { // lacquered car paint: metallic base under a glossy clear coat
        const p = new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(p, o.material);
        p.defines = { STANDARD: '', PHYSICAL: '' };
        p.clearcoat = 1; p.clearcoatRoughness = 0.06; p.metalness = Math.max(p.metalness, 0.45); p.color.set(color); p.envMapIntensity = 1.6; p.roughness = Math.min(p.roughness, 0.25); paints.set(id, p); }
      o.material = paints.get(id);
    }
  });
  // each wheel spins inside its own pivot, because the right-hand wheels are stored turned round
  for (const name of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
    const w = m.getObjectByName(name); if (!w) continue;
    const pivot = new THREE.Group(); pivot.position.copy(w.position); w.position.set(0, 0, 0);
    w.parent.add(pivot); pivot.add(w);
    pivot.userData.r = 0.36 * scale; pivot.userData.dir = FLIP ? 1 : -1; wheels.push(pivot);
  }
  wrap.userData.wheels = wheels; return wrap;
}
export const loadModels = () => Promise.all([
  get(cars, 'hero', 'hero'), get(cars, 'rival', 'rival'),
  ...Object.values(CARS).flat().map(n => get(cars, n, n)),
  ...Object.keys(PROPS).map(n => get(props, n, 'ind/' + n)),
  ...['road-bend', 'road-straight', 'road-t-junction'].map(n => get(roads, n, 'road-pieces/' + n))
]);
function normalise(src, scale, rotY) {
  const m = src.clone(true), root = new THREE.Group(), box = new THREE.Box3(), wrap = new THREE.Group();
  m.rotation.y = rotY; root.add(m); root.scale.setScalar(scale); root.updateMatrixWorld(true); box.setFromObject(root);
  root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  wrap.add(root); wrap.userData.size = box.getSize(new THREE.Vector3()); return { m, wrap };
}
// Each garage sports car has its own body (public/models/garage/, by vinish.dev, CC BY 4.0).
// Champion keeps hero.glb. The SUVs and Volt use the built-in bodies.
export const CAR_MODELS = {
  Viper: 'sharp-yellow-wedge', Comet: 'pearl-electric-supercar', Blaze: 'orange-track-special',
  Nightfall: 'violet-bubble-supercar', 'Phantom GT': 'green-modern-classic', 'Apex X': 'flowing-red-supercar',
  'Fifties Roadster': 'fifties-sports-roadster', 'Luxury Convertible': 'modern-luxury-convertible',
  'Riviera Speedster': 'riviera-boat-tail-speedster', 'Electric Grand': 'electric-grand-roadster',
  'Modern Roadster': 'modern-sports-roadster', 'Track Barchetta': 'track-barchetta', 'Beach Speedster': 'beach-speedster'
};
// Loaded one at a time after the race assets, so these big files don't hold up the rest.
export const loadCar = name => CAR_MODELS[name] ? get(cars, CAR_MODELS[name], 'garage/' + CAR_MODELS[name]) : Promise.resolve();
const RIVAL_MODELS = Object.values(CAR_MODELS);
export function rivalCar(color, identity = 0) { const n = typeof identity === 'string' ? [...identity].reduce((a, c) => a + c.charCodeAt(0), 0) : Math.abs(Number(identity) || 0); const key = RIVAL_MODELS[n % RIVAL_MODELS.length]; return heroCar(color, key) || heroCar(color, 'rival'); }
export async function loadGarageCars(onLoad) {
  for (const n of Object.values(CAR_MODELS)) { if (cars[n]) continue; await get(cars, n, 'garage/' + n); if (cars[n]) onLoad(); }
}
export function modelCar(type, color) {
  if (type !== 'bus' && type !== 'truck') return heroCar(color, 'rival');
  const names = CARS[type].filter(n => cars[n]); if (!names.length) return null;
  const { m, wrap } = normalise(cars[names[Math.abs(color) % names.length]], S, FLIP ? 0 : Math.PI), wheels = [];
  m.traverse(o => {
    if (o.isMesh) o.castShadow = true;
    if (/^wheel-(front|back)-(left|right)$/.test(o.name)) { o.userData.r = 0.3 * S; o.userData.dir = FLIP ? 1 : -1; wheels.push(o); }
  });
  wrap.userData.wheels = wheels; wrap.userData.half = wrap.userData.size.z / 2; return wrap;
}
export const propList = () => Object.keys(props);
export const roadPieceList = () => Object.keys(roads);
export function modelRoadPiece(name) {
  if (!roads[name]) return null;
  const m = roads[name].clone(true);
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return m;
}
export function modelProp(name) {
  if (!props[name]) return null;
  const { m, wrap } = normalise(props[name], PROPS[name], Math.floor(Math.random() * 4) * (Math.PI / 2));
  m.traverse(o => { if (o.isMesh) o.castShadow = true; }); return wrap;
}
