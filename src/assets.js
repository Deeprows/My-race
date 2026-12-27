import * as THREE from 'three';
import { modelProp, propList, heroCar, CAR_MODELS } from './models.js';
import { grassMat as lawnMat } from './coast.js';
import { realCar } from './realcar.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const TILE = 100;
export const CAR_LEN = { sport: 4.6, sedan: 4.6, suv: 4.8, bus: 5.8, truck: 5.0 };
const rnd = Math.random;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tex = (c, srgb, rep) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.repeat.set(...rep); return t; };

// ---------- noise (terrain) ----------
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15;

// ---------- asphalt: colour + normal + roughness maps (20 m wide: 16 m lanes + 2x2 m shoulders) ----------
function roadTextures() {
  const W = 512, H = 1000, PX = 25.6;
  const col = cv(W, H), hgt = cv(W, H), rgh = cv(W, H);
  const c = col.getContext('2d'), h = hgt.getContext('2d'), r = rgh.getContext('2d');
  c.fillStyle = '#4b5566'; c.fillRect(0, 0, W, H); h.fillStyle = '#808080'; h.fillRect(0, 0, W, H); r.fillStyle = '#e0e0e0'; r.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) { const x = rnd() * W, y = rnd() * H, rad = 20 + rnd() * 90, dark = rnd() < 0.5; for (const oy of [-H, 0, H]) { const g = c.createRadialGradient(x, y + oy, 0, x, y + oy, rad); g.addColorStop(0, dark ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - rad, y + oy - rad, rad * 2, rad * 2); } }
  for (let i = 0; i < 40000; i++) { const v = (30 + rnd() * 70) | 0, x = rnd() * W, y = rnd() * H, s = rnd() < 0.85 ? 1 : 2, b = (rnd() * 255) | 0; c.fillStyle = `rgb(${v},${v},${v + 3})`; c.fillRect(x, y, s, s); h.fillStyle = `rgb(${b},${b},${b})`; h.fillRect(x, y, s, s); }
  for (const lx of [-6, -2, 2, 6]) for (const o of [-0.85, 0.85]) { const px = (lx + o + 10) * PX, g = c.createLinearGradient(px - 9, 0, px + 9, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,.24)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(px - 9, 0, 18, H); r.fillStyle = 'rgba(140,140,140,.55)'; r.fillRect(px - 6, 0, 12, H); }
  for (let i = 0; i < 0; i++) { const x = 30 + rnd() * W * 0.8, y = 80 + rnd() * (H - 260), w = 40 + rnd() * 90, hh = 60 + rnd() * 140; c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x, y, w, hh); h.fillStyle = 'rgba(150,150,150,.4)'; h.fillRect(x, y, w, hh); }
  for (let i = 0; i < 0; i++) { let x = rnd() * W, y = 60 + rnd() * (H - 300); const pts = [[x, y]]; for (let k = 0; k < 8; k++) { x += (rnd() - 0.5) * 30; y += 8 + rnd() * 22; pts.push([x, y]); } for (const [ctx, s, lw] of [[c, 'rgba(10,10,10,.7)', 1.2], [h, 'rgb(30,30,30)', 2]]) { ctx.strokeStyle = s; ctx.lineWidth = lw; ctx.beginPath(); pts.forEach((p, k) => (k ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke(); } }
  c.fillStyle = 'rgba(120,120,120,.10)'; c.fillRect(0, 0, 2 * PX, H); c.fillRect(18 * PX, 0, 2 * PX, H);
  const m = cv(W, H), g = m.getContext('2d'); g.fillStyle = '#fffdf0';
  for (const x of [-7.8, 7.8]) g.fillRect((x + 10) * PX - 2, 0, 4, H);
  for (const x of [-4, 0, 4]) for (let y = 0; y < H; y += 200) g.fillRect((x + 10) * PX - 4, y + 20, 8, 70);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.7})`; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 4, 1 + rnd() * 5); }
  c.drawImage(m, 0, 0); h.globalAlpha = 0.5; h.drawImage(m, 0, 0); r.globalAlpha = 0.55; r.drawImage(m, 0, 0);
  const hd = h.getImageData(0, 0, W, H).data, nc = cv(W, H), n = nc.getContext('2d'), out = n.createImageData(W, H), o = out.data;
  const at = (x, y) => hd[(((y + H) % H) * W + Math.min(W - 1, Math.max(0, x))) * 4];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const nx = -(at(x + 1, y) - at(x - 1, y)) / 128, ny = -(at(x, y - 1) - at(x, y + 1)) / 128, l = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
    o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  n.putImageData(out, 0, 0);
  return { map: tex(col, true), normalMap: tex(nc), roughnessMap: tex(rgh) };
}
function sandTexture() {
  const c = cv(256, 256), g = c.getContext('2d'); g.fillStyle = '#b8925f'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const v = rnd() * 60 - 30; g.fillStyle = v > 0 ? `rgba(255,240,200,${v / 200})` : `rgba(0,0,0,${-v / 200})`; g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 1 + rnd() * 2); }
  return tex(c, true, [112, 12]);
}
const rt = roadTextures();
const roadMat = new THREE.MeshStandardMaterial({ ...rt, roughness: 1, normalScale: new THREE.Vector2(1.6, 1.6), envMapIntensity: 0.8 }); // deeper asphalt grain
// Photographed asphalt (ambientCG Road011A, CC0) with four-lane markings; the drawn road stays if a file is missing.
for (const [slot, file] of [['map', 'color'], ['normalMap', 'normal'], ['roughnessMap', 'rough']]) new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}road/${file}.jpg`, t => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, TILE / 20); t.anisotropy = 8;
  if (slot === 'map') t.colorSpace = THREE.SRGBColorSpace;
  roadMat[slot] = t; roadMat.needsUpdate = true;
});
const sandMat = new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1 });
const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8d8d8d, roughness: 0.95 });
const boulderMat = new THREE.MeshStandardMaterial({ color: 0x9a7448, roughness: 1, flatShading: true });
const hillMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
const railMat = new THREE.MeshStandardMaterial({ color: 0xb4bcc4, metalness: 0.85, roughness: 0.35 });
const grassMat = new THREE.MeshStandardMaterial({ color: 0x6f8a4a, roughness: 1 });
const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.6 });

