import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILE } from './assets.js';

// Roadside dressing. Everything solid on a tile is merged into one vertex-coloured mesh (plus one glow mesh) to stay fast on phones.
const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const paintGeo = (g, hex) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
};
const ADS = [['TURBO COLA', '#d7263d'], ['APEX TYRES', '#1b4dd8'], ['NITRO FUEL', '#ff7a00'], ['SKYLINE HOTEL', '#6a2fb5'], ['RUSH ENERGY', '#0f8a5f'], ['MOTOR CITY', '#111827']];
const boardMats = new Map();
function board(text, bg, w, h) {
  let m = boardMats.get(text);
  if (!m) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 192); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(12, 12, 488, 168);
    g.fillStyle = '#fff'; g.font = 'italic 900 62px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 100, 450);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    boardMats.set(text, (m = new THREE.MeshBasicMaterial({ map })));
  }
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

export function decorate(tile, theme, i) {
  const parts = [], lights = [];
  const box = (w, h, d, c, x, y, z, list = parts) => list.push(paintGeo(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c));
  const cyl = (a, b, h, c, x, y, z, seg = 7) => parts.push(paintGeo(new THREE.CylinderGeometry(a, b, h, seg).translate(x, y, z), c));
  const ball = (r, c, x, y, z, list = parts, sy = 1) => list.push(paintGeo(new THREE.IcosahedronGeometry(r, 1).scale(1, sy, 1).translate(x, y, z), c));

  for (const s of [-1, 1]) {
    box(0.45, 0.08, TILE, 0xd8d4c8, s * 9.85, 0.04, 0); // kerb edge
    for (let z = -TILE / 2 + 2.5; z < TILE / 2; z += 5) box(0.46, 0.1, 2.5, 0xd23b2a, s * 9.85, 0.05, z); // red and white kerb
    for (let z = -TILE / 2 + 12.5; z < TILE / 2; z += 25) { // street lamps
      cyl(0.09, 0.15, 7, 0x3b424c, s * 11, 3.5, z);
      box(2, 0.1, 0.14, 0x3b424c, s * 10.1, 7, z);
      box(0.7, 0.16, 0.34, 0xfff0b8, s * 9.2, 6.9, z, lights);
    }
  }
  for (const s of [-1, 1]) for (let k = 0; k < 8; k++) {
    const z = -TILE / 2 + 6 + k * 12.5 + Math.random() * 4;
    if (theme === 'city') {
      if (k % 2) { // street tree in a planter
        box(1.4, 0.5, 1.4, 0x8a8278, s * 13, 0.25, z); cyl(0.14, 0.2, 2.4, 0x6b4a2b, s * 13, 1.6, z);
        ball(1.5, [0x3f8f3a, 0x55a33f, 0xd9779f][(Math.random() * 3) | 0], s * 13, 3.6, z);
      } else { // shopfront with awning and neon strip
        const c = [0xc0392b, 0x2471a3, 0xd68910, 0x1e8449][(Math.random() * 4) | 0];
        box(2.6, 3.4, 8, 0xcfc6b4, s * 17, 1.7, z); box(1.4, 0.18, 8.2, c, s * 15.2, 3, z);
        box(0.08, 1.6, 6.4, 0xffe2a0, s * 15.66, 1.5, z, lights); box(0.1, 0.22, 7, [0xff3d81, 0x35e0ff, 0xffd23f][k % 3], s * 15.6, 3.6, z, lights);
      }
    } else if (theme === 'industrial') {
      for (let f = 0; f < 4; f++) box(0.1, 1.8, 0.1, 0x59616b, s * 12.4, 0.9, z + f * 3); // fence
      box(0.08, 0.1, 12, 0x8a929c, s * 12.4, 1.7, z + 4.5);
      if (k % 3 === 0) { cyl(1.6, 1.6, 4, [0x2e86ab, 0xc0562b, 0x8d99a6][k % 3], s * 16, 2, z, 12); box(0.3, 0.3, 12, 0xd4a017, s * 13.8, 3.2, z); }
      else { box(2.4, 1.2, 1.6, 0xa9743a, s * 14, 0.6, z); box(1.4, 1, 1.4, 0xb98448, s * 14, 1.7, z); }
    } else if (k % 3 === 0) { // palm
      cyl(0.16, 0.3, 5.5, 0x8a6236, s * 12.2, 2.75, z);
      for (let f = 0; f < 7; f++) parts.push(paintGeo(new THREE.ConeGeometry(0.45, 3, 4).scale(1, 1, 0.25).translate(0, 1.5, 0).rotateZ(1.75).rotateY((f * Math.PI * 2) / 7).translate(s * 12.2, 5.6, z), 0x2f8a3a));
    } else if (k % 3 === 1) { // cactus
      const x = s * (11.8 + Math.random() * 1.5);
      cyl(0.28, 0.32, 2.6, 0x3d7a45, x, 1.3, z); box(1.3, 0.28, 0.28, 0x3d7a45, x, 1.4, z); cyl(0.18, 0.18, 1.1, 0x3d7a45, x - 0.6, 1.95, z); cyl(0.18, 0.18, 0.8, 0x3d7a45, x + 0.6, 1.8, z);
    } else ball(0.7, 0x9a8a3c, s * (11.5 + Math.random() * 2), 0.35, z, parts, 0.7); // dry shrub
  }
  if (theme === 'city') for (const s of [-1, 1]) box(5, 0.05, TILE, 0xa9a39a, s * 12.6, 0.03, 0); // pavement
  if (i % 2 === 0) { // roadside billboard, turned toward oncoming drivers
    const s = i % 4 ? 1 : -1, [text, bg] = ADS[(i / 2) % ADS.length], b = board(text, bg, 7, 2.6);
    b.position.set(s * 14, 5.2, 20); b.rotation.y = -s * 0.35; tile.add(b);
    for (const dx of [-2.5, 2.5]) box(0.18, 4, 0.18, 0x40464f, s * 14 + dx, 2, 19.7);
  }
  if (i % 5 === 2) { // overhead direction sign
    for (const x of [-10.6, 10.6]) box(0.35, 8, 0.35, 0x59616b, x, 4, -30);
    box(21.6, 0.35, 0.35, 0x59616b, 0, 8, -30);
    const sign = board(theme === 'city' ? '↑ DOWNTOWN' : theme === 'industrial' ? '↑ HARBOUR' : '↑ CANYON PASS', '#0b6b3a', 8, 2);
    sign.position.set(4.5, 6.8, -29.7); tile.add(sign);
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), solid); mesh.castShadow = mesh.receiveShadow = true; tile.add(mesh);
  if (lights.length) tile.add(new THREE.Mesh(mergeGeometries(lights), glow));
}
