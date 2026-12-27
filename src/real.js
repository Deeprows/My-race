import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { makeSky } from './coast.js';

// Reflections taken from the game's own sky, plus bright strips that give car paint its highlights.
export function skyReflections(renderer) {
  const s = new THREE.Scene(); s.add(makeSky());
  const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x343a42 })); ground.position.y = -3; s.add(ground);
  for (const x of [-9, 0, 9]) { const l = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3) })); l.position.set(x, 12, 0); s.add(l); }
  return new THREE.PMREMGenerator(renderer).fromScene(s, 0, 0.1, 2500).texture;
}
export function makeComposer(renderer, scene, camera, w, h, tier = 'high') {
  // Keep the full visual pipeline on every device; scale its render cost to the detected GPU.
  const ratio = tier === 'low' ? 0.85 : tier === 'medium' ? 1.1 : Math.min(devicePixelRatio || 1, 1.5);
  const samples = tier === 'low' ? 0 : tier === 'medium' ? 2 : 4;
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)), { type: THREE.HalfFloatType, samples }));
  c.setPixelRatio(ratio); c.setSize(w, h);
  c.addPass(new RenderPass(scene, camera)); c.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.3, 0.45, 1.1)); c.addPass(new OutputPass());
  return c;
}

// Real photographed skies (ambientCG, CC0) used as backdrop and as reflections. A missing file keeps the drawn sky.
export const skies = {};
export function loadSkies(renderer, onLoad) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  for (const name of ['coast', 'city', 'industrial']) new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}sky/${name}.jpg`, t => {
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    skies[name] = { photo: t, env: pmrem.fromEquirectangular(t).texture }; onLoad(name);
  });
}