// ---------- roadside geometry ----------
const railGeo = (() => {
  const parts = [0.78, 0.5].map(y => new THREE.BoxGeometry(0.08, 0.28, TILE, 1, 1, 25).translate(0, y, 0));
  for (let z = -TILE / 2 + 2; z < TILE / 2; z += 4) parts.push(new THREE.BoxGeometry(0.12, 0.9, 0.12).translate(0.12, 0.45, z));
  return mergeGeometries(parts);
})();
const bollardGeo = mergeGeometries(Array.from({ length: 20 }, (_, i) => new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8).translate(0, 0.4, -TILE / 2 + 2.5 + i * 5)));
const boulderGeo = new THREE.IcosahedronGeometry(1, 1);
function hillGeo(side) {
  const nx = 20, nz = 26, g = new THREE.BufferGeometry(), idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nx * nz * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nx * nz * 3), 3));
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; side > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  g.setIndex(idx); g.userData = { nx, nz, side }; return g;
}
export function fillHill(tile) {
  for (const mesh of tile.userData.hills || []) {
    const g = mesh.geometry, { nx, nz, side } = g.userData, P = g.attributes.position, C = g.attributes.color;
    for (let j = 0; j < nz; j++) {
      const zl = -TILE / 2 + (j * TILE) / (nz - 1), zw = tile.position.z + zl;
      for (let i = 0; i < nx; i++) {
        const u = i / (nx - 1), x = side * (10.6 + u * 95), ramp = Math.min(1, Math.max(0, (u - 0.03) / 0.45)), sm = ramp * ramp * (3 - 2 * ramp);
        const h = u < 0.03 ? -0.02 : Math.max(-0.02, sm * (10 + 34 * fbm(x * 0.018, zw * 0.018)) + (fbm(x * 0.2, zw * 0.2) - 0.5) * 3 * Math.min(1, u * 6));
        const k = j * nx + i, band = 0.5 + 0.5 * Math.sin((h * 0.9 + fbm(x * 0.08, zw * 0.08) * 5) * 1.4), sand = Math.max(0, 1 - u * 10);
        P.setXYZ(k, x, h, zl);
        C.setXYZ(k, 0.38 + 0.25 * band + sand * 0.15 + h * 0.003, 0.24 + 0.17 * band + sand * 0.1 + h * 0.002, 0.12 + 0.09 * band + sand * 0.04);
      }
    }
    P.needsUpdate = true; C.needsUpdate = true; g.computeVertexNormals();
  }
}

