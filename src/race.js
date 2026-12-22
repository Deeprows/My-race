import * as THREE from 'three';
export const GARAGE = [ // top speed m/s, acceleration, handling
  { name: 'Viper', type: 'sport', color: 0xd01818, max: 75, acc: 24, grip: 1 },
  { name: 'Comet', type: 'sport', color: 0x1f6fe0, max: 71, acc: 28, grip: 1.1 },
  { name: 'Blaze', type: 'sport', color: 0xff7a00, max: 81, acc: 22, grip: 0.9 },
  { name: 'Titan', type: 'suv', color: 0x20a040, max: 70, acc: 23, grip: 1.25 }
];
export const RIVALS = [
  { name: 'NOVA', color: 0x18b5d6, top: 60, acc: 25 },
  { name: 'BLAZE', color: 0xf2c200, top: 65, acc: 22 },
  { name: 'APEX', color: 0x222222, top: 69, acc: 20 }
];
// Rival driver: looks ahead, picks the clearest lane, brakes if boxed in, eases off when far ahead.
export function driveRival(b, dt, playerZ, traffic, tz, lanes, goal) {
  if (b.finishTime !== null) { b.v = Math.max(0, b.v - 30 * dt); b.z -= b.v * dt; return; }
  const gap = x => Math.min(200, ...traffic.filter(t => Math.abs(t.x - x) < 2).map(t => ({ d: b.z - tz(t), t }))
    .filter(o => o.d > -4).map(o => (o.t.dir > 0 ? o.d * 0.5 : o.d)));
  if ((b.think -= dt) <= 0) {
    b.think = 0.35;
    const score = x => gap(x) - Math.abs(x - b.x) * 3;
    b.lane = lanes.filter(x => Math.abs(x - b.x) < 5).reduce((a, x) => (score(x) > score(a) ? x : a), b.lane);
  }
  const lead = b.z - playerZ; // positive: rival is behind
  const top = b.top + (lead > 40 ? 7 : lead < -80 ? -7 : 0);
  if (gap(b.x) < 14) b.v -= 30 * dt; else b.v += b.acc * (1 - b.v / (top * 1.15)) * dt;
  b.v = Math.min(top, Math.max(12, b.v));
  b.x += Math.max(-8 * dt, Math.min(8 * dt, b.lane - b.x));
  b.z -= b.v * dt;
}
export function makeCrowd(goal) {
  const g = new THREE.Group(), n = 320, m = new THREE.Matrix4(), c = new THREE.Color(), seats = [];
  const people = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.6, 3, 8), new THREE.MeshStandardMaterial(), n);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, row = (i >> 1) % 4, k = (i >> 3);
    seats.push([side * (12 + row * 1.2), 1 + row * 0.8, -goal + 24 - k * 1.25]);
    people.setColorAt(i, c.setHSL((i * 0.137) % 1, 0.7, 0.55));
  }
  const stand = new THREE.MeshStandardMaterial({ color: 0x2a3444 });
  for (const side of [-1, 1]) for (let row = 0; row < 4; row++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5 + row * 0.8, 50), stand);
    s.position.set(side * (12 + row * 1.2), (0.5 + row * 0.8) / 2, -goal); g.add(s);
  }
  g.add(people); people.frustumCulled = false;
  const cheer = (time, wild) => {
    seats.forEach((p, i) => people.setMatrixAt(i, m.makeTranslation(p[0], p[1] + (wild ? Math.abs(Math.sin(time * 8 + i)) * 0.45 : 0), p[2])));
    people.instanceMatrix.needsUpdate = true;
  };
  cheer(0); return { group: g, cheer };
}
export function confetti(on) {
  const box = document.querySelector('#fx'); box.textContent = '';
  if (on) for (let i = 0; i < 90; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${Math.random() * 100}%;background:hsl(${i * 47},90%,60%);animation-delay:${Math.random() * 2.5}s`;
    box.appendChild(p);
  }
}
