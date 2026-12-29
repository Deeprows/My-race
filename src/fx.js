// Speed effects: tyre smoke, sparks, speed streaks and the nitro glow.
import * as THREE from 'three';

function dot(color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, color); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function pool(scene, count, map, blending) {
  const list = Array.from({ length: count }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending }));
    s.visible = false; scene.add(s);
    return { s, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1, grow: 0, fall: 0 };
  });
  let next = 0;
  return {
    emit(x, y, z, o) {
      const p = list[next = (next + 1) % count];
      Object.assign(p, o, { life: o.max }); p.s.position.set(x, y, z); p.s.visible = true;
    },
    update(dt) {
      for (const p of list) {
        if (!p.s.visible) continue;
        if ((p.life -= dt) <= 0) { p.s.visible = false; continue; }
        p.vy -= p.fall * dt;
        p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
        p.s.scale.setScalar(p.size + p.grow * (p.max - p.life));
        p.s.material.opacity = p.life / p.max;
      }
    }
  };
}

export function makeFx(scene) {
  const smoke = pool(scene, 60, dot('rgba(220,225,235,.6)'), THREE.NormalBlending);
  const sparks = pool(scene, 60, dot('rgba(255,190,60,1)'), THREE.AdditiveBlending);
  const view = document.createElement('canvas');
  view.style.pointerEvents = 'none';
  document.querySelector('#app').after(view);
  const g = view.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = a => (Math.random() - 0.5) * a;
  let w = 0, h = 0, dirty = false; // reading the size every frame forces a page layout
  new ResizeObserver(() => { w = view.width = view.clientWidth; h = view.height = view.clientHeight; }).observe(view);

  const spark = (x, z, n = 16) => {
    for (let i = 0; i < n; i++) sparks.emit(x, 0.7, z, { max: 0.25 + Math.random() * 0.3, vx: rnd(14), vy: Math.random() * 6, vz: rnd(12) - 8, size: 0.25, grow: 0, fall: 18 });
  };

  function update(dt, { car, boost, sliding, racing }) {
    if (racing && sliding) for (const side of [-0.9, 0.9])
      smoke.emit(car.x + side, 0.35, car.z + 2, { max: 0.6, vx: rnd(2), vy: 1, vz: rnd(2), size: 0.7, grow: 4, fall: 0 });
    if (racing && Math.abs(car.x) > 8.6 && car.v > 10) spark(car.x + Math.sign(car.x), car.z, 2);
    smoke.update(dt); sparks.update(dt);

    if (dirty) { g.clearRect(0, 0, w, h); dirty = false; }
    if (!racing) return;
    const power = Math.max(0, Math.min(1, (car.v - 40) / 45)) + (boost ? 0.6 : 0);
    const cx = w / 2, cy = h * 0.45, far = Math.hypot(w, h) / 2;
    if (boost) {
      dirty = true;
      const v = g.createRadialGradient(cx, cy, far * 0.4, cx, cy, far);
      v.addColorStop(0, 'rgba(60,180,255,0)'); v.addColorStop(1, 'rgba(60,180,255,.5)');
      g.fillStyle = v; g.fillRect(0, 0, w, h);
    }
    if (calm || !power) return;
    dirty = true;
    g.strokeStyle = boost ? 'rgba(150,230,255,.55)' : 'rgba(255,255,255,.3)';
    g.lineWidth = 2; g.beginPath();
    for (let i = 0; i < power * 40; i++) {
      const a = Math.random() * Math.PI * 2, r = far * (0.55 + Math.random() * 0.4), len = 20 + power * 60;
      g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      g.lineTo(cx + Math.cos(a) * (r + len), cy + Math.sin(a) * (r + len));
    }
    g.stroke();
  }
  return { update, spark, view };
}
