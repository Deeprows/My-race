// Police chase AI: pursuit, flanking, side-ramming, roadblocks and a busted meter.
import * as THREE from 'three';

export function makePolice(scene, { makeCar, lanes, siren: wail, frame = () => ({ x: 0, y: 0, yaw: 0, pitch: 0 }) }) {
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:50%;top:56px;transform:translateX(-50%);width:200px;padding:6px 10px;border-radius:12px;background:#0c1030dd;border:1px solid #8ea2ff55;text-align:center;font-size:12px;pointer-events:none';
  hud.innerHTML = '<div></div><div style="height:6px;margin-top:4px;background:#fff2;border-radius:6px;overflow:hidden"><i style="display:block;height:100%;background:#ff3d6e"></i></div>';
  hud.hidden = true; document.body.appendChild(hud);
  const label = hud.firstChild, meter = hud.querySelector('i');
  const bar = new THREE.BoxGeometry(0.38, 0.12, 0.22);
  const red = new THREE.MeshBasicMaterial(), blue = new THREE.MeshBasicMaterial();
  let cars = [], blocks = [], bust = 0, clock = 0, wait = 0, next = 0, end = 0, hits = 0, grace = 0;
  const ROLES = ['left', 'right', 'rear', 'front'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toward = (v, to, max) => v + clamp(to - v, -max, max);
  function place(p, yaw = 0) { // follow the road's curves and hills, like every other car
    const f = frame(p.z);
    p.mesh.position.set(p.x + f.x, f.y, p.z);
    p.mesh.rotation.set(f.pitch, f.yaw + yaw, 0);
  }

  function cruiser(x, z, isBlock = false) {
    const mesh = makeCar(0x151a26, false, 'sport');
    for (const [mat, dx] of [[red, -0.3], [blue, 0.3]]) {
      const light = new THREE.Mesh(bar, mat); light.position.set(dx, 1.02, -0.05); mesh.add(light);
    }
    mesh.position.set(x, 0, z); scene.add(mesh);
    return { mesh, x, z, v: 0, vx: 0, stun: 0, charge: 0, isBlock };
  }
  function reset(goal = 3000) {
    for (const p of [...cars, ...blocks]) { scene.remove(p.mesh); p.mesh.traverse(o => { if (o.geometry && o.geometry !== bar) o.geometry.dispose?.(); }); }
    cars = []; blocks = []; bust = clock = hits = grace = 0; wait = 2.5; next = 700; end = goal - 250;
    hud.hidden = true;
  }
  function update(dt, car, crashes, traffic = [], tz) {
    const events = [];
    clock += dt; hud.hidden = false;
    const heat = Math.min(3, 1 + Math.floor(clock / 18) + (crashes > 1 ? 1 : 0));
    const flash = Math.floor(clock * 6) % 2;
    red.color.setHex(flash ? 0xff2040 : 0x400810); blue.color.setHex(flash ? 0x081040 : 0x2a6bff);

    grace -= dt;
    if (cars.length <= heat && (wait -= dt) <= 0) { // heat 1 sends two units, heat 3 sends four
      const role = ROLES.find(r => !cars.some(p => p.role === r));
      const p = cruiser(lanes[(Math.random() * lanes.length) | 0], car.z + 40);
      p.role = role; p.v = car.v + 10; cars.push(p);
      wait = 4 - heat * 0.7;
      events.push({ text: role === 'front' ? 'INTERCEPTOR JOINING · IT WILL BLOCK YOU!' : 'POLICE PURSUIT · UNITS CLOSING IN!' });
    }

    let nearest = Infinity, close = 0;
    const attacker = cars.filter(p => p.stun <= 0).sort((a, b) => Math.abs(a.z - car.z) - Math.abs(b.z - car.z))[0];
    for (const p of cars) {
      p.stun = Math.max(0, p.stun - dt);
      let behind = p.z - car.z;
      // A unit left far behind rejoins just out of sight, so boosting only buys a few seconds.
      if (behind > 85) { p.z = car.z + 45; p.x = clamp(car.x + (Math.random() - 0.5) * 8, -8.2, 8.2); p.v = car.v + 8; behind = 45; }

      // Where this unit wants to be: a gap behind the player (negative = ahead) and a lane position.
      const lead = car.x + (car.vx || 0) * 0.3; // aim where the player is heading
      let gap = p.role === 'rear' ? 5.5 : p.role === 'front' ? -13 : 0.5;
      let wantX = p.role === 'left' ? lead - 2.8 : p.role === 'right' ? lead + 2.8 : lead;
      const alongside = p.role !== 'front' && Math.abs(behind) < 6;
      p.charge = p === attacker && (alongside || (p.role === 'rear' && behind < 12)) ? p.charge + dt : 0;
      if (p.charge > 1.4 - heat * 0.25) { wantX = lead; if (p.role === 'rear') gap = 0; } // swerve in and hit
      // A unit going past the player moves aside first instead of driving through them.
      if (p.role === 'front' && behind > -6) wantX = car.x + (p.x >= car.x ? 3 : -3);
      // Steer round civilian traffic.
      for (const t of traffic) {
        if (t.gone) continue;
        const ahead = p.z - tz(t);
        if (ahead > 0 && ahead < 24 && Math.abs(t.x - p.x) < 2.4) { wantX = t.x + (t.x > 0 ? -3.2 : 3.2); break; }
      }

      const agility = p.charge > 0.5 ? 9 + heat : 7;
      p.vx = toward(p.vx, p.stun > 0 ? 0 : clamp((wantX - p.x) * 3.5, -agility, agility), 28 * dt);
      p.x = clamp(p.x + p.vx * dt, -8.6, 8.6);
      const wantV = clamp(car.v + (behind - gap) * 1.1, p.role === 'front' ? car.v - 14 : 0, car.v + 22 + heat * 5);
      p.v = Math.max(0, toward(p.v, p.stun > 0 ? car.v - 8 : wantV, (wantV > p.v ? 34 : 45) * dt));
      p.z -= p.v * dt;

      // Contact with the player.
      behind = p.z - car.z;
      const side = Math.sign(car.x - p.x) || (car.x > 0 ? -1 : 1);
      if (Math.abs(p.x - car.x) < 2.2 && Math.abs(behind) < 4.4) {
        p.x = clamp(car.x - side * 2.25, -8.6, 8.6);
        if (grace <= 0 && p.stun <= 0) {
          grace = 2.2; p.stun = 1.1; p.charge = 0; p.vx = -side * 5;
          events.push({ ram: true, damage: ++hits % 4 === 0, x: (p.x + car.x) / 2, z: (p.z + car.z) / 2,
            pushX: side * (0.6 + heat * 0.15), knock: side * (6 + heat * 2), speedLoss: p.role === 'front' ? 0.72 : 0.86 });
          if (hits % 4 === 0) events.push({ text: 'POLICE DAMAGED YOUR CAR!' });
        }
      }
      for (const o of cars) { // units keep their own space
        if (o !== p && Math.abs(o.z - p.z) < 4.6 && Math.abs(o.x - p.x) < 2.2) p.x = clamp(p.x + (Math.sign(p.x - o.x) || 1) * 8 * dt, -8.6, 8.6);
      }
      place(p, -p.vx * 0.03);
      const d = Math.abs(p.z - car.z);
      nearest = Math.min(nearest, d);
      if (d < 8) close++;
    }

    if (heat > 1 && next < end && -car.z > next - 280) {
      const gap = (Math.random() * lanes.length) | 0;
      for (let i = 1; i <= Math.min(heat, lanes.length - 1); i++) {
        const b = cruiser(lanes[(gap + i) % lanes.length], -next, true);
        place(b, 1.2); blocks.push(b);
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

    bust = Math.max(0, Math.min(1, bust + (nearest < 10 && car.v < 22 ? dt / 2.4 : close >= 3 ? dt / 6 : -dt / 7)));
    if (nearest < 65) wail(Math.sin(clock * 0.8) * 0.5);
    label.textContent = `HEAT ${'★'.repeat(heat)}${'☆'.repeat(3 - heat)}  Busted meter`;
    meter.style.width = bust * 100 + '%';
    if (bust >= 1) events.push({ busted: true });
    return events;
  }
  reset();
  return { reset, update, meshes: () => [...cars, ...blocks].map(p => p.mesh), hide: () => { hud.hidden = true; } };
}
