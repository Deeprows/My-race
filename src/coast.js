import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILE } from './assets.js';

// Coast speedway: barrier blocks, catch fence, palms, grandstands, snowy mountains and a blue sky.
const canvasTex = (n, draw, rx, ry) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const grassMat = new THREE.MeshStandardMaterial({ roughness: 1, map: canvasTex(128, g => { g.fillStyle = '#4f9a2c'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.5 ? '#63b536' : '#3d8023'; g.fillRect(Math.random() * 128, Math.random() * 128, 1, 3); } }, 220, 25) });
const fenceMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, map: canvasTex(64, g => { g.strokeStyle = 'rgba(205,215,225,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); }, 160, 3) });
const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
const color = (g, hex) => { if (g.index) g = g.toNonIndexed(); const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

export function dressCoast(tile, i) {
  const parts = [], box = (w, h, d, c, x, y, z) => parts.push(color(new THREE.BoxGeometry(w, h, d, 1, 1, d > 8 ? Math.ceil(d / 4) : 1).translate(x, y, z), c));
  // Repeated centre-line arrows make the forward racing direction unmistakable.
  const arrowMat = new THREE.MeshBasicMaterial({ color: 0xf7f9fc, transparent: true, opacity: 0.82, depthWrite: false });
  for (let z = -TILE / 2 + 5; z < TILE / 2; z += 12) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 3.1); shape.lineTo(-0.95, 1.35); shape.lineTo(-0.32, 1.35);
    shape.lineTo(-0.32, -1.5); shape.lineTo(0.32, -1.5); shape.lineTo(0.32, 1.35);
    shape.lineTo(0.95, 1.35); shape.closePath();
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape), arrowMat);
    arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 0.035, z); tile.add(arrow);
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 25; k++) { const z = -TILE / 2 + 2 + k * 4, c = k % 2 ? 0xf4f4f0 : 0xd8251c; box(0.55, 0.85, 3.9, c, s * 10.45, 0.43, z); box(0.3, 0.2, 3.9, c, s * 10.45, 0.95, z); }
    for (let z = -TILE / 2; z < TILE / 2; z += 5) box(0.1, 3.2, 0.1, 0x8d99a6, s * 11.1, 1.6, z);
    box(0.08, 0.08, TILE, 0x8d99a6, s * 11.1, 3.2, 0);
    const fence = new THREE.Mesh(new THREE.PlaneGeometry(TILE, 2.2, 25, 1).rotateY(Math.PI / 2), fenceMat); fence.position.set(s * 11.1, 2.05, 0); tile.add(fence);
    for (let k = 0; k < 5; k++) { // palms
      const x = s * (13 + Math.random() * 5), z = -TILE / 2 + k * 20 + Math.random() * 8, h = 5.5 + Math.random() * 2.5;
      parts.push(color(new THREE.CylinderGeometry(0.16, 0.3, h, 7).translate(x, h / 2, z), 0x8a6236));
      for (let f = 0; f < 9; f++) parts.push(color(new THREE.ConeGeometry(0.6, 3.4, 4).scale(1, 1, 0.18).translate(0, 1.7, 0).rotateZ(1.5 + (f % 3) * 0.3).rotateY((f * Math.PI * 2) / 9).translate(x, h, z), f % 2 ? 0x2c9a3c : 0x1f7a30));
    }
    if (i % 5 === 1) for (let r = 0; r < 6; r++) { // grandstand with crowd
      box(1.6, 0.8, 34, 0xaeb6c0, s * (22 + r * 1.6), 0.4 + r * 0.8, 0);
      for (let z = -16; z < 16; z += 0.9) box(0.5, 0.6, 0.5, [0xe63946, 0xffd166, 0x1d7df2, 0xffffff][(Math.random() * 4) | 0], s * (22 + r * 1.6), 1.1 + r * 0.8, z);
    }
  }
  const m = new THREE.Mesh(mergeGeometries(parts), solid); m.castShadow = m.receiveShadow = true; tile.add(m);
}

export function makeSky() {
  return new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color(0x1565d8) }, low: { value: new THREE.Color(0xbfe4ff) } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top, low; varying vec3 d;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.),f.x), f.y); }
      void main(){ vec3 c = mix(low, top, smoothstep(0., .4, d.y)); vec2 p = d.xz/(d.y+.12)*1.6;
        float k = n(p)*.6 + n(p*2.7)*.3 + n(p*6.)*.1;
        gl_FragColor = vec4(mix(c, vec3(1.), smoothstep(.52,.8,k)*smoothstep(.03,.2,d.y)), 1.);
        #include <colorspace_fragment>
      }`
  }));
}

export function makeMountains() {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2, h = 90 + Math.random() * 130, r = h * (1.1 + Math.random() * 0.5);
    const geo = new THREE.ConeGeometry(r, h, 11, 8).toNonIndexed(), p = geo.attributes.position, col = [], c = new THREE.Color();
    for (let v = 0; v < p.count; v++) {
      const y = p.getY(v) / h + 0.5, j = Math.sin(p.getX(v) * 0.13) * Math.cos(p.getZ(v) * 0.11);
      if (y > 0.02 && y < 0.97) p.setY(v, p.getY(v) + j * h * 0.07);
      c.set(y + j * 0.14 > 0.62 ? 0xf2f8ff : y > 0.28 ? 0x5578a8 : 0x3f6f78); col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, mat); m.position.set(Math.cos(a) * 1100, h / 2 - 8, Math.sin(a) * 1100); g.add(m);
  }
  return g;
}