// ---------- city pieces ----------
function winTex(wall) {
  const c = cv(512, 512), g = c.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, 512, 512);
  const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  for (let i = 0; i < 9000; i++) box(rnd() < 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.07)', rnd() * 512, rnd() * 512, 3, 3); // render grain
  for (let y = 0; y < 4; y++) {
    const top = y * 128;
    box('rgba(0,0,0,.28)', 0, top + 120, 512, 5); box('rgba(255,255,255,.22)', 0, top + 116, 512, 4); // floor slab
    for (let x = 0; x < 4; x++) {
      const l = x * 128 + 24, t = top + 20, glassFill = g.createLinearGradient(l, t, l + 60, t + 80), lit = rnd() < 0.25;
      glassFill.addColorStop(0, lit ? '#fff0c4' : '#8fa9c2'); glassFill.addColorStop(0.45, lit ? '#e8b866' : '#2b3c4e'); glassFill.addColorStop(1, lit ? '#b98a45' : '#141d28');
      box('rgba(0,0,0,.45)', l - 6, t - 6, 92, 92); box('#d9d6cf', l - 3, t - 3, 86, 86); box(glassFill, l + 2, t + 2, 76, 76); // recess, frame, glass
      box('#c9c6bf', l + 38, t + 2, 4, 76); box('rgba(0,0,0,.35)', l + 2, t + 2, 76, 7); // mullion, lintel shadow
      box('#e6e2da', l - 8, t + 83, 96, 7); box('rgba(0,0,0,.3)', l - 8, t + 90, 96, 5); // sill
      box('rgba(60,45,30,.12)', l + rnd() * 70, t + 95, 4 + rnd() * 6, 12 + rnd() * 14); // rain streak
    }
  }
  return tex(c, true);
}
const wallMats = ['#b9a58a', '#8c97a3', '#a1624a', '#d8d2c4'].map(w => new THREE.MeshStandardMaterial({ map: winTex(w), roughness: 0.85 }));
const stripes = (bg, line, step, rep) => { const c = cv(256, 256), g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 256); g.fillStyle = line; for (let x = 0; x < 256; x += step) g.fillRect(x, 0, 4, 256); return new THREE.MeshStandardMaterial({ map: tex(c, true, rep), roughness: 0.7 }); };
const shopMat = stripes('#1d2a36', '#c9c6bf', 64, [3, 1]);
const sheds = ['#9aa3ab', '#8a5a44', '#5f7f8f'].map(c => stripes(c, 'rgba(0,0,0,.28)', 16, [6, 1]));
const doorMat = stripes('#3d4650', '#232a31', 12);
function warehouse(side) {
  const g = new THREE.Group(), h = 7 + rnd() * 4, part = (w, ph, d, m, x, y, z) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, ph, d), m); p.position.set(x, y, z); p.castShadow = p.receiveShadow = true; g.add(p); };
  part(12, h, 22, sheds[(rnd() * 3) | 0], 0, h / 2, 0);
  part(12.6, 0.4, 22.6, concreteMat, 0, h + 0.2, 0);
  part(3, 1.2, 14, railMat, 0, h + 1, 0); // roof vent
  for (const z of [-6, 0, 6]) { part(0.2, 4, 4, doorMat, -side * 6.05, 2, z); part(0.2, 1.1, 4, shopMat, -side * 6.05, h - 1.4, z); }
  return g;
}
const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 6, 8).translate(0, 3, 0);
const crownGeo = mergeGeometries(Array.from({ length: 8 }, (_, i) => new THREE.BoxGeometry(0.35, 0.03, 3.2).translate(0, 0, 1.6).rotateX(-0.5).rotateY((i * Math.PI) / 4).translate(0, 6, 0)));
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 1 }), leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7a2f, roughness: 0.8, side: THREE.DoubleSide });
function building(w, h, d, mat) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, nr = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) { const side = Math.abs(nr.getX(i)) > 0.5 ? d : w; uv.setXY(i, (uv.getX(i) * side) / 14, (uv.getY(i) * h) / 14); }
  const m = new THREE.Mesh(g, mat); m.position.y = h / 2;
  const part = (pw, ph, pd, pm, x, y, z) => { const p = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), pm); p.position.set(x, y - h / 2, z); p.castShadow = true; m.add(p); };
  part(w + 0.8, 0.5, d + 0.8, concreteMat, 0, h, 0); // cornice
  part(w + 0.5, 0.35, d + 0.5, concreteMat, 0, 4.2, 0); // ledge over the shops
  part(w + 0.15, 3.6, d + 0.15, shopMat, 0, 1.9, 0); // glazed ground floor
  for (let y = 11; y < h - 3; y += 7) part(w + 0.35, 0.18, d + 0.35, concreteMat, 0, y, 0);
  for (let i = 0; i < 3; i++) part(1.5 + rnd() * 2, 0.8 + rnd() * 1.4, 1.5 + rnd() * 2, railMat, (rnd() - 0.5) * (w - 4), h + 0.9, (rnd() - 0.5) * (d - 4)); // rooftop plant
  return m;
}

