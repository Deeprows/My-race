// Police chase AI: pursuit, flanking, side-ramming, roadblocks and a busted meter.
import * as THREE from 'three';

export function makePolice(scene, { makeCar, lanes, beep }) {
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:50%;top:56px;transform:translateX(-50%);width:200px;padding:6px 10px;border-radius:12px;background:#0c1030dd;border:1px solid #8ea2ff55;text-align:center;font-size:12px;pointer-events:none';
  hud.innerHTML = '<div></div><div style="height:6px;margin-top:4px;background:#fff2;border-radius:6px;overflow:hidden"><i style="display:block;height:100%;background:#ff3d6e"></i></div>';
  hud.hidden = true; document.body.appendChild(hud);
  const label = hud.firstChild, meter = hud.querySelector('i');
  const bar = new THREE.BoxGeometry(0.55, 0.2, 0.35);
  const red = new THREE.MeshBasicMaterial(), blue = new THREE.MeshBasicMaterial();
  let cars = [], blocks = [], bust = 0, clock = 0, wait = 0, next = 0, siren = 0, end = 0, flank = 1;

  function cruiser(x, z, isBlock = false) {
    const mesh = makeCar(0x151a26, false, 'sport');
    for (const [mat, dx] of [[red, -0.3], [blue, 0.3]]) {
      const light = new THREE.Mesh(bar, mat); light.position.set(dx, 1.55, 0); mesh.add(light);
    }
    mesh.position.set(x, 0, z); scene.add(mesh);
    return { mesh, x, z, v: isBlock ? 0 : 30, stun: 0, isBlock };
  }
  function reset(goal = 3000) {
    for (const p of [...cars, ...blocks]) { scene.remove(p.mesh); p.mesh.traverse(o => { if (o.geometry && o.geometry !== bar) o.geometry.dispose?.(); }); }
    cars = []; blocks = []; bust = clock = siren = 0; wait = 4; next = 700; end = goal - 250; flank = 1;
    hud.hidden = true;
  }
  function update(dt, car, crashes) {
    const events = [];
    clock += dt; hud.hidden = false;
    const heat = Math.min(3, 1 + Math.floor(clock / 18) + (crashes > 1 ? 1 : 0));
    const flash = Math.floor(clock * 6) % 2;
    red.color.setHex(flash ? 0xff2040 : 0x400810); blue.color.setHex(flash ? 0x081040 : 0x2a6bff);

    if (cars.length < heat && (wait -= dt) <= 0) {
      cars.push(cruiser(lanes[(Math.random() * lanes.length) | 0], car.z + 48));
      wait = Math.max(1.8, 3.2 - heat * 0.35);
      events.push({ text: 'POLICE PURSUIT · UNITS CLOSING IN!' });
    }

    let nearest = Infinity;
    for (const p of cars) {
      const behind = p.z - car.z;
      p.stun = Math.max(0, p.stun - dt);
      const side = p.flank || (p.flank = flank);
      const flankTarget = Math.max(-8.2, Math.min(8.2, car.x + side * (2.6 + heat * 0.22)));
      const directlyBehind = Math.abs(p.x - car.x) < 1.8;
      const wantX = behind > 7 ? flankTarget : car.x + side * 2.15;
      if (p.stun <= 0) {
        p.x += Math.max(-5.2 * dt, Math.min(5.2 * dt, wantX - p.x));
        if (Math.abs(p.x - car.x) < 2.05 && Math.abs(behind) < 7) {
          // A cruiser attempts a PIT manoeuvre from the flank, not by occupying the same space.
          const pushSide = Math.sign(car.x - p.x) || -side;
          p.x = Math.max(-8.6, Math.min(8.6, car.x - pushSide * 2.25));
          p.v *= 0.58; p.stun = 1.25;
          events.push({ ram: true, x: (p.x + car.x) / 2, z: (p.z + car.z) / 2, pushX: pushSide * (1.15 + heat * 0.25), speedLoss: 0.84 });
          flank *= -1; p.flank = flank;
        }
      }
      const wantV = behind > 18 ? Math.min(78, car.v + 18 + heat * 4) : behind < -12 ? Math.max(12, car.v - 12) : car.v + 4;
      p.v += Math.max(-36 * dt, Math.min(30 * dt, wantV - p.v));
      p.z -= p.v * dt;
      // Keep pursuit units from clipping through each other.
      for (const other of cars) {
        if (other === p || Math.abs(other.z - p.z) >= 5.2 || Math.abs(other.x - p.x) >= 2.2) continue;
        const s = Math.sign(p.x - other.x) || (p.flank || 1);
        p.x = Math.max(-8.6, Math.min(8.6, p.x + s * 2.3));
        p.v = Math.min(p.v, other.v * 0.82);
      }
      p.mesh.position.set(p.x, 0, p.z);
      nearest = Math.min(nearest, Math.abs(p.z - car.z));
    }
    cars = cars.filter(p => {
      if (p.z - car.z < 115 && p.z > car.z - 90) return true;
      scene.remove(p.mesh); return false;
    });

    if (heat > 1 && next < end && -car.z > next - 280) {
      const gap = (Math.random() * lanes.length) | 0;
      for (let i = 1; i <= Math.min(heat, lanes.length - 1); i++) {
        const b = cruiser(lanes[(gap + i) % lanes.length], -next, true);
        b.mesh.rotation.y = 1.2; blocks.push(b);
      }
      next += 520; events.push({ text: 'POLICE ROADBLOCK AHEAD · FIND THE OPEN LANE!' });
    }
    for (const b of blocks) {
      if (b.hit) continue;
      if (Math.abs(b.z - car.z) < 4.9 && Math.abs(b.x - car.x) < 2.25) {
        b.hit = true;
        const pushX = Math.sign(car.x - b.x) || (car.x < 0 ? -1 : 1);
        events.push({ crash: true, x: b.x, z: b.z, pushX: pushX * 1.5, speedLoss: 0.4 });
      }
    }

    bust = Math.max(0, Math.min(1, bust + (nearest < 10 && car.v < 18 ? dt / 2.6 : -dt / 7)));
    if (nearest < 65 && (siren -= dt) <= 0) { siren = 0.45; beep(flash ? 760 : 580, 0.3, 'triangle'); }
    label.textContent = `HEAT ${'★'.repeat(heat)}${'☆'.repeat(3 - heat)}  Busted meter`;
    meter.style.width = bust * 100 + '%';
    if (bust >= 1) events.push({ busted: true });
    return events;
  }
  reset();
  return { reset, update, hide: () => { hud.hidden = true; } };
}
