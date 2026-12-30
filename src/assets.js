import * as THREE from 'three';
import { modelProp, propList, modelRoadPiece, heroCar, modelCar, rivalCar, CAR_MODELS } from './models.js';
import { grassMat as lawnMat } from './coast.js';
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
export const roadMat = new THREE.MeshStandardMaterial({ ...rt, roughness: 1, normalScale: new THREE.Vector2(1.6, 1.6), envMapIntensity: 0.8 }); // deeper asphalt grain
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
  const g = new THREE.Group(), importedRoad = modelRoadPiece('road-straight'), road = new THREE.Group();
  // Each imported road tile is 16 m long and wide. Five scaled segments make a
  // continuous 100 m race tile; the textured road remains the safe fallback.
  if (importedRoad) {
    for (let i = 0; i < 5; i++) {
      const segment = i === 0 ? importedRoad : modelRoadPiece('road-straight');
      if (!segment) continue;
      segment.scale.setScalar(1.25);
      segment.position.z = (i - 2) * 20;
      road.add(segment);
    }
  } else {
    const fallback = new THREE.Mesh(new THREE.PlaneGeometry(20, TILE, 1, 25), roadMat);
    fallback.rotation.x = -Math.PI / 2;
    road.add(fallback);
  }
  road.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  g.add(road);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, TILE, 8, 25), theme === 'coast' ? lawnMat : theme === 'city' ? concreteMat : theme === 'industrial' ? grassMat : sandMat);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; g.add(ground);
  g.userData.hills = [];
  for (const s of [-1, 1]) {
    if (theme === 'coast') continue;
    if (theme === 'city') {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, TILE, 1, 1, 25), concreteMat); curb.position.set(s * 10.15, 0.12, 0); g.add(curb);
      const bol = new THREE.Mesh(bollardGeo, yellowMat); bol.position.x = s * 9.7; bol.castShadow = true; g.add(bol);
      skyline(g, s);
      // Imported city assets add recognisable apartments, street lighting and signals.
      const apartment = modelProp(rnd() < 0.5 ? 'apartment-block-01' : 'apartment-block-02');
      if (apartment) { apartment.position.set(s * (17 + rnd() * 2), 0, (rnd() - 0.5) * TILE); g.add(apartment); }
      const lamp = modelProp('street-light');
      if (lamp) { lamp.position.set(s * 11.6, 0, -TILE / 2 + 12 + rnd() * 76); g.add(lamp); }
      if (rnd() < 0.7) { const signal = modelProp('traffic-signal'); if (signal) { signal.position.set(s * 10.9, 0, (rnd() - 0.5) * TILE); g.add(signal); } }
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

// ---------- cars: imported GLB bodies only, plus blob shadows and exhaust flames ----------
const flameMat = new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, opacity: 0.8 });
const shadowMat = (() => { const c = cv(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.8)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }); })();
const flameGeo = new THREE.ConeGeometry(0.1, 1.2, 8);

// Trucks and buses are built from shapes, so they need no texture files.
const rigMats = new Map(), rigMat = c => rigMats.get(c) || rigMats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.25 })).get(c);
const unitBox = new THREE.BoxGeometry(1, 1, 1), tyre = new THREE.CylinderGeometry(0.48, 0.48, 0.36, 14).rotateZ(Math.PI / 2);
function bigVehicle(type, color) {
  const g = new THREE.Group(), wheels = [], L = CAR_LEN[type], f = -L / 2;
  const box = (w, h, d, c, y, z, x = 0) => { const m = new THREE.Mesh(unitBox, rigMat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = true; g.add(m); };
  const paint = color === 0x222222 || color === 0xeeeeee ? 0xd92d2d : color, glass = 0x14202e, dark = 0x1b1d22, light = 0xfff1b0, red = 0xff2a2a;
  if (type === 'bus') {
    box(2.2, 2.1, L, paint, 1.65, 0);
    box(2.24, 0.7, L - 0.8, glass, 2.05, 0.2);
    for (let z = f + 1.2; z < L / 2 - 0.4; z += 1) box(2.27, 0.72, 0.1, paint, 2.05, z); // window posts
    box(1.9, 0.9, 0.06, glass, 1.95, f - 0.02);
    box(2, 0.18, L - 0.5, 0xf4f4f4, 2.79, 0);
  } else {
    box(2.1, 1.1, 1.5, paint, 1.15, f + 0.75); // cab base
    box(2, 0.85, 1.15, paint, 2.12, f + 0.9);
    box(1.8, 0.6, 0.06, glass, 2.12, f + 0.3);
    box(2.04, 0.55, 0.7, glass, 2.12, f + 0.82);
    box(1.6, 0.4, 0.06, dark, 1.05, f - 0.02); // grille
    box(1.3, 0.3, L - 1.2, dark, 0.75, 0.6); // chassis
    box(2.25, 1.9, L - 1.8, 0xc9ced6, 1.95, 0.9); // cargo box
    box(2.29, 0.35, L - 1.8, paint, 1.7, 0.9);
    box(0.05, 1.7, 0.04, dark, 1.95, L / 2 + 0.01); // rear doors
  }
  box(2.25, 0.3, 0.2, dark, 0.65, f); box(2.25, 0.3, 0.2, dark, 0.65, L / 2);
  for (const x of [-0.75, 0.75]) { box(0.35, 0.22, 0.05, light, 0.88, f - 0.05, x); box(0.3, 0.2, 0.05, red, 0.88, L / 2 + 0.05, x); }
  for (const z of [f + 0.9, L / 2 - 1, ...(type === 'truck' ? [L / 2 - 2] : [])]) for (const x of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(x, 0.48, z); w.userData = { r: 0.48, dir: 1 };
    const hub = new THREE.Mesh(unitBox, rigMat(0xb8bec8)); hub.scale.set(0.38, 0.5, 0.14);
    w.add(new THREE.Mesh(tyre, rigMat(dark)), hub); g.add(w); wheels.push(w);
  }
  g.userData.wheels = wheels; return g;
}
export function makeCar(color, hero = false, type = 'sport', detailed = false, name = '') {
  const g = new THREE.Group(); g.userData.wheels = []; g.userData.len = CAR_LEN[type] || CAR_LEN.sport; g.scale.setScalar(1.12);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(3, g.userData.len + 1.6), shadowMat);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; g.add(sh);
  let vehicle = null;
  if (type === 'bus' || type === 'truck') vehicle = bigVehicle(type, color);
  else if (hero) {
    // A selected garage model may be unavailable or still loading. Never leave the
    // player's car as a shadow-only group: fall back to the standard hero, then rival.
    const model = CAR_MODELS[name];
    vehicle = (model ? heroCar(color, model) : null) || heroCar(color, 'hero') || heroCar(color, 'rival');
  }
  else vehicle = name ? rivalCar(color, name) : heroCar(color, 'rival');
  if (vehicle) { g.add(vehicle); g.userData.wheels = vehicle.userData.wheels || []; }
  if (hero) {
    g.userData.fz = 2.4;
    g.userData.fl = [-0.45, 0.45].map(x => { const f = new THREE.Mesh(flameGeo, flameMat); f.rotation.x = Math.PI / 2; f.position.set(x, 0.45, 3.1); g.add(f); return f; });
  }
  return g;
}
export function spinCar(g, v, dt) {
  const u = g.userData; for (const w of u.wheels) w.rotation.x -= ((v * dt) / w.userData.r) * (w.userData.dir || 1);
  u.fl?.forEach(f => { const s = 0.3 + (v / 75) * 1.7 + Math.random() * 0.2; f.scale.y = s; f.position.z = u.fz + 0.6 * s; });
}