const glassMats = ['#35597a', '#2f6f78', '#6d7f99'].map(w => new THREE.MeshStandardMaterial({ map: winTex(w), roughness: 0.25, metalness: 0.55 }));
function skyline(tile, s) {
  const city = new THREE.Group();
  const put = (w, h, d, mat, x, z, y = 0) => { const b = building(w, h, d, mat); b.position.set(s * x, y + h / 2, z); city.add(b); };
  for (let i = 0; i < 4; i++) put(11 + rnd() * 6, 14 + rnd() * 24, 19 + rnd() * 4, wallMats[(rnd() * 4) | 0], 22 + rnd() * 3, -TILE / 2 + 12.5 + i * 25);
  for (let i = 0; i < 3; i++) { // towers with a stepped-back top
    const x = 44 + rnd() * 18, z = -TILE / 2 + 16 + i * 33, h = 45 + rnd() * 45, mat = glassMats[(rnd() * 3) | 0];
    put(16, h, 16, mat, x, z); put(10, 8 + rnd() * 14, 10, mat, x, z, h);
  }
  city.updateMatrixWorld(true);
  const groups = new Map();
  city.traverse(o => { if (o.isMesh) { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); (groups.get(o.material) || groups.set(o.material, []).get(o.material)).push(g); o.geometry.dispose(); } });
  for (const [mat, list] of groups) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = true; tile.add(mesh); }
}
export function makeTile(theme, tileIndex = 999) {
  const g = new THREE.Group(), road = new THREE.Mesh(new THREE.PlaneGeometry(20, TILE, 1, 25), roadMat);
  road.rotation.x = -Math.PI / 2; road.receiveShadow = true; g.add(road);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, TILE, 8, 25), theme === 'coast' ? lawnMat : theme === 'city' ? concreteMat : theme === 'industrial' ? grassMat : sandMat);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; g.add(ground);
  g.userData.hills = [];
  for (const s of [-1, 1]) {
    if (theme === 'coast') continue;
    if (theme === 'city') {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, TILE, 1, 1, 25), concreteMat); curb.position.set(s * 10.15, 0.12, 0); g.add(curb);
      const bol = new THREE.Mesh(bollardGeo, yellowMat); bol.position.x = s * 9.7; bol.castShadow = true; g.add(bol);
      skyline(g, s);
      const pz = (rnd() - 0.5) * TILE, tr = new THREE.Mesh(trunkGeo, trunkMat), cr = new THREE.Mesh(crownGeo, leafMat); tr.position.set(s * 12.5, 0, pz); cr.position.copy(tr.position); tr.castShadow = cr.castShadow = true; g.add(tr, cr);
    } else if (theme === 'industrial') {
      const rail = new THREE.Mesh(railGeo, railMat); rail.position.x = s * 10.3; rail.scale.x = s; rail.castShadow = true; g.add(rail);
      const names = propList(), bld = names.filter(n => n.startsWith('building')), misc = names.filter(n => !n.startsWith('building')), pick = l => l[(rnd() * l.length) | 0];
      for (let i = 0; i < 2; i++) { const p = warehouse(s); p.position.set(s * (26 + rnd() * 14), 0, -TILE / 4 + i * (TILE / 2) + (rnd() - 0.5) * 8); g.add(p); }
      if (misc.length) { const q = modelProp(pick(misc)); q.position.set(s * (15 + rnd() * 6), 0, (rnd() - 0.5) * TILE); g.add(q); }
    } else {
      const rail = new THREE.Mesh(railGeo, railMat); rail.position.x = s * 10.3; rail.scale.x = s; rail.castShadow = true; g.add(rail);
      const hill = new THREE.Mesh(hillGeo(s), hillMat); hill.receiveShadow = true; g.add(hill); g.userData.hills.push(hill);
      for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(boulderGeo, boulderMat), sy = 0.6 + rnd() * 1.8; b.scale.set(sy * 1.4, sy, sy * 1.3); b.position.set(s * (12 + rnd() * 6), sy * 0.35, (rnd() - 0.5) * TILE); b.rotation.y = rnd() * 6; b.castShadow = true; g.add(b); }
    }
  }
  return g;
}

