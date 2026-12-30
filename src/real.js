import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { makeSky } from './coast.js';

// Film-style finish: speed blur at the edges, sharper detail, richer colour and a soft vignette.
const GRADE = {
  uniforms: { tDiffuse: { value: null }, speed: { value: 0 }, texel: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float speed; uniform vec2 texel; varying vec2 vUv;
    void main(){
      vec2 d = vUv - vec2(0.5, 0.55); float edge = smoothstep(0.12, 0.6, length(d));
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 near = (texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb
        + texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb) * 0.25;
      c += (c - near) * 0.35;
      float k = speed * edge * 0.045;
      if (k > 0.001) { vec3 sum = c; for (int i = 1; i < 7; i++) sum += texture2D(tDiffuse, vUv - d * k * float(i) / 6.0).rgb; c = sum / 7.0; }
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.14);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
      c *= 1.0 - 0.3 * smoothstep(0.35, 0.8, length(d));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`
};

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
  c.addPass(new RenderPass(scene, camera)); c.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.55, 0.95)); c.addPass(new OutputPass());
  c.grade = new ShaderPass(GRADE); c.addPass(c.grade);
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
