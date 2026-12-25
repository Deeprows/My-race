import * as THREE from 'three';
const TYPES = { shield: ['🛡️', '#2f9bff', 7], magnet: ['🧲', '#ff4d6d', 8], nitro: ['⚡', '#ffb52e', 0] };
const mats = {};
function mat(name) {
  if (mats[name]) return mats[name];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = TYPES[name][1]; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke();
  g.font = '64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(TYPES[name][0], 64, 68);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  return (mats[name] = new THREE.SpriteMaterial({ map }));
}
export function makePowerups(scene, lanes) {
  let list = [];
  const left = { shield: 0, magnet: 0 };
  const hud = document.createElement('div');
  hud.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);font:900 16px sans-serif;color:#fff;text-shadow:0 2px 4px #000;pointer-events:none;z-index:5';
  document.body.appendChild(hud);
  return {
    reset(rand, goal) {
      for (const p of list) scene.remove(p.mesh);
      list = []; left.shield = left.magnet = 0; hud.textContent = '';
      const names = Object.keys(TYPES);
      for (let z = -220; z > -goal + 150; z -= 220 + rand() * 140) {
        const name = names[(rand() * names.length) | 0], x = lanes[(rand() * lanes.length) | 0], mesh = new THREE.Sprite(mat(name));
        mesh.position.set(x, 1.3, z); mesh.scale.setScalar(1.8); scene.add(mesh); list.push({ name, x, z, mesh });
      }
    },
    update(dt, car, coins, onGet) {
      for (const p of list) if (p.mesh.visible && Math.abs(p.z - car.z) < 2.5 && Math.abs(p.x - car.x) < 1.8) { p.mesh.visible = false; if (TYPES[p.name][2]) left[p.name] = TYPES[p.name][2]; onGet(p.name); }
      for (const k in left) left[k] = Math.max(0, left[k] - dt);
      if (left.magnet) for (const k of coins) if (!k.got && k.z < car.z + 2 && k.z > car.z - 35) {
        const f = Math.min(1, dt * 8); k.x += (car.x - k.x) * f; k.z += (car.z - k.z) * f * 0.5; k.mesh?.position.set(k.x, 1, k.z);
      }
      hud.textContent = Object.keys(left).filter(k => left[k]).map(k => `${TYPES[k][0]} ${Math.ceil(left[k])}s`).join('   ');
    },
    shielded: () => left.shield > 0,
    hide() { hud.textContent = ''; }
  };
}
