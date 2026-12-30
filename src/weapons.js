// Weapon rack: every weapon shares one ammo pool, refilled at the red crates.
import * as THREE from 'three';

export const WEAPONS = {
  gun:     { icon: '🔫', name: 'Blaster', cost: 1 },
  scatter: { icon: '💥', name: 'Scatter', cost: 1 },
  mine:    { icon: '💣', name: 'Mine', cost: 1 },
  rocket:  { icon: '🚀', name: 'Rocket', cost: 2 },
  emp:     { icon: '⚡', name: 'EMP', cost: 2 }
};
export const owned = save => Object.keys(WEAPONS).filter(k => save[k]);

const body = new THREE.MeshStandardMaterial({ color: 0x1b1d21, metalness: 0.8, roughness: 0.3 });
const glow = new THREE.MeshBasicMaterial({ color: 0xff3b22 });

export function makeMines(scene, frame) {
  let mines = [];
  const clear = () => { mines.forEach(m => scene.remove(m.mesh)); mines = []; };
  function drop(x, z) {
    const mesh = new THREE.Group(), f = frame(z);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), glow); top.position.y = 0.3;
    mesh.add(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.3, 12), body), top);
    mesh.position.set(x + f.x, f.y + 0.2, z); scene.add(mesh); mines.push({ mesh, x, z, life: 20 });
    if (mines.length > 6) scene.remove(mines.shift().mesh);
  }
  // hit(mine) returns true when something drove over it
  function update(dt, time, hit) {
    mines = mines.filter(m => {
      m.life -= dt; m.mesh.children[1].visible = (time * 6 | 0) % 2 === 0;
      if (m.life > 0 && !hit(m)) return true;
      scene.remove(m.mesh); return false;
    });
  }
  return { drop, update, clear };
}
