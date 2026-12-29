import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILE } from './assets.js';
// Broadleaf trees: branching trunks with crowns made of many small leaf sprays.
const c = document.createElement('canvas'); c.width = c.height = 128;
const g = c.getContext('2d');
for (let i = 0; i < 90; i++) {
  const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * 52;
  g.fillStyle = `hsl(${85 + Math.random() * 35},${45 + Math.random() * 20}%,${20 + Math.random() * 25}%)`;
  g.beginPath(); g.ellipse(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 11, 5, Math.random() * 6.3, 0, 6.3); g.fill();
}
const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
const leafMat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
const barkMat = new THREE.MeshStandardMaterial({ color: 0x5d4330, roughness: 1 });
const trunk = mergeGeometries([
  new THREE.CylinderGeometry(0.14, 0.3, 3.4, 8).translate(0, 1.7, 0),
  ...[0, 2.1, 4.2].map(a => new THREE.CylinderGeometry(0.05, 0.11, 2, 6).translate(0, 1, 0).rotateZ(0.7).rotateY(a).translate(0, 2.8, 0))
]);
const card = new THREE.PlaneGeometry(1.4, 1.4);
export function addTrees(tile, theme) {
  if (theme === 'desert') return;
  const per = 4, leaves = 70, o = new THREE.Object3D(), tint = new THREE.Color();
  const t = new THREE.InstancedMesh(trunk, barkMat, per * 2), l = new THREE.InstancedMesh(card, leafMat, per * 2 * leaves);
  const x0 = theme === 'coast' ? 15 : theme === 'city' ? 13 : 13.8;
  let n = 0;
  for (const s of [-1, 1]) for (let j = 0; j < per; j++, n++) {
    const x = s * (x0 + Math.random() * (theme === 'coast' ? 5 : 0.6)), z = -TILE / 2 + (j + 0.5) * (TILE / per) + Math.random() * 6, size = 0.85 + Math.random() * 0.4;
    o.position.set(x, 0, z); o.rotation.set(0, Math.random() * 6.3, 0); o.scale.setScalar(size); o.updateMatrix(); t.setMatrixAt(n, o.matrix);
    for (let i = 0; i < leaves; i++) {
      const k = i * per * 2 + n; // interleaved, so drawing fewer leaves thins every tree evenly
      const a = Math.random() * 6.3, y = Math.random() * 2 - 1, r = Math.cbrt(Math.random()) * Math.sqrt(1 - y * y);
      o.position.set(x + Math.cos(a) * r * 2.2 * size, (4.5 + y * 1.7) * size, z + Math.sin(a) * r * 2.2 * size);
      o.rotation.set(Math.random() * 3, Math.random() * 6.3, Math.random() * 3); o.updateMatrix(); l.setMatrixAt(k, o.matrix);
      l.setColorAt(k, tint.setScalar(0.75 + (y + 1) * 0.25)); // darker underneath
    }
  }
  t.castShadow = l.castShadow = true; tile.add(t, l);
}
