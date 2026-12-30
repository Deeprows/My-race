// Gun: ammo crates on the road, muzzle tracer, and wrecked cars flying off.
import * as THREE from 'three';

export const GUN_PRICE = 1200, MAX_AMMO = 6, CRATE_AMMO = 3, RANGE = 90;
const crateMat = new THREE.MeshStandardMaterial({ color: 0xd7261e, emissive: 0x7a0f08, metalness: 0.4, roughness: 0.4 });
const bandMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1a0 });
const fireMat = new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true });
const barrelMat = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.9, roughness: 0.3 });

export function addBarrels(car) { // twin barrels on the hood of an armed car
  for (const x of [-0.35, 0.35]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.3, 10).rotateX(Math.PI / 2), barrelMat);
    b.position.set(x, 1.0, -1.4); car.add(b);
  }
}

export function makeGun(scene, goal, lanes, frame) {
  let crates = [], wrecks = [], flashes = [];
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1), beamMat); beam.visible = false; scene.add(beam);
  let beamTime = 0;
  function reset(seed) { // same seed, same crate positions for every player
    for (const o of [...crates, ...wrecks, ...flashes]) scene.remove(o.mesh);
    crates = []; wrecks = []; flashes = []; beam.visible = false;
    let s = (seed ^ 0x9e3779b9) >>> 0;
    const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let z = -160; z > -goal + 150; z -= 200 + rnd() * 100) {
      const first = (rnd() * 4) | 0;
      for (const lane of [first, (first + 2) % 4]) {
        const mesh = new THREE.Group();
        mesh.add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 1.2), crateMat), new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.18, 1.26), bandMat));
        const f = frame(z); mesh.position.set(lanes[lane] + f.x, f.y + 0.9, z); scene.add(mesh); crates.push({ mesh, x: lanes[lane], z, got: false });
      }
    }
  }
  function pickup(car) { // returns true when the car drives through a crate
    const k = crates.find(k => !k.got && Math.abs(k.z - car.z) < 2.2 && Math.abs(k.x - car.x) < 1.6);
    if (k) { k.got = true; k.mesh.visible = false; }
    return !!k;
  }
  function burst(x, z, size = 1) {
    const f = frame(z), mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(size, 1), fireMat.clone());
    mesh.position.set(x + f.x, f.y + 1, z); scene.add(mesh); flashes.push({ mesh, life: 0.4 });
  }
  function shoot(from, to, size = 1) {
    const p = frame(from.z - 2), q = frame(to.z), a = new THREE.Vector3(from.x + p.x, p.y + 1, from.z - 2), b = new THREE.Vector3(to.x + q.x, q.y + 1, to.z);
    beam.position.copy(a).add(b).multiplyScalar(0.5); beam.scale.z = a.distanceTo(b); beam.lookAt(b); beam.visible = true; beamTime = 0.1;
    burst(to.x, to.z, size);
  }
  const wreck = (mesh, fromX) => wrecks.push({ mesh, life: 0.9, vx: (Math.sign(mesh.position.x - fromX) || 1) * 9, vy: 11 });
  function update(dt, time, carZ) {
    if ((beamTime -= dt) <= 0) beam.visible = false;
    for (const k of crates) if (!k.got) { k.mesh.visible = k.z < carZ + 10 && k.z > carZ - 320; k.mesh.rotation.y = time * 2; }
    flashes = flashes.filter(f => { f.life -= dt; f.mesh.scale.setScalar(1 + (0.4 - f.life) * 8); f.mesh.material.opacity = Math.max(0, f.life * 2.5); if (f.life > 0) return true; scene.remove(f.mesh); return false; });
    wrecks = wrecks.filter(w => { w.life -= dt; w.vy -= 22 * dt; w.mesh.position.x += w.vx * dt; w.mesh.position.y += w.vy * dt; w.mesh.rotation.x += 7 * dt; w.mesh.rotation.z += 5 * dt; if (w.life > 0) return true; scene.remove(w.mesh); return false; });
  }
  return { reset, pickup, shoot, burst, wreck, update };
}
