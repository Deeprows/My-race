import * as THREE from 'three';

// Finish line: checkered road strip, lit arch, towers, flags, stand roofs, countdown boards and fireworks.
const std = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.4, ...extra });
const basic = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
function canvasMat(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide });
}
const checker = (cols, rows) => canvasMat(cols * 32, rows * 32, g => {
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { g.fillStyle = (x + y) % 2 ? '#fff' : '#10141c'; g.fillRect(x * 32, y * 32, 32, 32); }
});
const label = (text, bg, w = 1024, h = 192) => canvasMat(w, h, g => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc83d'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
  g.fillStyle = '#fff'; g.font = `italic 900 ${h * 0.6}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4, w * 0.9);
});

export function makeFinish(goal) {
  const group = new THREE.Group(), flags = [], lamps = [];
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); group.add(m); return m; };
  const box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  const red = std(0xe63a1e), dark = std(0x141b27), steel = std(0xcfd6df, { metalness: 0.8, roughness: 0.3 }), gold = std(0xffc83d, { emissive: 0x6a4700 });

  add(new THREE.PlaneGeometry(20, 6).rotateX(-Math.PI / 2), checker(20, 6), 0, 0.02, -goal);
  for (const x of [-10.8, 10.8]) {
    box(1.6, 11, 1.6, dark, x, 5.5, -goal);
    for (let y = 1; y < 11; y += 2) box(1.72, 0.5, 1.72, red, x, y, -goal);
    add(new THREE.SphereGeometry(0.8, 20, 14), gold, x, 11.7, -goal);
  }
  for (const y of [7.4, 10.2]) box(22, 0.3, 0.3, steel, 0, y, -goal);
  for (let x = -10; x < 10; x += 2) { const d = box(0.14, 3.4, 0.14, steel, x + 1, 8.8, -goal); d.rotation.z = (x / 2) % 2 ? 0.62 : -0.62; }
  add(new THREE.PlaneGeometry(14, 2.6), label('FINISH', '#e63a1e'), 0, 8.8, -goal + 0.3);
  for (const x of [-8.8, 8.8]) add(new THREE.PlaneGeometry(3, 2.6), checker(8, 7), x, 8.8, -goal + 0.32);
  for (let x = -9; x <= 9; x += 1.5) lamps.push(add(new THREE.SphereGeometry(0.18, 10, 8), basic(0xffffff), x, 7.15, -goal + 0.2));

  for (const [m, z] of [[300, goal - 300], [200, goal - 200], [100, goal - 100]]) for (const s of [-1, 1]) {
    box(0.2, 2.6, 0.2, dark, s * 10.9, 1.3, -z);
    add(new THREE.PlaneGeometry(2.6, 1.3), label(m + ' M', '#141b27', 384, 192), s * 10.9, 3.2, -z);
  }
  const bunting = [0xe63a1e, 0xffc83d, 0x1f9bff, 0x35c46a, 0xffffff];
  for (const s of [-1, 1]) {
    box(5.4, 0.25, 52, red, s * 13.9, 6.4, -goal); // grandstand roof
    for (let z = -25; z <= 25; z += 10) box(0.2, 6.4, 0.2, steel, s * 16.4, 3.2, -goal + z);
    for (let k = 0; k < 14; k++) {
      const z = -goal + 90 - k * 10, pole = box(0.12, 6, 0.12, steel, s * 10.8, 3, z);
      const f = add(new THREE.PlaneGeometry(1.8, 1.1).translate(0.9, 0, 0), new THREE.MeshBasicMaterial({ color: bunting[k % 5], side: THREE.DoubleSide }), pole.position.x, 5.4, z);
      flags.push(f);
    }
  }

  // fireworks: a small pool of particle bursts
  const bursts = Array.from({ length: 6 }, (_, i) => {
    const n = 90, pos = new Float32Array(n * 3), vel = [];
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.55, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const p = new THREE.Points(geo, mat); p.visible = false; p.frustumCulled = false; group.add(p);
    return { p, vel, pos, life: -i * 0.3 };
  });
  function launch(b) {
    b.life = 1.6; b.p.visible = true; b.p.material.color.setHSL(Math.random(), 1, 0.6);
    b.p.position.set((Math.random() - 0.5) * 30, 12 + Math.random() * 8, -goal - Math.random() * 30);
    b.pos.fill(0);
    for (let i = 0; i < 90; i++) b.vel[i] = new THREE.Vector3().randomDirection().multiplyScalar(5 + Math.random() * 7);
  }
  function update(t, dt, party) {
    flags.forEach((f, i) => (f.rotation.y = Math.sin(t * 5 + i) * 0.45));
    lamps.forEach((l, i) => l.material.color.setHex((Math.floor(t * (party ? 10 : 3)) + i) % 2 ? 0xffc83d : 0xffffff));
    for (const b of bursts) {
      b.life -= dt;
      if (b.life <= 0) { b.p.visible = false; if (party) launch(b); continue; }
      if (!b.p.visible) continue;
      b.vel.forEach((v, i) => { v.y -= 5 * dt; b.pos[i * 3] += v.x * dt; b.pos[i * 3 + 1] += v.y * dt; b.pos[i * 3 + 2] += v.z * dt; });
      b.p.geometry.attributes.position.needsUpdate = true; b.p.material.opacity = Math.min(1, b.life);
    }
  }
  return { group, update };
}
