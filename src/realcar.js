import * as THREE from 'three';
// Procedural glossy sports car. Front faces -z, rear faces +z, sized in metres.
const std = o => new THREE.MeshStandardMaterial(o);
const black = std({ color: 0x0b0b0d, roughness: 0.55, metalness: 0.3 });
const rubber = std({ color: 0x111113, roughness: 0.95 });
const chrome = std({ color: 0xdfe3e8, roughness: 0.18, metalness: 1 });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x0c1622, roughness: 0.04, metalness: 0.6, clearcoat: 1 });
const tail = std({ color: 0x550000, emissive: 0xff1a10, emissiveIntensity: 2.5 });
const head = std({ color: 0xffffff, emissive: 0xfff3d0, emissiveIntensity: 1.5 });
const plate = std({ color: 0xf2f2f2, roughness: 0.5 });
const paints = {};
const paint = c => paints[c] ||= new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.04 });

// Smooth shell through cross-sections [z, halfWidth, bottom, top]
function loft(st, N = 32) {
  const pos = [], idx = [], p = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  const ring = ([z, w, b, t]) => Array.from({ length: N }, (_, k) => {
    const a = (k / N) * Math.PI * 2, s = Math.sin(a);
    return [w * p(Math.cos(a), 0.35) * (s > 0 ? 1 - 0.12 * s * s : 1), (b + t) / 2 + ((t - b) / 2) * p(s, 0.55), z];
  });
  st.forEach(s => ring(s).forEach(v => pos.push(...v)));
  for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < N; k++) {
    const a = i * N + k, b = i * N + ((k + 1) % N);
    idx.push(a, b, a + N, b, b + N, a + N);
  }
  for (const [s, rear] of [[st[0], false], [st[st.length - 1], true]]) {
    const c = pos.length / 3; pos.push(0, (s[2] + s[3]) / 2, s[0]); ring(s).forEach(v => pos.push(...v));
    for (let k = 0; k < N; k++) { const a = c + 1 + k, b = c + 1 + ((k + 1) % N); idx.push(c, rear ? a : b, rear ? b : a); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const bodyGeo = loft([[-2.3, .6, .34, .56], [-2.1, .88, .27, .68], [-1.4, 1.02, .27, .84], [-.6, .93, .27, .86], [.5, .95, .27, .92], [1.4, 1.06, .3, 1.02], [2.05, 1.02, .34, 1.0], [2.3, .9, .42, .92]]);
const cabGeo = loft([[-.95, .78, .76, .86], [-.15, .74, .76, 1.3], [.6, .72, .78, 1.34], [1.7, .62, .84, 1.02]]);
const roofGeo = loft([[-.2, .56, 1.22, 1.32], [.55, .58, 1.26, 1.37], [1.0, .5, 1.18, 1.27]]);
const coverGeo = loft([[0.95, .46, 1.1, 1.3], [1.6, .5, .94, 1.14], [2.2, .42, .86, 1.0]]);
const carbon = std({ color: 0x1b1e24, roughness: 0.3, metalness: 0.6 }), wing = std({ color: 0x8a9099, roughness: 0.35, metalness: 0.7 });
const R = 0.42;
const tyreGeo = new THREE.CylinderGeometry(R, R, 0.34, 28).rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.36, 24).rotateZ(Math.PI / 2);
const archGeo = new THREE.TorusGeometry(R + 0.05, 0.07, 8, 20, Math.PI).rotateY(Math.PI / 2);
const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.18, 18).rotateX(Math.PI / 2);

export function realCar(g, type, color) {
  const body = new THREE.Group(), p = paint(color);
  body.scale.y = type === 'suv' ? 1.22 : type === 'sedan' ? 1.07 : 1; g.add(body);
  const add = (geo, mat, x = 0, y = 0, z = 0, to = body) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; to.add(m); return m; };
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  add(bodyGeo, p); add(cabGeo, glass); add(roofGeo, p);
  box(1.7, 0.09, 0.05, black, 0, 0.8, 2.31);          // rear light panel
  for (const s of [-1, 1]) { box(0.55, 0.11, 0.05, tail, s * 0.56, 0.8, 2.35); box(0.3, 0.04, 0.05, tail, s * 0.62, 0.7, 2.35); }
  if (type === 'sport') { add(coverGeo, carbon); box(2.1, 0.07, 0.4, wing, 0, 1.3, 2.12); for (const s of [-1, 1]) { box(0.06, 0.3, 0.14, wing, s * 0.66, 1.14, 2.12); box(0.06, 0.2, 0.46, wing, s * 1.05, 1.3, 2.12); } }
  box(1.62, 0.2, 0.12, wing, 0, 0.45, 2.28);         // diffuser
  box(0.52, 0.15, 0.03, plate, 0, 0.63, 2.33);
  box(1.5, 0.08, 0.1, black, 0, 0.36, -2.28);         // front splitter
  for (const s of [-1, 1]) {
    add(pipeGeo, chrome, s * 0.45, 0.45, 2.34);
    box(0.36, 0.1, 0.06, head, s * 0.5, 0.54, -2.31);
    box(0.24, 0.13, 0.16, p, s * 1.06, 1.0, -0.55);   // mirrors
    box(0.14, 0.04, 0.08, black, s * 0.9, 0.95, -0.55);
    box(0.1, 0.18, 2.3, black, s * 0.95, 0.38, 0);    // side skirts
    for (const z of [-1.45, 1.45]) {
      add(archGeo, black, s * 1.0, R, z, g);
      const w = new THREE.Group(); w.position.set(s * 0.96, R, z); w.userData.r = R; g.add(w); g.userData.wheels.push(w);
      add(tyreGeo, rubber, 0, 0, 0, w); add(rimGeo, black, 0, 0, 0, w);
      for (let k = 0; k < 5; k++) { const sp = add(new THREE.BoxGeometry(0.03, 0.52, 0.06), chrome, s * 0.19, 0, 0, w); sp.rotation.x = (k / 5) * Math.PI; }
    }
  }
}