// ---------- cars: extruded, bevelled bodies with PBR paint, glass, alloy wheels, plates, blob shadows ----------
const SPEC = {
  sport: { w: 1.65, wb: 1.4, r: 0.38, body: [[-2.2, .34], [-2.2, .62], [-1.6, .76], [-.7, .88], [1.5, .92], [2.2, .86], [2.2, .4], [1.9, .3], [-1.9, .3]], cab: [[-.9, .88], [-.25, 1.3], [.85, 1.33], [1.55, .94]], cw: 1.15, bar: true, my: 1.0, mz: -.6 },
  sedan: { w: 1.65, wb: 1.45, r: 0.38, body: [[-2.3, .34], [-2.3, .66], [-1.7, .8], [-.9, .9], [1.7, .95], [2.3, .9], [2.3, .4], [2, .3], [-2, .3]], cab: [[-1, .9], [-.3, 1.38], [1, 1.4], [1.7, .97]], cw: 1.2, my: 1.05, mz: -.6 },
  suv: { w: 1.7, wb: 1.5, r: 0.45, body: [[-2.3, .42], [-2.3, .9], [-1.8, 1.05], [-.9, 1.12], [2.2, 1.15], [2.3, 1.05], [2.3, .5], [2, .4], [-2, .4]], cab: [[-1, 1.1], [-.55, 1.7], [2.1, 1.72], [2.25, 1.15]], cw: 1.3, my: 1.3, mz: -.8 }
};
const V2 = p => new THREE.Vector2(p[0], p[1]);
const poly = pts => new THREE.Shape(pts.map(V2));
const rounded = pts => { const s = new THREE.Shape(), n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; s.moveTo(...mid(pts[n - 1], pts[0])); for (let i = 0; i < n; i++) { const q = mid(pts[i], pts[(i + 1) % n]); s.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1]); } return s; };
const ext = (shape, depth, bev) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); return g; };
const geoCache = {};
const carGeo = t => geoCache[t] || (geoCache[t] = { body: ext(rounded(SPEC[t].body), SPEC[t].w, 0.12), cab: ext(poly(SPEC[t].cab), SPEC[t].cw, 0.05) });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x06080c, roughness: 0.04, metalness: 0.3, clearcoat: 1 });
const tyreMat = new THREE.MeshStandardMaterial({ color: 0x0e0e0f, roughness: 0.95 });
const dark = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6, metalness: 0.5 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff1010, emissiveIntensity: 2.2 });
const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4dd, emissiveIntensity: 2 });
const flameMat = new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.8 });
const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xe8e8e8, roughness: 0.4, clearcoat: 0.6 });
const paints = new Map();
const paint = c => paints.get(c) || (paints.set(c, new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.65, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04 })), paints.get(c));
const rimMat = (() => {
  const c = cv(128, 128), g = c.getContext('2d'); g.fillStyle = '#0d0e10'; g.fillRect(0, 0, 128, 128); g.translate(64, 64);
  const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, 6.3); g.fill(); };
  disc(62, '#bfc4cc'); disc(50, '#1a1b1e'); g.fillStyle = '#c9ced6';
  for (let i = 0; i < 5; i++) { g.save(); g.rotate((i * Math.PI * 2) / 5); g.beginPath(); g.moveTo(-9, 0); g.lineTo(-5, -50); g.lineTo(5, -50); g.lineTo(9, 0); g.fill(); g.restore(); }
  disc(14, '#c9ced6'); disc(6, '#333');
  return new THREE.MeshStandardMaterial({ map: tex(c, true), metalness: 0.8, roughness: 0.3 });
})();
const plates = Array.from({ length: 6 }, () => { const c = cv(128, 32), g = c.getContext('2d'); g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, 128, 32); g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(1, 1, 126, 30); g.fillStyle = '#111'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText(String(100 + ((rnd() * 900) | 0)) + ' ' + String.fromCharCode(65 + ((rnd() * 26) | 0), 65 + ((rnd() * 26) | 0)), 64, 24); return new THREE.MeshStandardMaterial({ map: tex(c, true), roughness: 0.5 }); });
const shadowMat = (() => { const c = cv(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.8)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }); })();
const tireGeos = {};
const wheelParts = r => tireGeos[r] || (tireGeos[r] = { tire: new THREE.CylinderGeometry(r, r, 0.28, 20).rotateZ(Math.PI / 2), face: [new THREE.CircleGeometry(r * 0.72, 24).rotateY(-Math.PI / 2), new THREE.CircleGeometry(r * 0.72, 24).rotateY(Math.PI / 2)] });
const flameGeo = new THREE.ConeGeometry(0.1, 1.2, 8), lampGeo = new THREE.BoxGeometry(0.5, 0.1, 0.06), barGeo = new THREE.BoxGeometry(1.45, 0.07, 0.06), mirGeo = new THREE.BoxGeometry(0.14, 0.1, 0.2), plateGeo = new THREE.PlaneGeometry(0.5, 0.125), pipeGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.2, 8).rotateX(Math.PI / 2);

