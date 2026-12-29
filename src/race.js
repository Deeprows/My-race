import * as THREE from 'three';
export const SPEED = 1.25; // overall game pace
export const GARAGE = [ // top speed m/s, acceleration, handling; higher-tier cars improve across every core stat
  { name: 'Viper', type: 'sport', color: 0xffc400, max: 75, acc: 24, grip: 1.00 },
  { name: 'Comet', type: 'sport', color: 0x1f6fe0, max: 77, acc: 26, grip: 1.06 },
  { name: 'Blaze', type: 'sport', color: 0xff7a00, max: 81, acc: 28, grip: 1.14 },
  { name: 'Titan', type: 'suv', color: 0x20a040, max: 79, acc: 27, grip: 1.10 },
  { name: 'Champion', type: 'sport', color: 0xd4af37, max: 90, acc: 34, grip: 1.38 },
  { name: 'Nightfall', type: 'sport', color: 0x5b55ff, max: 84, acc: 30, grip: 1.22 },
  { name: 'Raptor', type: 'suv', color: 0xd92d2d, max: 86, acc: 31, grip: 1.27 },
  { name: 'Phantom GT', type: 'sport', color: 0x171c29, max: 89, acc: 33, grip: 1.32 },
  { name: 'Volt', type: 'sedan', color: 0x19d6c5, max: 92, acc: 35, grip: 1.37 },
  { name: 'Apex X', type: 'sport', color: 0xff3b80, max: 96, acc: 37, grip: 1.43 },
  { name: 'Desert King', type: 'suv', color: 0xc78a45, max: 99, acc: 39, grip: 1.50 },
  { name: 'Fifties Roadster', type: 'sport', color: 0xd7d0bd, max: 91, acc: 34, grip: 1.36 },
  { name: 'Luxury Convertible', type: 'sport', color: 0x202b43, max: 93, acc: 35, grip: 1.39 },
  { name: 'Riviera Speedster', type: 'sport', color: 0x174f83, max: 95, acc: 36, grip: 1.42 },
  { name: 'Electric Grand', type: 'sport', color: 0x39c9c2, max: 98, acc: 39, grip: 1.48 },
  { name: 'Modern Roadster', type: 'sport', color: 0xd83c45, max: 97, acc: 38, grip: 1.46 },
  { name: 'Track Barchetta', type: 'sport', color: 0xe8a52b, max: 101, acc: 41, grip: 1.54 },
  { name: 'Beach Speedster', type: 'sport', color: 0x56a7a0, max: 94, acc: 36, grip: 1.43 }
];
// name, paint, top speed m/s, acceleration
export const RIVALS = [
  ['NOVA', 0x18b5d6, 61, 26], ['BLAZE', 0xf2c200, 66, 23], ['APEX', 0x222222, 73, 20], ['VORTEX', 0x8e44ad, 64, 24],
  ['TITAN', 0x20a040, 68, 19], ['FALCON', 0xeeeeee, 70, 21], ['SHADOW', 0x3b4252, 72, 18], ['PHANTOM', 0x9fb4c7, 63, 25],
  ['ROCKET', 0xff7a00, 71, 22], ['STORM', 0x1f6fe0, 67, 22], ['COBRA', 0x7ac143, 69, 23]
].map(([name, color, top, acc]) => ({ name, color, top, acc }));
// Rival driver: picks the clearest lane, queues behind slower cars, crashes into traffic, uses nitro and catches up.
export function driveRival(b, dt, playerZ, traffic, tz, lanes, goal, others) {
  if (b.finishTime !== null) { b.v = Math.max(0, b.v - 30 * dt); b.z -= b.v * dt; return; }
  // Give each opponent a consistent driving style instead of identical, random reactions.
  if (!b.aiStyle) b.aiStyle = {
    aggression: 0.82 + Math.random() * 0.55,
    patience: 0.8 + Math.random() * 0.7,
    boostChance: 0.018 + Math.random() * 0.025,
    reaction: 0.16 + Math.random() * 0.22
  };
  const style = b.aiStyle;
  const gap = x => {
    let g = 200;
    for (const t of traffic) {
      if (Math.abs(t.x - x) >= 2.25) continue;
      const d = b.z - tz(t);
      if (d > -4) g = Math.min(g, t.dir > 0 ? d * 0.45 : d);
    }
    for (const o of others) {
      if (o === b || Math.abs(o.x - x) >= 2.25) continue;
      const d = b.z - o.z;
      if (d > -4) g = Math.min(g, d + 9);
    }
    return g;
  };
  b.hit = Math.max(0, b.hit - dt);
  b.crash = Math.max(0, (b.crash || 0) - dt);
  b.boost = Math.max(0, (b.boost || 0) - dt);
  if ((b.think -= dt) <= 0) {
    b.think = style.reaction + Math.random() * 0.24;
    const candidates = lanes.filter(x => Math.abs(x - b.x) < 5.5);
    if (candidates.length) {
      const currentGap = gap(b.x);
      const score = x => {
        const space = gap(x);
        const moveCost = Math.abs(x - b.x) * (2.4 + style.patience);
        const urgency = currentGap < 24 ? 1.7 : 1;
        // Prefer open lanes, but avoid weaving when the current lane is safe.
        return space - moveCost * urgency + (x === b.lane ? 3 : 0);
      };
      b.lane = candidates.reduce((best, x) => score(x) > score(best) ? x : best, candidates[0]);
    }
    if (!b.boost && Math.random() < style.boostChance && b.z > playerZ - 45) b.boost = 2.2 + Math.random() * 0.8;
  }
  const lead = b.z - playerZ; // positive: rival is behind
  const top = b.top * SPEED + (lead > 30 ? 9 : lead < -70 ? -8 : 0) + (b.boost ? 10 : 0);
  const safeGap = 11 + style.patience * 5;
  if (gap(b.x) < safeGap) b.v -= 22 * style.aggression * dt;
  else b.v += b.acc * SPEED * (b.boost ? 1.6 : 1) * (1 - b.v / (top * 1.15)) * dt;
  b.v = Math.min(top, Math.max(12, b.v));
  for (const o of others) {
    if (o === b) continue;
    const dz = b.z - o.z, dx = b.x - o.x;
    if (Math.abs(dx) < 2.3 && dz > 0 && dz < 6.5) b.v = Math.min(b.v, Math.max(12, o.v * 0.96));
    if (Math.abs(dx) < 2.1 && Math.abs(dz) < 4.8) b.x += (Math.sign(dx) || (b.x < 0 ? 1 : -1)) * 3.5 * dt;
  }
  if (!b.crash) for (const t of traffic) {
    if (Math.abs(tz(t) - b.z) < t.len / 2 + 2 && Math.abs(t.x - b.x) < 1.9) {
      b.crash = 1.5; b.v *= 0.6; break;
    }
  }
  const steer = Math.max(-8 * dt, Math.min(8 * dt, b.lane - b.x));
  b.x += steer;
  b.x = Math.max(-8.7, Math.min(8.7, b.x));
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
