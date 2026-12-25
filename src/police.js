// Police chase: heat levels, pursuit cars, roadblocks and the busted meter.
import * as THREE from 'three';

export function makePolice(scene, { makeCar, lanes, beep }) {
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:50%;top:56px;transform:translateX(-50%);width:200px;padding:6px 10px;border-radius:12px;background:#0c1030dd;border:1px solid #8ea2ff55;text-align:center;font-size:12px;pointer-events:none';
  hud.innerHTML = '<div></div><div style="height:6px;margin-top:4px;background:#fff2;border-radius:6px;overflow:hidden"><i style="display:block;height:100%;background:#ff3d6e"></i></div>';
  hud.hidden = true; document.body.appendChild(hud);
  const label = hud.firstChild, meter = hud.querySelector('i');
  const bar = new THREE.BoxGeometry(0.55, 0.2, 0.35);
  const red = new THREE.MeshBasicMaterial(), blue = new THREE.MeshBasicMaterial();
  let cars = [], blocks = [], bust, clock, wait, next, siren, end;

  function cruiser(x, z) {
    const mesh = makeCar(0x151a26, false, 'sport');
    for (const [mat, dx] of [[red, -0.3], [blue, 0.3]]) {
      const light = new THREE.Mesh(bar, mat); light.position.set(dx, 1.55, 0); mesh.add(light);
    }
    mesh.position.set(x, 0, z); scene.add(mesh);
    return { mesh, x, z, v: 30, stun: 0 };
  }
  function reset(goal = 3000) {
    for (const p of [...cars, ...blocks]) scene.remove(p.mesh);
    cars = []; blocks = []; bust = clock = siren = 0; wait = 4; next = 700; end = goal - 250;
    hud.hidden = true;
  }

  function update(dt, car, crashes) {
    const events = [];
    clock += dt; hud.hidden = false;
    const heat = Math.min(3, 1 + Math.floor(clock / 20) + (crashes > 1 ? 1 : 0));

    const flash = Math.floor(clock * 6) % 2;
    red.color.setHex(flash ? 0xff2040 : 0x400810); blue.color.setHex(flash ? 0x081040 : 0x2a6bff);

    if (cars.length < heat && (wait -= dt) <= 0) {
      cars.push(cruiser(lanes[(Math.random() * lanes.length) | 0], car.z + 40)); wait = 3;
      events.push({ text: 'POLICE ON YOUR TAIL!' });
    }
    let nearest = Infinity;
    for (const p of cars) {
      const behind = p.z - car.z;
      p.stun = Math.max(0, p.stun - dt);
      const want = behind < -6 ? Math.max(10, car.v - 8) : 58 + heat * 6 + (behind > 30 ? 12 : 0);
      p.v += Math.max(-40 * dt, Math.min(26 * dt, want - p.v));
      if (behind < 25 && !p.stun) p.x += Math.max(-(2 + heat) * dt, Math.min((2 + heat) * dt, car.x - p.x));
      for (const o of cars) if (o !== p && Math.abs(o.z - p.z) < 5 && Math.abs(o.x - p.x) < 2.2) p.x += (p.x >= o.x ? 4 : -4) * dt;
      p.x = Math.max(-8.7, Math.min(8.7, p.x));
      p.z -= p.v * dt;
      if (!p.stun && Math.abs(p.z - car.z) < 4.6 && Math.abs(p.x - car.x) < 2.2) {
        p.stun = 1.8; p.v *= 0.6; bust += 0.12;
        events.push({ ram: true, x: (p.x + car.x) / 2, z: (p.z + car.z) / 2 });
      }
      nearest = Math.min(nearest, Math.abs(p.z - car.z));
      p.mesh.position.set(p.x, 0, p.z);
    }
    cars = cars.filter(p => {
      if (p.z - car.z < 110) return true;
      scene.remove(p.mesh); wait = 5; events.push({ text: 'YOU LOST ONE!' }); return false;
    });

    if (heat > 1 && next < end && -car.z > next - 280) {
      const gap = (Math.random() * lanes.length) | 0;
      // heat 2 blocks two lanes, heat 3 blocks three; the gap lane is always open
      for (let i = 1; i <= Math.min(heat, lanes.length - 1); i++) {
        const b = cruiser(lanes[(gap + i) % lanes.length], -next);
        b.mesh.rotation.y = 1.2; blocks.push(b);
      }
      next += 520; events.push({ text: 'ROADBLOCK AHEAD!' });
    }
    for (const b of blocks) if (!b.hit && Math.abs(b.z - car.z) < 3 && Math.abs(b.x - car.x) < 2.2) {
      b.hit = true; events.push({ crash: true, x: b.x, z: b.z });
    }

    bust = Math.max(0, Math.min(1, bust + (nearest < 9 && car.v < 18 ? dt / 3 : -dt / 8)));
    if (nearest < 60 && (siren -= dt) <= 0) { siren = 0.45; beep(flash ? 760 : 580, 0.3, 'triangle'); }
    label.textContent = `HEAT ${'★'.repeat(heat)}${'☆'.repeat(3 - heat)}  Busted meter`;
    meter.style.width = bust * 100 + '%';
    if (bust >= 1) events.push({ busted: true });
    return events;
  }

  reset();
  return { reset, update, hide: () => { hud.hidden = true; } };
}