function addWheel(g, x, z, r) {
  const w = new THREE.Group(), p = wheelParts(r), side = x > 0 ? 1 : 0;
  w.position.set(x, r, z); w.userData.r = r;
  const t = new THREE.Mesh(p.tire, tyreMat), f = new THREE.Mesh(p.face[side], rimMat); f.position.x = (x > 0 ? 1 : -1) * 0.142; t.castShadow = true;
  w.add(t, f); g.add(w); g.userData.wheels.push(w);
}
export function makeCar(color, hero = false, type = 'sport', detailed = false, name = '') {
  const g = new THREE.Group(); g.userData.wheels = []; g.userData.len = CAR_LEN[type]; g.scale.setScalar(1.12); // bolder on the road
  const add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; g.add(m); return m; };
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(3, CAR_LEN[type] + 1.6), shadowMat); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; g.add(sh);
  if (type !== 'bus' && type !== 'truck') {
    const own = CAR_MODELS[name]; // this car's own body, once it has loaded
    const real = type !== 'suv' && ((own && heroCar(color, own)) || heroCar(color, detailed ? 'hero' : 'rival')); // modern bodies for player, rivals and traffic
    if (real) { g.add(real); g.userData.wheels = real.userData.wheels; } else realCar(g, type, color);
    if (hero) { g.userData.fz = 2.4; g.userData.fl = [-0.45, 0.45].map(x => { const f = new THREE.Mesh(flameGeo, flameMat); f.rotation.x = Math.PI / 2; f.position.set(x, 0.45, 3.1); g.add(f); return f; }); }
    return g;
  }
  if (type === 'bus' || type === 'truck') return bigVehicle(g, type, color, add);
  const S = SPEC[type], p = paint(color), geo = carGeo(type), L = S.body[5][0] + 0.1, half = S.w / 2 + 0.12, [a, b] = [S.cab[1], S.cab[2]];
  add(geo.body, p, 0, 0, 0); add(geo.cab, glass, 0, 0, 0);
  add(new THREE.BoxGeometry(S.cw * 0.9, 0.05, (b[0] - a[0]) * 0.9), p, 0, (a[1] + b[1]) / 2 + 0.055, (a[0] + b[0]) / 2);
  for (const sx of [-1, 1]) {
    addWheel(g, sx * S.w / 2, -S.wb, S.r); addWheel(g, sx * S.w / 2, S.wb, S.r);
    add(mirGeo, p, sx * (half + 0.1), S.my, S.mz); add(lampGeo, headMat, sx * 0.55, S.body[1][1] + 0.02, -L + 0.02, false);
    if (!S.bar) add(lampGeo, tailMat, sx * 0.62, S.body[5][1] - 0.15, L - 0.02, false);
  }
  if (S.bar) add(barGeo, tailMat, 0, S.body[5][1] - 0.12, L - 0.02, false);
  const pl = add(plateGeo, plates[(rnd() * 6) | 0], 0, 0.52, L + 0.01, false); pl.castShadow = false;
  if (hero) {
    add(new THREE.BoxGeometry(1.7, 0.05, 0.35), p, 0, S.body[5][1] + 0.35, L - 0.35); for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.3, 0.2), dark, sx * 0.7, S.body[5][1] + 0.2, L - 0.35);
    g.userData.fz = L + 0.1;
    g.userData.fl = [-0.5, 0.5].map(x => { add(pipeGeo, dark, x, 0.36, L, false); const f = new THREE.Mesh(flameGeo, flameMat); f.rotation.x = Math.PI / 2; f.position.set(x, 0.36, L + 0.7); g.add(f); return f; });
  }
  return g;
}
function bigVehicle(g, type, color, add) {
  const p = paint(color), box = (w, h, d, mat, x, y, z) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, false);
  if (type === 'bus') {
    add(ext(poly([[-5.4, .4], [-5.4, 2.9], [-5, 3.2], [5.4, 3.2], [5.4, .4]]), 2.1, 0.15), p, 0, 0, 0);
    for (const sx of [-1, 1]) { const w = add(new THREE.PlaneGeometry(8.6, 0.95).rotateY(sx * Math.PI / 2), glass, sx * 1.22, 2.3, 0.1, false); void w; }
    add(new THREE.PlaneGeometry(2.1, 1.2).rotateY(Math.PI), glass, 0, 2.3, -5.56, false);
    box(2, 0.15, 0.05, tailMat, 0, 0.9, 5.52); box(1.6, 0.15, 0.05, headMat, 0, 0.7, -5.56);
    for (const sx of [-1, 1]) for (const z of [-3.6, 3.6]) addWheel(g, sx * 1.0, z, 0.5);
  } else {
    add(ext(poly([[-7, .5], [-7, 2.4], [-6.4, 3.0], [-5, 3.1], [-4.6, .5]]), 2.2, 0.1), p, 0, 0, 0);
    add(ext(poly([[-4.3, .9], [-4.3, 3.8], [7, 3.8], [7, .9]]), 2.3, 0.08), whiteMat, 0, 0, 0);
    for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(1.4, 0.75).rotateY(sx * Math.PI / 2), glass, sx * 1.22, 2.4, -5.8, false);
    add(new THREE.PlaneGeometry(2.1, 0.9).rotateY(Math.PI), glass, 0, 2.5, -7.1, false);
    box(2, 0.2, 0.05, tailMat, 0, 1.0, 7.1);
    for (const sx of [-1, 1]) for (const z of [-5.8, 4.6, 6.0]) addWheel(g, sx * 1.0, z, 0.5);
  }
  return g;
}
export function spinCar(g, v, dt) {
  const u = g.userData; for (const w of u.wheels) w.rotation.x -= ((v * dt) / w.userData.r) * (w.userData.dir || 1);
  u.fl?.forEach(f => { const s = 0.3 + (v / 75) * 1.7 + Math.random() * 0.2; f.scale.y = s; f.position.z = u.fz + 0.6 * s; });
}
