import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TILE } from './assets.js';
// Roadside flower beds: cupped five-petal heads on leafy stems, instanced to stay fast on phones.
const tint = (g, hex) => { const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const petals = mergeGeometries(Array.from({ length: 5 }, (_, i) => new THREE.CircleGeometry(0.1, 7).scale(0.7, 1, 1).translate(0, 0.1, 0).rotateX(-1.2).rotateY((i * Math.PI * 2) / 5).translate(0, 0.5, 0)));
const stem = mergeGeometries([
  tint(new THREE.CylinderGeometry(0.012, 0.018, 0.5, 4).translate(0, 0.25, 0), 0x3f7d2c),
  tint(new THREE.SphereGeometry(0.045, 6, 4).translate(0, 0.53, 0), 0xf5b700),
  ...[-1, 1].map(s => tint(new THREE.SphereGeometry(0.1, 6, 4).scale(1, 0.2, 0.45).rotateZ(s * 0.5).translate(s * 0.09, 0.2, 0), 0x4c9433))
]);
const petalMat = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
const stemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const COLOURS = [0xe63950, 0xff7eb6, 0xffd23f, 0xffffff, 0x9b5de5, 0xff7b00].map(c => new THREE.Color(c));
export function addFlowers(tile, theme) {
  const beds = 7, per = 16, n = beds * per * 2, o = new THREE.Object3D();
  const a = new THREE.InstancedMesh(petals, petalMat, n), b = new THREE.InstancedMesh(stem, stemMat, n);
  let k = 0;
  for (const s of [-1, 1]) for (let j = 0; j < beds; j++) {
    const z = -TILE / 2 + ((j + Math.random() * 0.5) * TILE) / beds, colour = COLOURS[(Math.random() * COLOURS.length) | 0];
    for (let f = 0; f < per; f++, k++) {
      o.position.set(s * ((theme === 'coast' ? 11.4 : 11) + Math.random() * 1.1), 0, z + Math.random() * 4);
      o.rotation.y = Math.random() * 6.3; o.scale.setScalar(0.9 + Math.random() * 0.8); o.updateMatrix();
      a.setMatrixAt(k, o.matrix); b.setMatrixAt(k, o.matrix); a.setColorAt(k, colour);
    }
  }
  tile.add(a, b);
}
