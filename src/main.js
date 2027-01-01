import { nav, back, ensureFocus, clearFocus, textField, typeText } from './tvnav.js';
import { bootShown } from './boot.js';
import * as THREE from 'three';
import { dressCoast, makeSky, makeMountains } from './coast.js';
import { skyReflections, makeComposer, skies, loadSkies } from './real.js';
import { Net } from './net.js';
import { bend, curveAt } from './bend.js';
import { addTrees } from './trees.js';
import { addFlowers } from './flowers.js';
import { loadModels, loadCar, loadGarageCars, CAR_MODELS } from './models.js';
import { makeCar, spinCar, makeTile, fillHill, CAR_LEN, TILE } from './assets.js';
import { GARAGE, RIVALS, SPEED, driveRival, makeCrowd, confetti } from './race.js';
import { makePowerups } from './powerups.js';
import { makePolice } from './police.js';
import { makeFx } from './fx.js';
import { makeCareerMap } from './careermap.js';
import * as sfx from './sfx.js';
import { createMusic } from './music.js';
import { makePhysics } from './physics.js';
import { decorate } from './scenery.js';
import { makeFinish } from './finish.js';
import { current, persist } from './account.js';
import { initSocial } from './social.js';
import { showAd, toast } from './ad.js';
import { initGarage, carStats } from './garage.js';
import { initArmoury } from './armoury.js';
import { initShop } from './shop.js';
import { WEAPONS, owned, makeMines } from './weapons.js';
import { carThumb, clearThumbs } from './thumbs.js';
import { initSettingsUI } from './settingsui.js';
import { makePerf, isWeakGpu } from './perf.js';
import { makeShowroom } from './showroom.js';
import { enrich } from './realism.js';
import { makeReplay } from './replay.js';
import './loader.js';
import { makeGun, addBarrels, MAX_AMMO, CRATE_AMMO, RANGE } from './gun.js';

const $ = s => document.querySelector(s);
const physics = makePhysics();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmt = t => String((t / 60) | 0).padStart(2, '0') + ':' + String(t % 60 | 0).padStart(2, '0');
const rng = seed => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
const ROAD_W = 16, LANES = [-6, -2, 2, 6], LANE_V = [26, 33, 40, 47];
// Shared track frame: a smooth canyon-style S-bend with rolling elevation.
// Physics remains in track-local coordinates; every rendered object is mapped into this frame.
const trackX = z => 18 * Math.sin(z / 520) + 5 * Math.sin(z / 230);
const trackY = z => 5 * Math.sin(z / 310) + 2 * Math.sin(z / 150);
const trackFrame = z => {
  const dx = 18 / 520 * Math.cos(z / 520) + 5 / 230 * Math.cos(z / 230);
  const dy = 5 / 310 * Math.cos(z / 310) + 2 / 150 * Math.cos(z / 150);
  return { x: trackX(z), y: trackY(z), yaw: Math.atan(dx), pitch: -Math.atan(dy) };
};
const TILES = 10, GOAL = 3000, MAXV = 75 * SPEED, LIVES = { easy: 7, normal: 5, hard: 4, expert: 3 };
let MAX_CRASH = 5;
const RAM = { easy: 0, normal: 0.35, hard: 0.8, expert: 1.4 }; // rival attacks per second when alongside
const COLORS = [0xd01818, 0x1f6fe0, 0x20a040, 0xf2c200, 0xeeeeee, 0x222222, 0xff7a00, 0x18b5d6];
let save = current(); // the signed-in driver
const DEFAULT_SETTINGS = { difficulty: 'normal', graphicsQuality: 'auto', musicEnabled: true, musicVolume: 55, sfxEnabled: true, sfxVolume: 70, sensitivity: 100, vibrationEnabled: true };
const settings = () => {
  if (!save.settings) save.settings = { ...DEFAULT_SETTINGS };
  // Older saves used High as the default; move that legacy default to automatic detection.
  if (!save.settings._graphicsAutoMigrated) {
    if (save.settings.graphicsQuality === 'high') save.settings.graphicsQuality = 'auto';
    save.settings._graphicsAutoMigrated = true;
  }
  return save.settings;
};
settings();
save.xp ||= 0; save.level ||= 1; save.drift ||= 0; save.achievements ||= [];
const myCar = () => carStats(save); // includes upgrades


// ---------- renderer, sky, light ----------
const rotated = matchMedia('(orientation: portrait) and (pointer: coarse)'); // same query as the CSS
const viewW = () => rotated.matches ? innerHeight : innerWidth, viewH = () => rotated.matches ? innerWidth : innerHeight;
// Smoothing is costly and fixed at start-up, so low-memory phones go without it.
const renderer = new THREE.WebGLRenderer({ antialias: (navigator.deviceMemory || 4) > 3, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(viewW(), viewH());
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
function detectGraphicsTier(r) {
  const gl = r.getContext(), memory = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
  const maxRenderbuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 2048;
  const dpr = Math.min(devicePixelRatio || 1, 2), pixels = innerWidth * innerHeight * dpr * dpr;
  const score = (memory >= 8 ? 2 : memory >= 4 ? 1 : 0) + (cores >= 8 ? 2 : cores >= 4 ? 1 : 0) + (maxTexture >= 8192 ? 2 : maxTexture >= 4096 ? 1 : 0) + (maxRenderbuffer >= 8192 ? 1 : 0) - (pixels > 5000000 ? 1 : 0);
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (isWeakGpu(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '')) return 'low';
  // Phones start one level lighter and climb only if the frame rate allows.
  return score >= 5 && !matchMedia('(pointer: coarse)').matches ? 'high' : score >= 2 ? 'medium' : 'low';
}
const AUTO_GRAPHICS_TIER = detectGraphicsTier(renderer);
let composer = null; // bloom pipeline, built only on phones that can afford it
function applyLevel(q) {
  const ratio = Math.min(q.ratio, devicePixelRatio || 1);
  renderer.setPixelRatio(ratio);
  dl.castShadow = q.shadow > 0;
  if (q.shadow && dl.shadow.mapSize.x !== q.shadow) { dl.shadow.mapSize.setScalar(q.shadow); dl.shadow.map?.dispose(); dl.shadow.map = null; }
  if (q.bloom) {
    composer ||= makeComposer(renderer, scene, camera, viewW(), viewH(), 'medium');
    composer.setPixelRatio(ratio); composer.setSize(viewW(), viewH());
  }
  thinPlants(); applyConditions();
  renderer.domElement.dataset.graphicsTier = perf.level;
}
const perf = makePerf(AUTO_GRAPHICS_TIER, applyLevel);
const applyGraphicsQuality = () => perf.choose(settings().graphicsQuality || 'auto');
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1; // film-like highlights
$('#app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, viewW() / viewH(), 0.1, 2500);
scene.fog = new THREE.Fog(0xc9d6e3, 120, 700);
const fx = makeFx(scene);
// Track radar: a round forward-looking scope on the left of the race HUD.
const mini = document.createElement('canvas'); mini.width = mini.height = 240;
mini.id = 'raceMinimap'; mini.setAttribute('aria-hidden', 'true');
$('#hud').appendChild(mini);
const miniCtx = mini.getContext('2d');
const slipHud = document.createElement('div'); slipHud.id = 'slipstreamHud'; slipHud.textContent = '⚡ SLIPSTREAM'; slipHud.hidden = true;
slipHud.style.cssText = 'position:fixed;left:50%;top:104px;transform:translateX(-50%);z-index:31;padding:6px 12px;border-radius:20px;background:#07334add;border:1px solid #55dfff;color:#a8f2ff;font:900 12px system-ui;letter-spacing:1px;pointer-events:none';
document.body.appendChild(slipHud);
let miniClock = 0, slipstream = false, driftCharge = 0;
function drawMinimap(dt, car) {
  miniClock -= dt; if (miniClock > 0) return; miniClock = 0.08;
  const g = miniCtx, X = x => 120 + x * 9.5, Y = z => 170 - (car.z - z) * 1.2; // ahead is up
  const block = (x, z, color, w = 11, h = 19) => { g.fillStyle = color; g.beginPath(); g.roundRect(X(x) - w / 2, Y(z) - h / 2, w, h, 4); g.fill(); };
  const line = (x, color, width, dash = []) => { g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), 240); g.stroke(); g.setLineDash([]); };
  let danger = false;
  g.clearRect(0, 0, 240, 240); g.save();
  g.beginPath(); g.arc(120, 120, 112, 0, Math.PI * 2); g.fillStyle = 'rgba(7,10,18,0.78)'; g.fill(); g.clip();
  g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(X(-8.7), 0, X(8.7) - X(-8.7), 240);
  for (const x of [-8.7, 8.7]) line(x, 'rgba(255,255,255,0.45)', 3);
  for (const x of [-4.2, 4.2]) line(x, 'rgba(255,255,255,0.25)', 2, [10, 12]);
  line(0, '#ffd21f99', 3);
  g.strokeStyle = 'rgba(79,220,255,0.2)'; g.lineWidth = 2;
  for (const r of [50, 100, 150]) { g.beginPath(); g.arc(120, 170, r, 0, Math.PI * 2); g.stroke(); }
  for (const t of traffic) {
    if (t.gone) continue;
    const z = tz(t), ahead = car.z - z; if (ahead > 140 || ahead < -50) continue;
    const threat = t.dir > 0 && ahead > 0 && ahead < 70 && Math.abs(t.x - car.x) < 2.4; // oncoming, in your lane
    danger ||= threat; block(t.x, z, threat ? '#ff3b30' : t.dir > 0 ? '#ff9d4d' : '#c5cedd', 11, t.len > 6 ? 30 : 19);
  }
  for (const b of bots) if (!b.eliminated) block(b.x, clamp(b.z, car.z - 135, car.z + 45), '#4fdcff'); // far rivals sit on the rim
  for (const r of remote.values()) block(r.x, clamp(r.z, car.z - 135, car.z + 45), '#c58bff');
  g.fillStyle = '#ffd21f'; g.strokeStyle = '#070a12'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(X(car.x), 156); g.lineTo(X(car.x) + 11, 182); g.lineTo(X(car.x), 176); g.lineTo(X(car.x) - 11, 182); g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.strokeStyle = danger ? '#ff3b30' : '#ffd21f'; g.lineWidth = danger ? 10 : 5;
  g.beginPath(); g.arc(120, 120, 113, 0, Math.PI * 2); g.stroke();
}

scene.environment = skyReflections(renderer);
scene.environmentIntensity = 0.75;
const sky = makeSky(); scene.add(sky);
const mountains = makeMountains(); scene.add(mountains);
const sun = new THREE.Vector3(0.35, 0.8, 0.45).normalize();
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0xb99a6a, 0.9); scene.add(hemi);
const LOOK = { coast: [0xbfe0fa, 0xfff6e6], desert: [0xe8cfae, 0xffe2b8], city: [0xc3d4ea, 0xfff3e2], industrial: [0xc4ccd2, 0xffead0] }; // fog, sunlight
const dl = new THREE.DirectionalLight(0xfff0d8, 3.2);
dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048); dl.shadow.bias = -0.0004;
Object.assign(dl.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
scene.add(dl, dl.target);

// ---------- road tiles (theme: desert | city) ----------
let theme = 'coast', tiles = [];
let weather = 'clear', timeOfDay = 'day';
function applyConditions() {
  const night = timeOfDay === 'night', sunset = timeOfDay === 'sunset';
  const base = LOOK[theme] || LOOK.coast;
  const skyAsset = skies[theme];
  scene.background = night ? new THREE.Color(0x07101f) : sunset ? new THREE.Color(0x8b5260) : (skyAsset ? skyAsset.photo : null);
  sky.visible = !night && !skyAsset; mountains.visible = !night && (theme === 'coast' || theme === 'desert');
  const fogHex = night ? 0x111a2b : sunset ? 0x6d5260 : base[0];
  scene.fog.color.setHex(weather === 'fog' ? (night ? 0x293142 : 0xb7c0c8) : weather === 'rain' ? (night ? 0x182332 : 0x9baebd) : fogHex);
  scene.fog.near = weather === 'fog' ? 35 : weather === 'rain' ? 65 : 120;
  scene.fog.far = Math.min(weather === 'fog' ? 250 : weather === 'rain' ? 430 : 700, perf.now.view); // haze hides the shorter road
  scene.fog.near = Math.min(scene.fog.near, scene.fog.far * 0.35);
  dl.intensity = night ? 0.38 : sunset ? 1.25 : 3.2;
  dl.color.setHex(night ? 0x9bbcff : sunset ? 0xffa16b : base[1]);
  hemi.intensity = night ? 0.32 : sunset ? 0.8 : 0.9;
  rainPoints.visible = weather === 'rain';
  if (player?.userData?.headlights) player.userData.headlights.forEach(l => { l.intensity = night ? 28 : 0; l.visible = night && perf.level > 0; });
}
const rainPositions = new Float32Array(260 * 3);
for (let i = 0; i < 260; i++) { rainPositions[i * 3] = (Math.random() - 0.5) * 38; rainPositions[i * 3 + 1] = Math.random() * 26 - 5; rainPositions[i * 3 + 2] = -Math.random() * 55; }
const rainGeometry = new THREE.BufferGeometry(); rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rainPoints = new THREE.Points(rainGeometry, new THREE.PointsMaterial({ color: 0xc8e5ff, size: 0.075, transparent: true, opacity: 0.58, depthWrite: false })); rainPoints.visible = false; camera.add(rainPoints);
function updateRain(dt) { if (weather !== 'rain' || (G.mode !== 'race' && G.mode !== 'count')) return; const a = rainGeometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) - 26 * dt; if (y < -7) { y = 20 + Math.random() * 7; a.setX(i, (Math.random() - 0.5) * 38); a.setZ(i, -Math.random() * 55); } a.setY(i, y); } a.needsUpdate = true; }
const drawnEnv = scene.environment;
function applySky(th) { // photographed sky for city and industrial, drawn sky elsewhere
  const s = skies[th];
  scene.background = s ? s.photo : null; scene.environment = s ? s.env : drawnEnv;
  scene.backgroundRotation.y = scene.environmentRotation.y = s ? Math.PI / 2 : 0;
  sky.visible = !s; mountains.visible = th === 'coast' || th === 'desert';
}
loadSkies(renderer, name => { if (name === theme) { applySky(theme); applyConditions(); } });
function buildTiles(th) {
  theme = th; scene.fog.color.setHex(LOOK[th][0]); dl.color.setHex(LOOK[th][1]); for (const t of tiles) scene.remove(t);
  applySky(th);
  tiles = Array.from({ length: TILES }, (_, i) => { const t = makeTile(th, i); th === 'coast' ? dressCoast(t, i) : decorate(t, th, i); addFlowers(t, th); addTrees(t, th); t.position.z = TILE - i * TILE; scene.add(t); fillHill(t); return t; });
  if (perf.level >= 2) tiles.forEach(enrich);
  thinPlants();
}
function thinPlants() { // fewer leaves and flowers on slower phones
  for (const t of tiles) t.traverse(o => { if (o.isInstancedMesh) { o.userData.full ??= o.count; o.userData.cast ??= o.castShadow; o.count = Math.round(o.userData.full * perf.now.plants); o.castShadow = o.userData.cast && perf.level === 3; } });
}
buildTiles('city');

const finish = makeFinish(GOAL); scene.add(finish.group);
// Trackside stunt ramps and speed-trap gates, positioned in track-local coordinates.
let stuntRamps = [], stuntGates = [], oilSlicks = [];
function clearStuntCourse() {
  for (const o of [...stuntRamps, ...stuntGates, ...oilSlicks]) scene.remove(o.mesh);
  stuntRamps = []; stuntGates = []; oilSlicks = [];
}
function buildStuntCourse(seed) {
  clearStuntCourse();
  const r = rng(seed ^ 0x51a7);
  for (const z of [-680, -1460, -2240]) {
    const x = r() > 0.5 ? -5.8 : 5.8, f = trackFrame(z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.65, 10), new THREE.MeshStandardMaterial({ color: 0xff7925, metalness: 0.25, roughness: 0.55 }));
    mesh.position.set(x + f.x, f.y + 0.45, z); mesh.rotation.set(f.pitch - 0.16, f.yaw, 0); scene.add(mesh);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.25, 0.08, 1.1), new THREE.MeshBasicMaterial({ color: 0xffdf72 }));
    stripe.position.set(0, 0.35, -3.8); stripe.rotation.set(0, 0, 0); mesh.add(stripe);
    stuntRamps.push({ x, z, mesh, used: false });
  }
  for (const z of [-1050, -1880, -2650]) {
    const f = trackFrame(z), group = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: 0x35c9ff, emissive: 0x063d55 });
    for (const x of [-8.3, 8.3]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5, 0.35), postMat); p.position.set(x, 2.5, 0); group.add(p); }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.35, 0.4), postMat); bar.position.y = 4.9; group.add(bar);
    group.position.set(f.x, f.y, z); group.rotation.set(f.pitch, f.yaw, 0); scene.add(group);
    stuntGates.push({ z, mesh: group, passed: false });
  }
  // Oil slicks create a visible risk/reward obstacle on the racing line.
  for (const [i, z] of [-430, -1160, -1840, -2520].entries()) {
    const x = [-6, -2, 2, 6][(i * 3 + (seed >>> 2)) % 4], f = trackFrame(z);
    const group = new THREE.Group();
    const oil = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.055, 28), new THREE.MeshStandardMaterial({ color: 0x10151c, roughness: 0.18, metalness: 0.55, transparent: true, opacity: 0.88 }));
    oil.position.y = 0.045; group.add(oil);
    const warning = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.075, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffa52e }));
    warning.rotation.x = Math.PI / 2; warning.position.y = 0.08; group.add(warning);
    group.position.set(f.x + x, f.y, z); group.rotation.y = f.yaw; scene.add(group);
    oilSlicks.push({ x, z, mesh: group, hit: false });
  }
}
const crowd = makeCrowd(GOAL); scene.add(crowd.group);
const coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.12, 20).rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 1, roughness: 0.3, emissive: 0x553300 });

// ---------- world & state ----------
let traffic = [], coinList = [], bots = [], player, room = '';
const remote = new Map();
const playerProfiles = new Map();
const G = { mode: 'menu', T: 0, cd: 0, raceMode: 'grandprix', driftTotal: 0, driftCombo: 1, driftTime: 0, elimTimer: 0, car: { x: 2, z: 0, v: 0, st: 0 }, airY: 0, airV: 0, punch: 0, coins: 0, over: 0, crashes: 0, hits: 0, ai: false, cool: 0, shake: 0, fin: {}, ids: [], idx: 0, send: 0, cash: 0, nitro: save.nitroStart ? 0.65 : 0.3, boost: false, warn: false, ammo: 0, reload: 0, immune: 0 };
// headlight glare makes oncoming cars readable from far away
const glareMat = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(1, 'rgba(255,230,150,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false }); })();
function addRaceNumber(car) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d'); const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true, depthWrite: false });
  const badge = new THREE.Sprite(material); badge.scale.set(0.56, 0.56, 1); badge.position.set(0, 1.92, 0);
  badge.renderOrder = 20; car.add(badge); car.userData.raceNumber = { canvas, ctx, texture, badge, value: null };
}
function setRaceNumber(car, number) {
  if (!car?.userData?.raceNumber) return;
  const tag = car.userData.raceNumber;
  if (tag.value === number) return;
  tag.value = number; const { ctx, canvas, texture } = tag;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(9,15,25,0.88)'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.roundRect(24, 24, 208, 208, 52); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 142px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 128, 133); texture.needsUpdate = true;
}
function trafficCar(t) {
  const mesh = makeCar(t.col, false, t.type);
  if (t.dir > 0) { // drives toward the player, so face it that way
    mesh.rotation.y = Math.PI;
    for (const x of [-0.6, 0.6]) { const s = new THREE.Sprite(glareMat); s.position.set(x, 0.65, t.type === 'bus' || t.type === 'truck' ? -t.len / 2 - 0.1 : -2.5); s.scale.setScalar(1.3); mesh.add(s); }
  }
  return mesh;
}
let popTimer;
function pop(text) { const p = $('#pop'); p.textContent = text; p.classList.remove('show'); void p.offsetWidth; p.classList.add('show'); clearTimeout(popTimer); popTimer = setTimeout(() => p.classList.remove('show'), 900); }
const impacts = [];
function collisionImpact(x, z, heavy = false, loud = true) { // loud: only when a player's car is involved
  fx.spark(x, z);
  if (loud) { sfx.crash(heavy); replay.sound(heavy); }
  const group = new THREE.Group(); group.position.set(x, 0.9, z); scene.add(group);
  const sparks = new THREE.Group(); group.add(sparks);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc34d, transparent: true });
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x555b63, transparent: true, opacity: 0.48 });
  for (let i = 0; i < (heavy ? 16 : 10); i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(heavy ? 0.12 : 0.085, 6, 5), sparkMat);
    p.position.set((Math.random() - 0.5) * 0.5, Math.random() * 0.5, (Math.random() - 0.5) * 0.5);
    p.userData.v = new THREE.Vector3((Math.random() - 0.5) * (heavy ? 9 : 6), Math.random() * 6 + 2, (Math.random() - 0.5) * 5);
    sparks.add(p);
  }
  const smoke = new THREE.Mesh(new THREE.SphereGeometry(heavy ? 0.7 : 0.48, 8, 7), smokeMat);
  smoke.scale.set(1, 0.65, 1); smoke.position.y = 0.15; group.add(smoke);
  impacts.push({ group, sparks, smoke, life: 0.55, max: 0.55 });
}
function updateImpacts(dt) {
  for (let i = impacts.length - 1; i >= 0; i--) {
    const fx = impacts[i]; fx.life -= dt;
    for (const p of fx.sparks.children) { p.position.addScaledVector(p.userData.v, dt); p.userData.v.y -= 12 * dt; p.scale.multiplyScalar(Math.max(0.01, 1 - dt * 2)); }
    const k = 1 - Math.max(0, fx.life) / fx.max;
    fx.smoke.scale.setScalar(1 + k * 2.2); fx.smoke.material.opacity = Math.max(0, 0.48 * (1 - k));
    if (fx.life <= 0) { scene.remove(fx.group); fx.group.traverse(o => { o.geometry?.dispose?.(); if (o.material && o.material !== fx.smoke.material) o.material.dispose?.(); }); fx.smoke.material.dispose(); impacts.splice(i, 1); }
  }
}
function buildWorld(seed) {
  const r = rng(seed);
  for (const o of [...traffic, ...coinList]) o.mesh && scene.remove(o.mesh);
  traffic = []; coinList = [];
  for (let l = 0; l < 4; l++) {
    const coming = l < 2, far = coming ? GOAL + LANE_V[l] * 90 : GOAL + 400; // oncoming cars travel toward you, so spawn them much farther out
    for (let z = -100 - r() * 60; z > -far; z -= coming ? 80 + r() * 150 : 60 + r() * 150) {
      const k = r(), type = coming && k < 0.08 ? 'bus' : coming && k < 0.16 ? 'truck' : k < 0.5 ? 'sport' : k < 0.75 ? 'sedan' : 'suv';
      traffic.push({ x: LANES[l], v: LANE_V[l], z0: z, type, len: CAR_LEN[type], dir: coming ? 1 : -1, col: COLORS[(r() * COLORS.length) | 0], mesh: null, passed: false, near: false });
    }
  }
  for (let z = -60; z > -GOAL + 40; z -= 60 + r() * 50) { const x = LANES[(r() * 4) | 0]; for (let n = 0; n < 5; n++) coinList.push({ x, z: z - n * 6, mesh: null, got: false }); }
}
const tz = t => t.z0 + t.dir * t.v * G.T; // traffic is a pure function of race time, so every player sees the same cars
function setPlayer(idx, k = myCar(), car = save.car) { if (player) scene.remove(player); const paintIndex = save.paint?.[car] ?? 0; const paintOwned = save.paintOwned?.[car] || [0]; const palette = [null, 0xe52b35, 0x1677ff, 0x75e044, 0x202638, 0xf1f2f4, 0xffbd32]; const paint = paintOwned.includes(paintIndex) ? palette[paintIndex] : null; player = makeCar(paint ?? k.color, true, k.type, true, k.name); addRaceNumber(player); if (save.gun) addBarrels(player); player.userData.headlights = [-0.62, 0.62].map(x => { const l = new THREE.PointLight(0xc9e0ff, 0, 58, 2); l.position.set(x, 1.05, -2.1); player.add(l); return l; }); scene.add(player); applyConditions(); }
const gun = makeGun(scene, GOAL, LANES, trackFrame);
const mines = makeMines(scene, trackFrame);
const powers = makePowerups(scene, LANES);
buildWorld(7); setPlayer(0);
// ---------- home showroom ----------
const SHOW = GARAGE.map((car, i) => ({ car, i })).filter(x => CAR_MODELS[x.car.name]).slice(0, 4);
const studio = makeShowroom(renderer, n => {
  const { car, i } = SHOW[n], best = key => Math.max(...GARAGE.map(x => x[key]));
  const status = save.car === i ? 'Your car' : (save.owned || [0]).includes(i) ? 'In your garage' : 'Locked';
  $('#showcase').innerHTML = `<h3>${car.name}</h3><p>${status}</p>` +
    [['Top speed', 'max'], ['Acceleration', 'acc'], ['Handling', 'grip']].map(([label, key]) => `<div>${label}<i><b style="width:${car[key] / best(key) * 100}%"></b></i></div>`).join('') +
    `<nav aria-label="Showroom cars">${SHOW.map((x, k) => `<button data-show="${k}" aria-label="${x.car.name}" aria-pressed="${k === n}"></button>`).join('')}</nav>`;
});
const buildStudio = () => studio.build(SHOW.map(({ car, i }) => {
  const paint = (save.paintOwned?.[i] || [0]).includes(save.paint?.[i]) ? [null, 0xe52b35, 0x1677ff, 0x75e044, 0x202638, 0xf1f2f4, 0xffbd32][save.paint[i]] : null;
  return { name: car.name, color: paint ?? car.color };
}));
$('#showcase').onclick = e => { const k = e.target.dataset.show; if (k !== undefined) studio.show(+k); };
buildStudio();
const showNewModels = () => { buildStudio(); clearThumbs(); if (!$('#garage').hidden) garage.refresh(); else if (G.mode === 'menu') setPlayer(G.idx); };
// The branded boot screen is in index.html, so it appears before this module and 3D assets load.
const cover = document.querySelector('#boot-screen');
let bootFallback;
const reveal = () => {
  showNewModels();
  if (!cover?.isConnected) return;
  cover.querySelector('.boot-track i').style.transform = 'scaleX(1)';
  cover.querySelector('.boot-foot b').textContent = '100%';
  cover.style.transition = 'opacity .45s ease, transform .45s ease';
  cover.style.opacity = '0'; cover.style.transform = 'scale(1.025)';
  clearTimeout(bootFallback);
  setTimeout(() => cover.remove(), 480);
};
if (cover) bootFallback = setTimeout(reveal, 20000); // safety fallback for slow or unavailable model downloads
Promise.all([loadModels(), loadCar(GARAGE[save.car || 0]?.name), ...SHOW.map(x => loadCar(x.car.name))]).finally(() => bootShown.then(reveal)).then(() => { return loadGarageCars(showNewModels); }).catch(err => console.warn('Car model loading failed.', err));

const police = makePolice(scene, { makeCar, lanes: LANES, siren: sfx.siren, frame: z => trackFrame(z) });
let restore = [];
const replay = makeReplay({
  scene, camera, trackX, trackY, canvas: renderer.domElement, player: () => player,
  sfx: { crash: sfx.crash, engine: speed => sfx.engine(speed, speed > 0, false), quiet: sfx.quiet },
  audioTrack: () => recordOut?.stream.getAudioTracks()[0]?.clone(),
  cars: () => [player, ...bots.map(b => b.mesh), ...traffic.map(t => t.mesh), ...[...remote.values()].map(r => r.mesh), ...police.meshes()],
  stage(p) { // keep road, sky and sunlight around the replayed car
    for (const t of tiles) {
      t.position.z -= Math.round((t.position.z - (p.z - TILE * 1.5)) / (TILE * TILES)) * TILE * TILES;
      const f = trackFrame(t.position.z);
      t.position.x = f.x; t.position.y = f.y; t.rotation.set(f.pitch, f.yaw, 0); t.visible = true;
    }
    sky.position.copy(camera.position); mountains.position.set(camera.position.x, 0, camera.position.z);
    dl.position.set(p.x + sun.x * 60, p.y + sun.y * 60, p.z + sun.z * 60); dl.target.position.copy(p);
  },
  open() {
    const hide = [$('#hud'), $('#end'), $('#pause'), slipHud, fx.view];
    restore = hide.map(el => [el, el.hidden]); for (const el of hide) el.hidden = true;
    for (const k of coinList) if (k.mesh) k.mesh.visible = false;
    confetti(false);
  },
  close() { for (const [el, hidden] of restore) el.hidden = hidden; last = performance.now(); }
});
for (const b of document.querySelectorAll('[data-replay]')) b.onclick = () => replay.open();
function begin(seed, ids, th = 'desert', vsComputer = false, duel = null) {
  if (replay.active) replay.close(); // the host can start while you watch a replay
  replay.clear();
  if (th !== theme) buildTiles(th);
  buildWorld(seed); if (ids.length > 1) traffic = []; buildStuntCourse(seed); gun.reset(seed); mines.clear(); powers.reset(rng(seed + 99), GOAL); G.stage = null; G.combo = G.comboT = G.slow = 0;
  Object.assign(G, { ammo: owned(save).length ? (save.extraAmmo ? 3 : 1) : 0, reload: 0, immune: 0 }); // Ammo Pack adds starting shots
  for (const b of bots) scene.remove(b.mesh); bots = [];
  for (const id of [...remote.keys()]) dropRemote(id);
  G.ids = [...ids].sort(); G.idx = Math.max(0, G.ids.indexOf(net.id));
  MAX_CRASH = LIVES[settings().difficulty] || 5;
  Object.assign(G, { T: 0, cd: 3, coins: 0, over: 0, crashes: 0, crashes: 0, hits: 0, rams: 0, ramWait: 0, survived: false, ai: vsComputer, cool: 0, shake: 0, fin: {}, mode: 'count' });
  Object.assign(G, { nitro: save.nitroStart ? 0.65 : 0.3, boost: false, warn: false, duel, seed, track: [], sliding: false, punch: 0, driftTotal: 0, driftCombo: 1, driftTime: 0, elimTimer: 0, nearMisses: 0, nearScore: 0, draftTime: 0, draftScore: 0, hornDown: false, airY: 0, airV: 0, airtime: 0, jumps: 0, jumpScore: 0, speedTrapBest: 0, oilHits: 0, raceMode: duel ? 'duel' : (ids.length > 1 ? 'online' : selectedMode), online: ids.length > 1, me: net.id, out: {}, won: false });
  applyConditions();
  police.reset(GOAL);
  Object.assign(G.car, { x: vsComputer ? LANES[2] : LANES[G.idx % 4], z: 0, v: 0, st: 0, vx: 0 });
  setPlayer(G.idx);
  if (duel) { // 1-on-1: the challenged driver starts beside you
    const mesh = makeCar(duel.color, false, 'sport'); mesh.position.set(LANES[3], 0, 0); scene.add(mesh); // opponents use the same -Z-facing geometry as traffic
    if (duel.ghost) mesh.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity *= 0.5; o.castShadow = false; } });
    addRaceNumber(mesh); bots.push({ ...duel, mesh, x: LANES[3], lane: LANES[3], z: 0, v: 0, think: 0, hit: 0, finishTime: null });
  } else if (G.ai && G.raceMode === 'boss') {
    const x = LANES[1], z = -12, mesh = makeCar(0x9b42ff, false, 'sport');
    addRaceNumber(mesh); mesh.position.set(x, 0, z); scene.add(mesh);
    const scale = ({ easy: 0.94, normal: 1.08, hard: 1.2, expert: 1.3 })[settings().difficulty] || 1.08;
    bots.push({ name: 'OVERLORD', color: 0x9b42ff, top: 82 * scale, acc: 30 * scale, mesh, x, lane: x, z, v: 0, think: 0.2, hit: 0, finishTime: null, boss: true });
  } else if (G.ai && G.raceMode !== 'police') { // 3 x 4 starting grid; you start on the back row
    const grid = [-14, -7, 0].flatMap(z => LANES.map(x => ({ x, z }))).filter(p => !(p.z === 0 && p.x === LANES[2]));
    const difficultyScale = ({ easy: 0.82, normal: 1, hard: 1.16, expert: 1.25 })[settings().difficulty] || 1;
    RIVALS.forEach((d, i) => { const { x, z } = grid[i], mesh = makeCar(d.color, false, 'sport'); addRaceNumber(mesh); mesh.position.set(x, 0, z); scene.add(mesh); bots.push({ ...d, top: d.top * difficultyScale, acc: d.acc * difficultyScale, mesh, x, lane: x, z, v: 0, think: Math.random() * 0.4, hit: 0, finishTime: null }); });
  }
  clearTimeout(endTimer); confetti(false); lastBeep = 0;
  for (const el of document.querySelectorAll('.ov, #chip')) el.hidden = true; // a guest can be on any screen when the host starts
  $('#hud').hidden = false;
}

// ---------- networking ----------
const say = s => ($('#msg').textContent = s);
const net = new Net({
  error: e => say('Multiplayer: ' + (e?.message || 'connection issue')),
  lobby: (players, ids = []) => (publishProfile(), G.online && G.ids.filter(id => !ids.includes(id)).forEach(playerLeft), say(`Connected to room. Players: ${players}/4\n${rosterLine(ids)}\nWaiting for the host to start the race…`)),
  hostLeft: () => {
    if (G.online) G.ids.filter(id => id !== G.me).forEach(playerLeft);
    net.close(); // the room is gone, so leave it cleanly
    say('The host left the room.'); if (G.mode === 'race' || G.mode === 'count') pop('HOST LEFT · FINISH THE RACE SOLO');
  },
  peers: n => {
    publishProfile();
    if (net.host) {
      say(`Room code: ${room}. Share it with friends.\nPlayers: ${n}/4\n${rosterLine(net.ids())}`);
      $('#go').disabled = n < 2;
      $('#go').textContent = n < 2 ? 'Waiting for another player…' : `Start race · ${n}/4 players`;
    }
  },
  msg: m => {
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (m.t === 'profile') {
      if (typeof m.id === 'string' && !playerProfiles.has(m.id)) sfx.join();
      if (typeof m.id === 'string') playerProfiles.set(m.id, { name: String(m.name || 'PLAYER').slice(0, 18), avatar: String(m.avatar || '🏁').slice(0, 180) });
      if (G.mode === 'menu' && net.active) say(`Room code: ${room || '—'}\nPlayers: ${net.ids().length}/4\n${rosterLine(net.ids())}`);
    } else if (m.t === 'lobby') {
      say(`Connected to room. Players: ${m.players}/4\n${rosterLine(m.ids || [])}\nWaiting for the host to start the race…`);
    } else if (m.t === 's') {
      // only cars from the race you are in (late packets from the last one are ignored)
      if (!inMyRace(m) || G.out[m.id] || !Number.isFinite(m.x) || !Number.isFinite(m.z)) return;
      let r = remote.get(m.id);
      if (!r) { const mesh = makeCar(m.c, false, 'sport'); addRaceNumber(mesh); scene.add(mesh); r = { mesh, x: m.x, z: m.z }; remote.set(m.id, r); }
      Object.assign(r, { tx: m.x, tz: m.z, yaw: m.yaw, sp: m.sp, seen: performance.now() });
    } else if (m.t === 'start') { if (m.ids?.includes(net.id)) begin(m.seed, m.ids, m.theme); }
    else if (m.t === 'shot') { if (m.to === net.id && G.mode === 'race' && G.immune <= 0 && !powers.shielded()) { G.car.v *= 0.45; G.shake = 1.2; G.immune = 4; pop('YOU WERE HIT!'); sfx.hit(); } }
    else if (m.t === 'ram') { if (m.to === net.id && G.mode === 'race' && G.ramWait <= 0 && !powers.shielded()) { G.ramWait = 1.5; G.car.x = clamp(G.car.x + m.dir * 2.2, -8.7, 8.7); takeRam(); pop('YOU WERE RAMMED!'); } }
    else if (m.t === 'fin') { if (inMyRace(m)) { G.fin[m.id] = m.time; renderResults(); lateFinish(m.time); } }
    else if (m.t === 'out') { if (inMyRace(m)) { G.out[m.id] = 'Wrecked'; dropRemote(m.id); renderResults(); } }
  },
  leave: id => { sfx.leave(); playerLeft(id); }
});
function publishProfile() {
  if (!net.active) return;
  const u = current();
  net.send({ t: 'profile', id: net.id, name: u.name || 'PLAYER', avatar: u.avatar === 'google' ? '🌐' : (u.avatar || '🏁') });
}
function rosterLine(ids = []) {
  return ids.map(id => {
    const p = playerProfiles.get(id);
    const own = id === net.id;
    const u = own ? current() : p;
    return `${u?.avatar || '🏁'} ${u?.name || (own ? 'YOU' : 'Joining…')}`;
  }).join('  ·  ');
}
function dropRemote(id) { const r = remote.get(id); if (r) { scene.remove(r.mesh); remote.delete(id); } } // the name stays for the results table
function inMyRace(m) { return G.online && G.mode !== 'menu' && m.r === G.seed && m.id !== G.me && G.ids.includes(m.id); }
function playerLeft(id) {
  dropRemote(id);
  if (G.online && G.ids.includes(id) && !(id in G.fin)) { G.out[id] ||= 'Left'; renderResults(); }
}
function raceTitle(place) { return place === 1 ? '🏆 YOU WIN!' : `🏁 YOU FINISHED ${['', '1st', '2nd', '3rd'][place] || place + 'th'}`; }
function lateFinish(time) { // a faster rival's result can arrive just after yours
  if (G.mode !== 'end' || !(G.me in G.fin) || time >= G.T) return;
  const place = 1 + Object.values(G.fin).filter(t => t < G.T).length, title = raceTitle(place);
  if (G.won) { G.won = false; save.wins--; }
  if (save.history[0]) save.history[0].place = place;
  persist();
  $('#etitle').textContent = $('#count').textContent = title;
}
function renderResults() {
  const rows = Object.entries(G.fin).map(([id, time]) => ({
    name: id === G.me || id === 'me' ? 'YOU' : (playerProfiles.get(id)?.name || (bots.some(b => b.name === id) ? id : 'PLAYER')),
    time, dnf: false
  }));
  if (G.ai) {
    for (const bot of [...bots].sort((a, b) => a.z - b.z)) if (bot.finishTime === null) rows.push({ name: bot.name, time: Infinity, dnf: true, out: bot.wrecked, z: bot.wrecked ? 1 : bot.z });
  }
  if (G.online) for (const id of G.ids) if (id !== G.me && !(id in G.fin)) {
    rows.push({ name: playerProfiles.get(id)?.name || 'PLAYER', time: Infinity, dnf: true, status: G.out[id], z: G.out[id] ? 1 : remote.get(id)?.z ?? 0 });
  }
  if ((G.ai || G.mode === 'end') && !rows.some(r => r.name === 'YOU')) rows.push({ name: 'YOU', time: Infinity, dnf: true, z: G.car.z });
  rows.sort((a, b) => (a.time === b.time ? (a.z || 0) - (b.z || 0) : a.time - b.time)); // unfinished cars rank by distance
  const you = rows.findIndex(r => r.name === 'YOU'), show = rows.map((r, i) => i).filter(i => i < 4 || i === you); // top 4 plus you
  $('#res').replaceChildren(...show.map(i => {
    const r = rows[i], li = document.createElement('li');
    if (r.name === 'YOU') li.className = 'me';
    for (const text of [i + 1, r.name, r.dnf ? r.status || (r.out ? 'Wrecked' : r.name === 'YOU' ? 'DNF' : 'Racing') : fmt(r.time)]) li.appendChild(document.createElement('span')).textContent = text; // names come from other players
    return li;
  }));
}
// ---------- input ----------
const keys = {}, touch = { gas: false, brake: false, nitro: false, horn: false, steer: null };
addEventListener('keydown', e => (keys[e.code] = true)); addEventListener('keyup', e => (keys[e.code] = false));
const held = (el, k) => { el.addEventListener('pointerdown', e => { e.preventDefault(); touch[k] = true; }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => (touch[k] = false)); };
held($('#gas'), 'gas'); held($('#brake'), 'brake'); held($('#nitro'), 'nitro'); held($('#horn'), 'horn');
const wheel = $('#wheel'); let sx = 0;
wheel.addEventListener('pointerdown', e => { wheel.setPointerCapture(e.pointerId); sx = rotated.matches ? e.clientY : e.clientX; touch.steer = 0; });
wheel.addEventListener('pointermove', e => { if (touch.steer === null) return; touch.steer = clamp(((rotated.matches ? e.clientY : e.clientX) - sx) / 50, -1, 1); wheel.style.transform = `rotate(${touch.steer * 100}deg)`; });
for (const ev of ['pointerup', 'pointercancel']) wheel.addEventListener(ev, () => { touch.steer = null; wheel.style.transform = ''; });
let castInput = { gas:false, brake:false, nitro:false, horn:false, steer:0 };
const tvReceiverMode = new URLSearchParams(location.search).has('tv');
window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.data?.type !== 'highway-rush-gamepad') return;
  if (e.data.cmd === 'autostart') { // a phone just paired: leave the home screen and race
    if (G.mode === 'menu') { $('#login').hidden = true; $('#solo').click(); }
    return e.source?.postMessage({ type: 'highway-rush-state', racing: G.mode !== 'menu' }, location.origin);
  }
  if (e.data.cmd) return padCommand(e.data.cmd);
  const v = e.data.input || {};
  castInput = { gas:!!v.gas, brake:!!v.brake, nitro:!!v.nitro, horn:!!v.horn, steer:clamp(Number(v.steer)||0,-1,1) };
  touch.horn = castInput.horn;
});
if (tvReceiverMode) document.body.classList.add('tv-receiver-mode');
// Commands from the paired phone gamepad.
function padCommand(cmd) {
  if (!osc) initAudio();
  if (cmd.startsWith('text:')) return typeText(cmd.slice(5));
  if (['up', 'down', 'left', 'right', 'ok'].includes(cmd)) return isDriving() ? undefined : nav(cmd);
  if (replay.active) { if (['pause', 'start', 'back', 'home'].includes(cmd)) replay.close(); return; }
  if (cmd === 'back') { if (isDriving()) $('#pbtn').click(); else nav('back'); return; }
  if (cmd === 'home') return goHome();
  const paused = !$('#pause').hidden;
  if (cmd === 'fire') fire();
  else if (cmd === 'swap') swapWeapon();
  else if (cmd.startsWith('weapon:')) { const k = cmd.slice(7); if (owned(save).includes(k)) { save.weapon = k; persist(); hudWait = 0; } }
  else if (cmd === 'camera') nextCam();
  else if (cmd === 'pause') { if (paused) $('#resume').click(); else if (isDriving()) $('#pbtn').click(); }
  else if (cmd === 'start') {
    if (paused) $('#resume').click();
    else if (!$('#end').hidden) $('#retry').click();
    else if (G.mode === 'menu') $('#solo').click();
  }
}
const isDriving = () => (G.mode === 'race' || G.mode === 'count') && $('#pause').hidden && $('#end').hidden && !replay.active;
function goHome() {
  if (!$('#end').hidden) $('#menu2').click();
  else if (G.mode !== 'menu') { if ($('#pause').hidden) $('#pbtn').click(); $('#quit').click(); }
  else for (let i = 0; i < 5 && back(); i++);
  setTimeout(ensureFocus, 150);
}
if (tvReceiverMode) setInterval(() => { // tell the phone which pad to show
  const drive = isDriving();
  if (drive) clearFocus(); else ensureFocus();
  parent.postMessage({ type: 'highway-rush-state', drive, text: drive ? null : textField()?.value ?? null }, location.origin);
}, 300);
const readInput = () => ({
  gas: touch.gas || castInput.gas || keys.ArrowUp || keys.KeyW,
  brake: touch.brake || castInput.brake || keys.ArrowDown || keys.KeyS || keys.Space,
  nitro: touch.nitro || castInput.nitro || keys.ShiftLeft || keys.ShiftRight || keys.KeyN,
  steer: clamp((touch.steer ?? (castInput.steer || ((keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0)))) * settings().sensitivity / 100, -1, 1)
});

// ---------- audio ----------
let audioKey = '', osc, vol, ac, lastBeep = 0, endTimer, music, musicGain, recordOut;
// Which page is on screen. The pause menu counts as part of the race, so pausing keeps the song.
function pageName() {
  if (replay.active) return 'replay';
  const open = [...document.querySelectorAll('.ov:not([hidden])')].map(el => el.id).filter(id => id !== 'menu' && id !== 'pause');
  if (open.length) return open[open.length - 1];
  return G.mode === 'race' || G.mode === 'count' || G.mode === 'paused' ? 'race' : 'home';
}
function syncAudioSettings() {
  if (!ac || !musicGain) return;
  const s = settings(), racing = (G.mode === 'race' || G.mode === 'count') && $('#pause').hidden && !replay.active;
  const level = s.musicEnabled ? (s.musicVolume / 100) * 0.72 : 0;
  const target = level * (racing ? 0.35 : 1);
  // On the TV pairing screen that page plays the music, so the game behind it stays quiet.
  const covered = tvReceiverMode && window.parent !== window && window.parent.document.querySelector('#pair')?.hidden === false;
  if (covered || document.hidden) music.pause(); else { music.show(pageName()); music.resume(); }
  const key = `${target}|${ac.state}`;
  if (key === audioKey) return;
  audioKey = key;
  musicGain.gain.cancelScheduledValues(ac.currentTime);
  musicGain.gain.setTargetAtTime(target, ac.currentTime, 0.18);
  try { localStorage.setItem('hr_music_level', level); } catch {}
  if (ac.state === 'suspended' && s.musicEnabled) ac.resume().catch(() => {});
}
function saveSettings() { save.settings = { ...settings() }; persist(); syncAudioSettings(); }
function initAudio() { // a TV browser without full audio support must never block the race
  try { setupAudio(); } catch (e) { console.warn('Audio unavailable', e); }
}
function setupAudio() {
  if (osc) { if (ac.state === 'suspended') ac.resume().catch(() => {}); syncAudioSettings(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  osc = true;
  sfx.initSfx(ac, () => (settings().sfxEnabled ? settings().sfxVolume / 100 : 0));
  musicGain = ac.createGain(); musicGain.gain.value = 0; musicGain.connect(ac.destination);
  music = createMusic(ac, musicGain);
  try { // a copy of everything you hear, for saved replay clips
    recordOut = ac.createMediaStreamDestination(); musicGain.connect(recordOut); sfx.tapInto(recordOut);
  } catch (e) { console.warn('Clip sound unavailable', e); }
  setInterval(syncAudioSettings, 200); // follows page changes, also while paused
  syncAudioSettings();
}
// Start the soundtrack as the app opens (the Android app allows it). A web browser
// blocks autoplay, so there the first tap or key press starts it.
initAudio();
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, () => {
  if (!osc || ac.state === 'suspended' || music?.waiting) { audioKey = ''; initAudio(); }
});

sfx.bindUi();
// No sound or music while the app is in the background.
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) { music?.pause(); ac.suspend().catch(() => {}); } else { ac.resume().catch(() => {}); syncAudioSettings(); }
});

// ---------- game loop ----------
function rumble(p) { // camera shake, thud, phone and gamepad vibration
  G.shake = Math.max(G.shake, Math.min(1.8, p));
  if (p >= 0.7) sfx.rumble(p);
  if (!settings().vibrationEnabled) return;
  navigator.vibrate?.(p > 1.2 ? [180, 40, 120, 40, 80] : p > 0.7 ? [110, 30, 70] : 35);
  for (const g of navigator.getGamepads?.() || []) g?.vibrationActuator?.playEffect('dual-rumble', { duration: 250 * p, strongMagnitude: Math.min(1, p * 0.7), weakMagnitude: Math.min(1, p) }).catch(() => {});
}
function takeRam() { // every second ram you take counts as one crash
  if (powers.shielded()) return;
  G.car.v *= 0.82; if (++G.rams % 2 === 0) G.crashes++;
  rumble(1.3);
}
const RIVAL_LIVES = 6;
function damage(b, by) {
  if (b.ghost || b.eliminated || (b.dmg = (b.dmg || 0) + 1) < RIVAL_LIVES) return;
  b.eliminated = b.wrecked = true; scene.remove(b.mesh);
  collisionImpact(b.x, b.z, true, by === 'YOU'); pop(`${by} WRECKED ${b.name}!`);
}
function rivalFights(dt) { // computer drivers attack whoever is alongside
  const live = bots.filter(b => !b.eliminated && !b.ghost && b.finishTime === null);
  const rate = 0.4 + (RAM[settings().difficulty] ?? 0.35) * 0.6;
  for (const a of live) {
    if (a.eliminated) continue;
    a.wait = (a.wait || 0) - dt; a.attack = (a.attack || 0) - dt;
    if (a.attack <= 0) a.prey = null;
    if (!a.prey && a.wait <= 0 && G.T > 4 && Math.random() < rate * dt) {
      a.prey = live.find(o => o !== a && !o.eliminated && Math.abs(o.z - a.z) < 6 && Math.abs(o.x - a.x) < 5.5) || null;
      a.attack = 1.2;
    }
    const o = a.prey;
    if (!o || o.eliminated) continue;
    a.lane = o.x; a.x += clamp(o.x - a.x, -6 * dt, 6 * dt);
    if (Math.abs(o.x - a.x) < 2.5 && Math.abs(o.z - a.z) < 4.9) {
      const side = Math.sign(o.x - a.x) || (o.x < 0 ? 1 : -1);
      o.x = o.lane = clamp(o.x + side * 2.4, -8.7, 8.7); o.v *= 0.68; o.crash = 0.9; a.v *= 0.95;
      a.prey = null; a.wait = 3;
      const near = Math.abs(a.z - G.car.z);
      if (near < 60) collisionImpact((a.x + o.x) / 2, (a.z + o.z) / 2, false, false); // computer vs computer: silent
      damage(o, a.name);
    }
  }
}
// Rapier has already exchanged the momentum; this adds the sideways knock, effects and scoring.
function trafficHit(t, c, speedBefore) {
  if (G.cool > 0) return;
  G.cool = 0.38;
  const z = tz(t), side = Math.sign(c.x - t.x) || (c.x <= 0 ? -1 : 1);
  if (powers.shielded()) { t.vx = -side * 16; c.v = speedBefore; sfx.deflect(); collisionImpact((c.x + t.x) / 2, (c.z + z) / 2, false); return; }
  const headOn = t.dir > 0, rearEnd = !headOn && c.z - z > t.len / 2 + 1;
  t.vx = -side * (headOn ? 12 : 8); c.vx += side * (headOn ? 5 : 2.5);
  c.v = Math.max(c.v, speedBefore * (headOn ? 0.35 : 0.5)); // never stop dead
  if (headOn) { G.crashes++; G.comboT = 0; pop('HARD COLLISION!'); }
  else if (rearEnd) { G.hits++; pop('REAR-END HIT · CAR PUSHED ASIDE'); }
  collisionImpact((c.x + t.x) / 2, (c.z + z) / 2, headOn);
  rumble(headOn ? 1.6 : 1);
}
function drive(dt) {
  const c = G.car, i = readInput();
  G.T += dt; G.cool -= dt;
  if (G.raceMode === 'elimination') {
    G.elimTimer += dt;
    if (G.elimTimer >= 15) {
      G.elimTimer = 0;
      const active = bots.filter(b => !b.eliminated && b.finishTime === null);
      const slowest = [...active, { isPlayer: true, z: G.car.z }].sort((a, b) => b.z - a.z)[0];
      if (slowest?.isPlayer) { pop('ELIMINATED!'); end('eliminated'); return; }
      if (slowest) { slowest.eliminated = true; scene.remove(slowest.mesh); pop(`${slowest.name} ELIMINATED!`); sfx.eliminated(); }
      if (active.length === 1) pop('FINAL RIVAL!');
    }
  }
  const k = myCar();
  const hornHeld = !!(touch.horn || keys.KeyH);
  if (hornHeld && !G.hornDown && G.mode === 'race') { sfx.horn(); }
  G.hornDown = hornHeld;
  const wasBoost = G.boost;
  G.boost = !!i.nitro && G.nitro > 0 && (G.boost || G.nitro > 0.15);
  G.nitro = clamp(G.nitro + (G.boost ? -(0.3 - k.nitro * 0.05) : 0.02) * dt, 0, 1);
  if (G.boost && !wasBoost) sfx.nitro();
  // Slipstream: draft directly behind a rival or same-direction traffic to gain speed and nitro.
  const draftTargets = [...bots.filter(b => !b.eliminated), ...traffic.filter(t => !t.gone && t.dir < 0)];
  slipstream = draftTargets.some(v => {
    const dz = c.z - (v.z ?? tz(v));
    return dz > 5 && dz < 27 && Math.abs(c.x - v.x) < 1.65 && c.v > 24;
  });
  if (slipstream && G.mode === 'race') {
    c.v += 7.5 * dt;
    G.nitro = Math.min(1, G.nitro + 0.035 * dt);
    G.draftTime = (G.draftTime || 0) + dt;
    G.draftScore = (G.draftScore || 0) + Math.round(c.v * 0.8 * dt);
  }
  const top = k.max * SPEED * (G.boost ? 1.25 : 1);
  c.v += i.gas || G.boost ? k.acc * SPEED * (G.boost ? 2 : 1) * (1 - c.v / (top * 1.15)) * dt : -5 * dt;
  const turning = Math.abs(i.steer) > 0.35;
  if (i.brake && turning && c.v > 25) G.sliding = true;
  if (!turning || c.v < 18 || G.boost || Math.abs(c.x) >= 8.6) G.sliding = false;
  if (i.brake) c.v -= (G.sliding ? 8 : 45) * dt;
  c.v = clamp(c.v, 0, Math.max(top, Math.min(c.v, k.max * SPEED * 1.25) - 20 * dt)); // boost speed fades out smoothly
  c.st += (i.steer - c.st) * Math.min(1, dt * 8);
  const slide = G.sliding ? 0.65 : 1, wet = weather === 'rain' ? 0.78 : 1;
  const steerVx = c.st * 14.4 * Math.min(1, c.v / 18) * (1 - (c.v / MAXV) * 0.35) * k.grip * slide * wet
    - (curveAt(-c.z) / 0.0005) * (c.v / MAXV) ** 2 * 2.8; // corners push you outward
  const speedBefore = c.v;
  const touched = physics.step(dt, c, { steerVx, grip: (G.sliding ? 3.5 : 10) * wet * k.grip, traffic, tz, airborne: G.airY >= 1.15, shielded: powers.shielded() });
  for (const t of touched) trafficHit(t, c, speedBefore);
  if (Math.abs(c.x) > 8.6) { c.v *= 1 - 0.8 * dt; G.shake = Math.max(G.shake, 0.3); }
  // Stunt ramps launch the car; airborne time is simulated with gravity and a clean landing reward.
  if (G.airY > 0 || G.airV > 0) {
    G.airV -= 19 * dt; G.airY = Math.max(0, G.airY + G.airV * dt);
    if (G.airY === 0 && G.airtime > 0) {
      const score = Math.round(G.airtime * 420 + c.v * 2);
      G.jumpScore += score; G.nitro = Math.min(1, G.nitro + Math.min(0.2, G.airtime * 0.035));
      pop(`CLEAN LANDING · +${score} STUNT PTS`); sfx.land(); G.airtime = 0; G.airV = 0;
    } else G.airtime += dt;
  }
  for (const ramp of stuntRamps) {
    if (!ramp.used && Math.abs(c.z - ramp.z) < 7 && Math.abs(c.x - ramp.x) < 2.8 && c.v > 28) {
      ramp.used = true; G.airV = 8.5 + Math.min(4, c.v * 0.045); G.airY = 0.05; G.jumps++;
      G.shake = 0.45; pop('RAMP HIT · AIRBORNE!'); sfx.jump();
    }
  }
  for (const gate of stuntGates) if (!gate.passed && c.z <= gate.z) {
    gate.passed = true; const speed = Math.round(c.v * 3.6); G.speedTrapBest = Math.max(G.speedTrapBest, speed);
    const reward = Math.max(0, speed - 120) * 2; G.jumpScore += reward; G.nitro = Math.min(1, G.nitro + Math.min(0.12, reward / 5000));
    pop(`SPEED TRAP · ${speed} KM/H · +${reward} PTS`); sfx.camera();
  }
  for (const slick of oilSlicks) if (!slick.hit && G.airY < 0.8 && Math.abs(c.z - slick.z) < 4.5 && Math.abs(c.x - slick.x) < 2.15) {
    slick.hit = true; G.oilHits++; c.v *= 0.78;
    c.st = clamp(c.st + (c.x < slick.x ? -0.72 : 0.72), -1, 1);
    G.shake = Math.max(G.shake, 0.65); pop('OIL SLICK! STEERING LOST'); sfx.oil();
    if (settings().vibrationEnabled && navigator.vibrate) navigator.vibrate(100);
  }
  const drifting = G.sliding && Math.abs(c.st) > 0.28;
  if (drifting) {
    // Build a drift charge only while the car is moving quickly and the driver is holding a controlled slide.
    driftCharge = Math.min(1, driftCharge + dt * (0.22 + Math.abs(c.st) * 0.2));
    G.driftTime += dt; G.driftCombo = Math.min(5, 1 + Math.floor(G.driftTime / 1.1));
    G.driftTotal += Math.round(c.v * Math.abs(c.st) * G.driftCombo * dt * 2.2);
    G.nitro = Math.min(1, G.nitro + (0.035 + Math.abs(c.st) * 0.055) * dt);
    $('#driftHud').hidden = false; $('#driftHud').textContent = `DRIFT ×${G.driftCombo}  ${Math.floor(G.driftTotal).toLocaleString()} PTS`;
  } else {
    if (G.driftTime > 0.45 && driftCharge > 0.12) {
      const earned = Math.min(0.22, driftCharge * 0.2);
      G.nitro = Math.min(1, G.nitro + earned);
      pop(`DRIFT BANKED · +${Math.round(earned * 100)}% NITRO`);
      sfx.drift(G.driftCombo);
    }
    driftCharge = 0; G.driftTime = 0; G.driftCombo = 1; $('#driftHud').hidden = true;
  }
  while (G.track.length <= G.T * 5) G.track.push([Math.round(c.x * 10), Math.round(c.z * 10)]); // 5 samples a second, for ghost challenges
  const warned = G.warn;
  G.warn = false;
  G.reload -= dt; G.immune -= dt; G.ramWait -= dt;
  if (gun.pickup(c)) {
    if (!owned(save).length) { pop('🔒 UNLOCK A WEAPON IN THE ARMOURY'); sfx.error(); }
    else { G.ammo = Math.min(MAX_AMMO, G.ammo + CRATE_AMMO); pop(`AMMO LOADED · ${G.ammo}`); sfx.load(); }
  }
  for (const t of traffic) {
    if (t.gone) continue;
    const z = tz(t), dx = Math.abs(t.x - c.x);
    if (t.dir > 0 && dx < 2.4 && c.z - z > 0 && c.z - z < 130) G.warn = true;
    if (!t.near && z > c.z && z < c.z + 8) { // just went past
      t.near = true;
      if (dx < 6 && c.v > 20) sfx.whoosh(clamp((t.x - c.x) / 5, -1, 1), t.dir > 0 ? 1 : 0.6); // air rush as a car goes by
      if (dx >= 2.2 && dx < 3.6 && c.v > 30 && G.cool <= 0) { G.nitro = Math.min(1, G.nitro + (t.dir > 0 ? 0.25 : 0.12)); G.nearMisses++; G.combo = G.comboT > 0 ? Math.min(5, G.combo + 1) : 1; G.comboT = 5; G.nearScore += Math.round(c.v * 10) * G.combo; const tight = dx < 2.6; if (tight && !G.online) G.slow = 0.6; pop(`${tight ? 'RAZOR CLOSE!' : t.dir > 0 ? 'HEAD-ON NEAR MISS!' : 'NEAR MISS!'} ×${G.combo}`); sfx.nearMiss(G.combo); }
    }
    if (t.dir < 0 && !t.passed && z > c.z + 3) { t.passed = true; G.over++; }
  }
  for (const r of remote.values()) { // other players are solid too
    const dx = c.x - r.x, dz = c.z - r.z;
    if (Math.abs(dx) < 2.2 && Math.abs(dz) < 4.9 && G.airY < 1.15) {
      c.x = clamp(r.x + (Math.sign(dx) || 1) * 2.25, -8.7, 8.7);
      if (G.cool <= 0) { G.cool = 0.38; c.v *= 0.86; rumble(1); collisionImpact((c.x + r.x) / 2, (c.z + r.z) / 2, false); pop('PLAYER CONTACT!');
        if (Math.abs(c.st) > 0.35 && Math.sign(c.st) !== Math.sign(dx)) { const to = [...remote].find(e => e[1] === r)[0]; net.send({ t: 'ram', id: net.id, to, dir: Math.sign(c.st) }); G.hits++; pop('YOU RAMMED A RIVAL!'); }
      }
    }
  }
  for (const b of bots) {
    if (b.eliminated) continue;
    if (!b.ghost) {
      b.ram = Math.max(0, (b.ram || 0) - dt);
      if (!b.ram && b.finishTime === null && Math.abs(c.z - b.z) < 5 && Math.abs(c.x - b.x) < 5.5 && Math.random() < (RAM[settings().difficulty] ?? 0.35) * dt) { b.ram = 1; pop(`${b.name} IS ATTACKING!`); sfx.alert(); }
      if (b.ram) { b.lane = c.x; b.x += clamp(c.x - b.x, -5 * dt, 5 * dt); }
      for (const t of traffic) { // rivals crash into traffic and knock it aside
        if (t.gone || b.crash > 0) continue;
        const z = tz(t), dx = t.x - b.x;
        if (Math.abs(dx) < 2.1 && Math.abs(z - b.z) < t.len / 2 + 2.1) {
          t.x = clamp(t.x + (Math.sign(dx) || 1) * 2.4, -8.7, 8.7); b.v *= t.dir > 0 ? 0.5 : 0.75; b.crash = 0.9;
          if (Math.abs(b.z - c.z) < 60) collisionImpact((b.x + t.x) / 2, (b.z + z) / 2, false, false); // computer vs computer: silent
        }
      }
      const dx = c.x - b.x, dz = c.z - b.z;
      const ox = 2.25 - Math.abs(dx), oz = 4.9 - Math.abs(dz);
      if (ox > 0 && oz > 0 && G.airY < 1.15) {
        const side = Math.sign(b.x - c.x) || (c.x < 0 ? 1 : -1);
        const rearEnd = dz > 0 && c.v > b.v + 1;
        // Push the rival out of the player's path. Keep its steering target displaced too.
        if (b.ram && !powers.shielded()) { c.x = clamp(c.x - side * 1.8, -8.7, 8.7); b.ram = 0; takeRam(); pop(`${b.name} RAMMED YOU!`); }
        const shove = Math.max(2.1, ox + 1.2);
        b.x = clamp(b.x + side * shove, -8.7, 8.7);
        b.lane = clamp((b.lane ?? b.x) + side * 1.5, -8.7, 8.7);
        const freshHit = G.cool <= 0;
        b.v *= freshHit ? (rearEnd ? 0.82 : 0.68) : 1; b.hit = 0.55;
        if (freshHit) {
          if (rearEnd) { c.v *= 0.94; G.hits++; pop('RIVAL HIT · PUSHED ASIDE'); }
          else { c.v *= 0.82; G.hits++; }
          G.cool = 0.38; collisionImpact((c.x + b.x) / 2, (c.z + b.z) / 2, false); rumble(1);
          damage(b, 'YOU');
        }
      }
    }
    if (b.z > c.z + 3 && !b.passed) { b.passed = true; G.over++; G.nitro = Math.min(1, G.nitro + 0.15); pop(`OVERTOOK ${b.name}! +NITRO`); sfx.overtake(); }
  }
  powers.update(dt, c, coinList, name => {
    if (name === 'nitro') G.nitro = 1;
    sfx.power(name); pop({ shield: 'SHIELD ON!', magnet: 'COIN MAGNET!', nitro: 'NITRO FULL!' }[name]);
  });
  for (const k of coinList) if (!k.got && Math.abs(k.z - c.z) < 2 && Math.abs(k.x - c.x) < 1.6) { k.got = true; G.coins++; G.nitro = Math.min(1, G.nitro + 0.015); sfx.coin(); k.mesh && (k.mesh.visible = false); }
  if (G.raceMode === 'police') for (const e of police.update(dt, c, G.crashes, traffic, tz)) {
    if (e.text) { pop(e.text); sfx.alert(); }
    if (e.ram || e.crash) {
      collisionImpact(e.x, e.z, !!e.crash); G.shake = e.crash ? 1.25 : 1;
      if (!powers.shielded()) {
        c.x = clamp(c.x + (e.pushX || 0), -8.7, 8.7);
        c.v *= e.crash ? 0.38 : (e.speedLoss || 0.78);
        if (e.crash || e.damage) G.crashes++;
        c.vx += e.knock || 0; // physics carries the shove
        rumble(e.crash ? 1.6 : 1);
      }
    }
    if (e.busted) return end('busted');
  }
  if (G.warn && !warned) sfx.warn();
  if (G.crashes >= MAX_CRASH) end('wrecked'); else if (-c.z >= GOAL) end('finish');
  else if (bots.length && bots.every(b => b.eliminated)) { G.survived = true; end('finish'); }
}
function end(kind) {
  G.mode = 'end'; endedAt = G.T; powers.hide(); police.hide();
  const chase = G.raceMode === 'police', bossRace = G.raceMode === 'boss';
  const done = kind === 'finish', ahead = Object.values(G.fin).filter(t => t < G.T).length, place = ahead + 1;
  $('#hud').hidden = true;
  if (done) {
    confetti(true);
  }
  sfx.fanfare(!done ? 'lose' : place === 1 ? 'win' : 'finish');
  const before = { level: save.level, achievements: (save.achievements || []).length };
  $('#end').classList.toggle('victory', kind === 'finish');
  G.cash = Math.round((G.coins * 10 + G.over * 5 + Math.floor(G.driftTotal / 100) + Math.floor(G.nearScore / 100) + Math.floor(G.jumpScore / 80) + Math.floor((G.draftScore || 0) / 25) + (kind === 'finish' ? (chase ? 700 : bossRace ? 900 : 200) : 0)) * (save.coinBonus ? 1.25 : 1));
  const field = G.online ? G.ids.length : 1 + bots.length;
  save.cash += G.cash; save.races++; if (done && place === 1) { save.wins++; G.won = true; }
  if (bossRace && done && place === 1) {
    save.bossWins = (save.bossWins || 0) + 1; save.owned ||= [0, save.car];
    if (!save.owned.includes(4)) save.owned.push(4);
    pop('BOSS DEFEATED · CHAMPION CAR UNLOCKED!');
  } save.over += G.over; save.distance += Math.min(GOAL, Math.max(0, -G.car.z));
  save.drift = (save.drift || 0) + Math.floor(G.driftTotal); save.nearMisses = (save.nearMisses || 0) + G.nearMisses; save.xp = (save.xp || 0) + 100 + (done && place === 1 ? 100 : 0) + Math.floor(G.driftTotal / 20) + Math.floor(G.nearScore / 100) + Math.floor(G.jumpScore / 100) + Math.floor((G.draftScore || 0) / 50); save.level = Math.floor(save.xp / 500) + 1;
  const day = new Date().toISOString().slice(0, 10), challenges = ['finish', 'coins', 'drift'];
  if (!save.daily || save.daily.date !== day) save.daily = { date: day, type: challenges[Math.floor(Date.now() / 86400000) % challenges.length], progress: 0, claimed: false };
  const daily = save.daily, dailyGoal = daily.type === 'finish' ? 1 : daily.type === 'coins' ? 12 : 1000;
  daily.progress += daily.type === 'finish' ? (done ? 1 : 0) : daily.type === 'coins' ? G.coins : Math.floor(G.driftTotal);
  if (!daily.claimed && daily.progress >= dailyGoal) { daily.claimed = true; save.cash += 250; pop('DAILY CHALLENGE COMPLETE · +250'); }
  save.achievements ||= [];
  const award = (id, ok) => { if (ok && !save.achievements.includes(id)) { save.achievements.push(id); pop('ACHIEVEMENT UNLOCKED · ' + id.toUpperCase()); } };
  award('first-race', save.races >= 1); award('champion', save.wins >= 5); award('overtaker', save.over >= 50); award('drift-master', save.drift >= 5000); award('close-call', save.nearMisses >= 10);
  save.history = [{ at: Date.now(), mode: G.duel ? 'Duel' : G.online ? 'Online' : (G.raceMode === 'timetrial' ? 'Time Trial' : G.raceMode === 'elimination' ? 'Elimination' : bossRace ? 'Boss challenge' : chase ? 'Police chase' : 'Grand Prix'), opp: G.duel?.name, theme, place: done ? place : 0, field, time: G.T, coins: G.coins, over: G.over }, ...save.history].slice(0, 20);
  if (done && !chase && !G.survived && (!save.bestTime || G.T < save.bestTime)) save.bestTime = G.T;
  if (done && !chase && !G.survived && !G.online && (!save.ghost || G.T < save.ghost.time)) save.ghost = { seed: G.seed, theme, time: G.T, pts: [...G.track, [Math.round(G.car.x * 10), -GOAL * 10]] };
  persist();
  if (save.level > before.level) setTimeout(sfx.levelUp, 1600);
  else if (save.achievements.length > before.achievements) setTimeout(sfx.reward, 1600);
  if (done) G.fin[G.online ? G.me : 'me'] = G.T;
  if (G.online) net.send({ t: done ? 'fin' : 'out', id: G.me, r: G.seed, time: G.T });
  const title = G.survived ? '🏆 LAST CAR STANDING!' : kind === 'busted' ? '🚓 BUSTED!' : chase && done ? '🚓 YOU ESCAPED!' : bossRace && done && place === 1 ? '👑 BOSS DEFEATED!' : bossRace && done ? '⚔ BOSS WINS · TRY AGAIN' : !done ? 'RACE OVER' : G.duel ? (place === 1 ? `🏆 YOU BEAT ${G.duel.name}!` : `🏁 ${G.duel.name} WINS`) : raceTitle(place);
  $('#etitle').textContent = title;
  $('#etime').textContent = fmt(G.T);
  $('#estats').innerHTML = [['Overtakes', G.over], ['Near misses', G.nearMisses], ['Coins', G.coins], ['Best speed trap', `${G.speedTrapBest}<small> km/h</small>`], ['Drift points', Math.floor(G.driftTotal)],
    ['Stunt points', G.jumpScore], ['Jumps', G.jumps], ['Rival hits', G.hits], ['Drafting', `${Math.floor(G.draftTime || 0)}<small> s</small>`], ['Oil hits', G.oilHits]]
    .map(([label, v]) => `<div><b>${v}</b><span>${label}</span></div>`).join('');
  $('#ecash').innerHTML = `<b>+${G.cash} GP</b><span>${save.cash} in the bank</span><b>+${100 + Math.floor(G.driftTotal / 20) + Math.floor(G.jumpScore / 100)} XP</b><span>Level ${save.level}</span>`;
  $('#enote').textContent = G.stage !== null ? careerMap.result(G.stage, done, place, G.coins, G.crashes).trim() : '';
  $('#ad2x').disabled = !G.cash; $('#ad2x').textContent = `Watch ad, get +${G.cash} GP`; $('#retry').hidden = G.online && !net.host;
  renderResults();
  if (done) { $('#hud').hidden = false; for (const e of $('#hud').children) e.style.visibility = e.id === 'count' ? '' : 'hidden'; $('#count').textContent = title; $('#count').style.cssText = 'font-size:40px;white-space:nowrap'; }
  endTimer = setTimeout(() => { $('#hud').hidden = true; $('#end').hidden = false; $('#end [data-replay]').hidden = !replay.ready; }, done ? 4000 : 800);
}
// ---------- cameras: C key or the HUD button cycles them ----------
const CAMS = ['Chase', 'Driver', 'Aerial', 'Top', 'Auto'];
const AUTO_RACE_VIEWS = ['TV', 'Side', 'Chase', 'Front', 'Wheel', 'Heli'];
function showCamName() { $('#cbtn').textContent = '🎥 ' + CAMS[save.cam % CAMS.length]; }
function nextCam() { save.cam = (save.cam + 1) % CAMS.length; showCamName(); persist(); }
$('#cbtn').onclick = nextCam;
addEventListener('keydown', e => { if (e.code === 'KeyC' && !e.repeat && (G.mode === 'race' || G.mode === 'count')) nextCam(); });
showCamName();
function updateCamera(c, sh) {
  const selected = G.mode === 'menu' ? 'Chase' : CAMS[save.cam % CAMS.length];
  const view = selected === 'Auto' && (G.mode === 'race' || G.mode === 'count')
    ? AUTO_RACE_VIEWS[Math.floor(G.T / 6) % AUTO_RACE_VIEWS.length] : selected;
  const jx = (Math.random() - 0.5) * sh * 0.7, jy = (Math.random() - 0.5) * sh * 0.4;
  const orbit = !$('#garage').hidden || (G.mode === 'end' && $('#etitle').textContent !== 'RACE OVER');
  camera.up.set(0, 1, 0);
  player.visible = orbit || view !== 'Driver' && view !== 'Wheel';
  let fov = 58 + c.v * 0.12;
  const garageOpen = !$('#garage').hidden;
  if (garageOpen) camera.setViewOffset(viewW(), viewH(), 0, viewH() * 0.02, viewW(), viewH()); else camera.clearViewOffset();
  if (garageOpen) {
    const a = performance.now() / 4500;
    camera.position.set(c.x + Math.sin(a) * 8, 2.3, c.z + Math.cos(a) * 8); camera.lookAt(c.x, 0.7, c.z); fov = 40;
  } else if (orbit) {
    const a = performance.now() / 2500;
    camera.position.set(c.x + Math.sin(a) * 8, 3, c.z + Math.cos(a) * 8); camera.lookAt(c.x, 1, c.z);
  } else if (view === 'Driver') {
    camera.position.set(c.x + jx, 1.75 + jy, c.z - 0.4); camera.lookAt(c.x + c.st * 2, 1.45, c.z - 24);
  } else if (view === 'Aerial') {
    camera.position.set(c.x * 0.6 + jx, 6 + jy, c.z + 8.5); camera.lookAt(c.x * 0.7, 0.5, c.z - 9); fov = 58 + c.v * 0.08;
  } else if (view === 'Top') {
    camera.up.set(0, 0, -1); camera.position.set(jx, 22 + jy, c.z - 8); camera.lookAt(jx, 0, c.z - 8); fov = 60;
  } else if (view === 'TV') {
    const side = c.x - trackX(c.z) > 0 ? -1 : 1, anchor = Math.floor(c.z / 55) * 55;
    camera.position.set(trackX(anchor) + side * 8.5, trackY(anchor) + 3, anchor); camera.lookAt(c.x, c.y + 0.8, c.z); fov = 50;
  } else if (view === 'Side') {
    const side = c.x - trackX(c.z) > 0 ? -1 : 1;
    camera.position.set(c.x + side * 6.5, c.y + 1.8, c.z - 0.5); camera.lookAt(c.x, c.y + 0.7, c.z); fov = 58;
  } else if (view === 'Front') {
    const side = c.x - trackX(c.z) > 0 ? -1 : 1;
    camera.position.set(c.x + side * 1.6, c.y + 1.6, c.z - 8); camera.lookAt(c.x, c.y + 0.8, c.z + 1); fov = 58;
  } else if (view === 'Wheel') {
    const side = c.x - trackX(c.z) > 0 ? -1 : 1;
    camera.position.set(c.x + side * 2, c.y + 0.6, c.z + 2.4); camera.lookAt(c.x + side * 0.6, c.y + 0.7, c.z - 8); fov = 62;
  } else if (view === 'Heli') {
    const side = c.x - trackX(c.z) > 0 ? -1 : 1;
    camera.position.set(c.x + side * 5, c.y + 15, c.z + 10); camera.lookAt(c.x, c.y, c.z - 6); fov = 58;
  } else {
    camera.position.set(c.x * 0.9 + jx, 2.7 + jy, c.z + 6.4); camera.lookAt(c.x * 0.9, 1.05, c.z - 10);
  }
  camera.fov = fov + (G.mode === 'race' ? G.punch : 0); camera.updateProjectionMatrix();
}
const weapon = () => { const list = owned(save); return list.includes(save.weapon) ? save.weapon : list[0]; };
function swapWeapon() {
  const list = owned(save); if (list.length < 2) return;
  save.weapon = list[(list.indexOf(weapon()) + 1) % list.length]; persist(); hudWait = 0; pop(`${WEAPONS[save.weapon].name.toUpperCase()} READY`); sfx.load();
}
function wreckTraffic(t) { t.gone = true; if (t.mesh) { gun.wreck(t.mesh, G.car.x); t.mesh = null; } }
function stunBot(b, keep, time) { b.v *= keep; b.crash = time; b.x = clamp(b.x + (b.x >= G.car.x ? 3 : -3), -8.7, 8.7); b.lane = b.x; }
function carsAround() { // everything a weapon can hit
  const list = [], tell = id => () => net.send({ t: 'shot', id: net.id, to: id });
  for (const t of traffic) if (!t.gone) list.push({ x: t.x, z: tz(t), hit: () => wreckTraffic(t) });
  for (const b of bots) if (!b.ghost && !b.eliminated) list.push({ x: b.x, z: b.z, rival: true, hit: () => stunBot(b, 0.4, 1.5) });
  for (const [id, r] of remote) list.push({ x: r.x, z: r.z, rival: true, hit: tell(id) });
  return list;
}
function fire() {
  const key = weapon(); if (G.mode !== 'race' || !key || G.reload > 0) return;
  const { cost } = WEAPONS[key];
  if (G.ammo < cost) return sfx.empty(), pop(G.ammo ? `NEEDS ${cost} AMMO` : 'NO AMMO · GRAB A RED CRATE');
  G.ammo -= cost; G.reload = key === 'rocket' || key === 'emp' ? 1.2 : 0.45; sfx.shot();
  const c = G.car, cars = carsAround(), ahead = t => c.z - t.z;
  const nearest = (range, width) => cars.filter(t => ahead(t) > 1 && ahead(t) < range && Math.abs(t.x - c.x) < width).sort((a, b) => ahead(a) - ahead(b))[0];
  let hits = [];
  if (key === 'mine') { mines.drop(c.x, c.z + 6); return pop('MINE DROPPED'); }
  if (key === 'gun') { const t = nearest(RANGE, 2.2); gun.shoot(c, t || { x: c.x, z: c.z - RANGE }); if (t) hits = [t]; }
  if (key === 'scatter') {
    hits = cars.filter(t => ahead(t) > 1 && ahead(t) < 45 && Math.abs(t.x - c.x) < 6);
    for (const dx of [-4, 0, 4]) gun.burst(c.x + dx, c.z - 22, 0.6);
  }
  if (key === 'rocket') {
    const t = nearest(130, 20), at = t || { x: c.x, z: c.z - 130 };
    gun.shoot(c, at, 2.5); hits = cars.filter(o => Math.abs(o.z - at.z) < 14 && Math.abs(o.x - at.x) < 6);
  }
  if (key === 'emp') { hits = cars.filter(t => t.rival && Math.abs(ahead(t)) < 70); gun.burst(c.x, c.z, 4); G.shake = 0.6; }
  hits.forEach(t => t.hit());
  if (hits.length) { sfx.explode(); pop(hits.length > 1 ? `${hits.length} CARS HIT!` : 'DIRECT HIT!'); }
}
function updateMines(dt) {
  mines.update(dt, G.T, m => {
    const t = traffic.find(t => !t.gone && Math.abs(t.x - m.x) < 2 && Math.abs(tz(t) - m.z) < t.len / 2 + 1);
    const b = !t && bots.find(b => !b.ghost && !b.eliminated && Math.abs(b.x - m.x) < 2.2 && Math.abs(b.z - m.z) < 3);
    const p = !t && !b && [...remote].find(([, r]) => Math.abs(r.x - m.x) < 2.2 && Math.abs(r.z - m.z) < 3);
    if (!t && !b && !p) return false;
    if (t) wreckTraffic(t);
    else if (b) { stunBot(b, 0.3, 2); pop(`${b.name} HIT YOUR MINE!`); }
    else { net.send({ t: 'shot', id: net.id, to: p[0] }); pop('A RIVAL HIT YOUR MINE!'); }
    gun.burst(m.x, m.z, 1.5); sfx.explode(); return true;
  });
}
const swapButton = $('#swap');
if (swapButton) swapButton.addEventListener('pointerdown', e => { e.preventDefault(); swapWeapon(); });
addEventListener('keydown', e => { if (e.code === 'KeyQ' && !e.repeat && G.mode === 'race') swapWeapon(); });
$('#fire').addEventListener('pointerdown', e => { e.preventDefault(); fire(); });
addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat) fire(); });
function ghostRun(b, dt) { // follow another driver's recorded run
  const p = b.ghost.pts, i = Math.min(p.length - 1, Math.floor(G.T * 5)), f = Math.min(1, G.T * 5 - i), a = p[i], n = p[i + 1];
  const x = (n ? a[0] + (n[0] - a[0]) * f : a[0]) / 10;
  const z = n ? (a[1] + (n[1] - a[1]) * f) / 10 : G.T >= b.ghost.time ? Math.min(b.z, -GOAL) - b.v * dt * 0.5 : a[1] / 10;
  b.v = dt ? Math.max(0, (b.z - z) / dt) : 0; b.lane = b.x; b.x = x; b.z = z;
}
let hudWait = 0, endedAt = 0;
function update(dt) {
  const c = G.car;
  if (G.mode === 'race') {
    G.comboT = Math.max(0, G.comboT - dt);
    if (G.slow > 0) { G.slow -= dt; dt *= 0.4; } // slow motion after a very tight pass
  }
  if (G.mode === 'count') {
    G.cd -= dt; const n = Math.ceil(G.cd);
    if (n !== lastBeep) {
      lastBeep = n; if (n > 0) sfx.count(); else sfx.go();
      $('#count').style.cssText = ''; for (const e of $('#hud').children) e.style.visibility = '';
      $('#count').textContent = n > 0 ? n : 'GO!'; $('#lights').hidden = false;
      [...$('#lights').children].forEach((l, i) => (l.className = n <= 0 ? 'green' : i < 4 - n ? 'red' : ''));
    }
    if (G.cd <= 0) { G.mode = 'race'; setTimeout(() => { if (G.mode === 'race') $('#count').textContent = ''; $('#lights').hidden = true; }, 900); }
  }
  if (G.mode === 'race') drive(dt);
  if (G.mode === 'end') { G.T += dt; c.v = Math.max(0, c.v - 28 * dt); c.z -= c.v * dt; }
  if (G.mode === 'race' || G.mode === 'end') for (const b of bots) {
    if (b.eliminated) continue;
    if (b.ghost) ghostRun(b, dt); else driveRival(b, dt, c.z, traffic, tz, LANES, GOAL, [...bots.filter(o => !o.eliminated), c]);
    if (b.finishTime === null && -b.z >= GOAL) { b.finishTime = G.T; G.fin[b.name] = G.T; renderResults(); }
  }
  if (G.mode === 'race') rivalFights(dt);
  // Live race positions: the car furthest along the course is #1.
  if (G.mode === 'count' || G.mode === 'race' || G.mode === 'end') {
    const standings = [{ mesh: player, progress: -c.z, key: 'player' },
      ...bots.filter(b => !b.eliminated).map((b, i) => ({ mesh: b.mesh, progress: -b.z, key: 'bot' + i })),
      ...[...remote.entries()].map(([id, r]) => ({ mesh: r.mesh, progress: -(r.z ?? r.tz ?? 0), key: 'remote' + id }))];
    standings.sort((a, b) => b.progress - a.progress);
    standings.forEach((entry, i) => setRaceNumber(entry.mesh, i + 1));
  }
  crowd.cheer(performance.now() / 1000, G.mode === 'end' || -c.z > GOAL - 200);
  gun.update(dt, performance.now() / 1000, c.z); if (G.mode === 'race') updateMines(dt);
  finish.update(performance.now() / 1000, dt, -c.z > GOAL - 120 && G.mode !== 'menu');
  if (G.mode === 'menu') { G.T += dt; c.v = 0; c.st = 0; } // parked: the home screen shows the studio
  for (const t of tiles) {
    t.position.z -= Math.round((t.position.z - (c.z - TILE * 3.5)) / (TILE * TILES)) * TILE * TILES;
    const f = trackFrame(t.position.z);
    t.position.x = f.x; t.position.y = f.y; t.rotation.set(f.pitch, f.yaw, 0);
    t.visible = t.position.z > c.z - perf.now.view - TILE / 2;
  }
  for (const t of traffic) {
    const z = tz(t), vis = !t.gone && z < c.z + 30 + t.len && z > c.z - Math.min(380, perf.now.view) && G.mode !== 'menu';
    if (vis && !t.mesh) { t.mesh = trafficCar(t); scene.add(t.mesh); }
    if (t.mesh) {
      t.mesh.visible = vis;
      const f = trackFrame(z); t.mesh.position.set(t.x + f.x, f.y, z);
      t.mesh.rotation.y = f.yaw + (t.dir > 0 ? Math.PI : 0) - (t.vx || 0) * 0.05; t.mesh.rotation.x = f.pitch; // knocked cars twist
    }
  }
  for (const b of bots) {
    if (b.eliminated) continue;
    b.mesh.visible = b.z < c.z + 35 && b.z > c.z - 420;
    const f = trackFrame(b.z); b.mesh.position.set(b.x + f.x, f.y, b.z);
    b.mesh.rotation.set(f.pitch, f.yaw + (b.x - b.lane) * 0.05, 0); spinCar(b.mesh, b.v, dt);
  }
  for (const k of coinList) {
    const vis = G.mode !== 'menu' && !k.got && k.z < c.z + 10 && k.z > c.z - 300;
    if (vis && !k.mesh) { k.mesh = new THREE.Mesh(coinGeo, coinMat); scene.add(k.mesh); }
    if (k.mesh) { const f = trackFrame(k.z); k.mesh.visible = vis; k.mesh.position.set(k.x + f.x, 1 + f.y, k.z); k.mesh.rotation.set(f.pitch, G.T * 3 + f.yaw, 0); }
  }
  const playerFrame = trackFrame(c.z);
  player.position.set(c.x + playerFrame.x, playerFrame.y + G.airY, c.z); G.punch += ((G.boost ? 15 : 0) - G.punch) * Math.min(1, dt * 6);
  const yaw = playerFrame.yaw - c.st * (G.sliding && G.mode === 'race' ? 0.55 : 0.18);
  player.rotation.y += (yaw - player.rotation.y) * Math.min(1, dt * 10);
  player.rotation.x += (playerFrame.pitch - player.rotation.x) * Math.min(1, dt * 8);
  fx.update(dt, { car: c, boost: G.boost, sliding: G.sliding, racing: G.mode === 'race' }); spinCar(player, c.v, dt);
  if (G.boost && G.mode === 'race') player.userData.fl?.forEach(f => { f.scale.set(1.8, 3, 1.8); f.position.z = player.userData.fz + 1.8; }); else player.userData.fl?.forEach(f => f.scale.set(1, f.scale.y, 1));
  const now = performance.now();
  for (const [id, r] of remote) {
    if (now - r.seen > 4000) { dropRemote(id); continue; }
    const k = Math.min(1, dt * 10); r.x += (r.tx - r.x) * k; r.z += (r.tz - r.z) * k;
    const f = trackFrame(r.z); r.mesh.position.set(r.x + f.x, f.y, r.z); r.mesh.rotation.set(f.pitch, f.yaw + r.yaw, 0); spinCar(r.mesh, r.sp, dt);
  }
  // Keep sending after you finish, so your car does not vanish for the others. Yaw is relative to the road.
  if (G.online && net.active && (G.mode === 'race' || G.mode === 'count' || (G.mode === 'end' && G.me in G.fin)) && (G.send += dt) > 0.066) {
    G.send = 0; net.send({ t: 's', id: net.id, r: G.seed, x: +c.x.toFixed(2), z: +c.z.toFixed(1), yaw: +(player.rotation.y - playerFrame.yaw).toFixed(3), sp: Math.round(c.v), c: COLORS[G.idx % COLORS.length] });
  }
  updateImpacts(dt); updateRain(dt);
  if (G.mode === 'race' || (G.mode === 'end' && G.T - endedAt < 2)) replay.record(dt);
  drawMinimap(dt, c);
  mini.style.display = (G.mode === 'race' || G.mode === 'count') ? 'block' : 'none';
  $('#driftHud').style.borderColor = slipstream ? '#55dfff' : '';
  const sh = G.shake; G.shake = Math.max(0, sh - dt * 2);
  updateCamera(c, sh);
  const cameraFrame = trackFrame(c.z);
  camera.position.x += cameraFrame.x; camera.position.y += cameraFrame.y;
  camera.rotateY(cameraFrame.yaw); camera.rotateX(cameraFrame.pitch); camera.rotateZ((Math.random() - 0.5) * sh * 0.06);
  sky.position.copy(camera.position); mountains.position.set(camera.position.x, 0, camera.position.z);
  dl.position.set(c.x + cameraFrame.x + sun.x * 60, cameraFrame.y + sun.y * 60, c.z + sun.z * 60);
  dl.target.position.set(c.x + cameraFrame.x, cameraFrame.y, c.z);
  const input = readInput(), racing = G.mode === 'race', counting = G.mode === 'count';
  const skid = !racing || G.airY > 0 ? 0 : G.driftTime > 0 ? 1 : input.brake && c.v > 20 ? 0.7 : 0;
  // during the countdown the accelerator revs the engine
  sfx.engine(counting ? (input.gas ? 14 : 2) : c.v, racing || counting, G.boost, skid, racing && G.airY === 0 && Math.abs(c.x) > 8.5 && c.v > 8, weather === 'rain');
  syncAudioSettings();
  if ($('#slipstreamHud')) { $('#slipstreamHud').hidden = !slipstream; }
  if ((hudWait -= dt) > 0) return; // text and layout changes are costly, so 15 a second
  hudWait = 1 / 15;
  const w = weapon(); $('#fire').hidden = !w; if (swapButton) swapButton.hidden = owned(save).length < 2;
  if (w) { $('#fire').textContent = `${WEAPONS[w].icon} ${G.ammo}`; $('#fire').classList.toggle('empty-gun', G.ammo < WEAPONS[w].cost); }
  if (tvReceiverMode) parent.postMessage({ type: 'highway-rush-hud', hud: { weapons: owned(save), weapon: w || null, ammo: G.ammo, nitro: G.nitro, speed: Math.round(Math.abs(c.v) * 3.6) } }, location.origin);
  $('#coins').textContent = G.coins * 10; $('#time').textContent = fmt(G.T); $('#dist').textContent = (-c.z / 1000).toFixed(2);
  $('#over').textContent = G.over; $('#crash').textContent = `${G.crashes}/${MAX_CRASH}`; $('#kmh').textContent = Math.round(c.v * 3.6); $('#spd').style.setProperty('--a', clamp(c.v * 3.6 / 380, 0, 1) * 270 - 135 + 'deg');
  const others = [...remote.values(), ...bots.filter(b => !b.eliminated)];
  $('#nitro').style.setProperty('--fill', Math.round(G.nitro * 100) + '%');
  $('#warn').hidden = !(G.warn && G.mode === 'race');
  $('#prog').innerHTML = others.length ? others.map(r => `<i style="left:${clamp(-r.z / GOAL, 0, 1) * 100}%"></i>`).join('') + `<i class="me" style="left:${clamp(-c.z / GOAL, 0, 1) * 100}%"></i>` : '';
  $('#pos').textContent = others.length ? `P${1 + others.filter(r => r.z < c.z).length}/${others.length + 1}` : '';
}
const draw = () => { if (perf.now.bloom) composer.render(); else renderer.render(scene, camera); };
let last = performance.now();
renderer.setAnimationLoop(now => {
  const real = (now - last) / 1000; let dt = Math.min(real, 0.1); last = now;
  if (replay.active) { bend.value = 0; replay.render(Math.min(real, 0.1)); draw(); replay.capture(); return; }
  perf.frame(real, G.mode === 'race');
  // Slow phones get two small steps instead of slow motion, so the race keeps real-time speed.
  if (G.mode === 'paused') sfx.quiet(); else if (dt > 0.05) { update(dt / 2); update(dt / 2); } else update(dt);
  bend.value = G.mode === 'menu' ? 0 : curveAt(-G.car.z);
  if (G.mode === 'menu' && $('#garage').hidden) studio.render(dt, viewW(), viewH()); else draw();
});
addEventListener('resize', () => { renderer.setSize(viewW(), viewH()); composer?.setSize(viewW(), viewH()); camera.aspect = viewW() / viewH(); camera.updateProjectionMatrix(); });


// ---------- menu, pause, end, rewarded ad ----------
async function lockLandscape() { // browsers only allow the lock in fullscreen
  try { if (matchMedia('(pointer: coarse)').matches && !document.fullscreenElement) await document.documentElement.requestFullscreen?.(); } catch {}
  try { await screen.orientation?.lock?.('landscape'); } catch {}
}
let pick = 'city';
let selectedMode = 'grandprix';
const THEMES = ['coast', 'desert', 'city', 'industrial'];
$('#scene').onchange = e => { pick = e.target.value; buildTiles(pick); applyConditions(); };
const setupUI = initSettingsUI('#setup');
const showSetup = on => { $('#setup').hidden = !on; $('#menu').hidden = $('#chip').hidden = on; };
$('#setupBtn').onclick = () => { openSheet(''); setupUI.sync(); showSetup(true); };
$('#setupBack').onclick = $('#setupDone').onclick = () => showSetup(false);
$('#setupStart').onclick = () => { showSetup(false); $('#solo').click(); };
$('#weather').onchange = e => { weather = e.target.value; applyConditions(); };
$('#timeOfDay').onchange = e => { timeOfDay = e.target.value; applyConditions(); };
const showCarName = () => {
  const k = myCar(), bar = (label, v) => `<div>${label}<i><b style="width:${Math.min(100, Math.round(v * 100))}%"></b></i></div>`;
  $('#stats').innerHTML = [['GP', (save.cash || 0).toLocaleString()], ['Coins', (save.coins || 0).toLocaleString()], ['Level', save.level || 1], ['Wins', save.wins || 0]].map(([l, v]) => `<div><b>${v}</b><small>${l}</small></div>`).join('');
  $('#spec').innerHTML = `<h3>${k.name}</h3>` + bar('Top speed', k.max / 90) + bar('Acceleration', k.acc / 32) + bar('Handling', k.grip / 1.4);
};
const garage = initGarage({
  getSave: () => save, persist,
  preview: i => setPlayer(G.idx, carStats(save, i), i),
  thumb: carThumb,
  onClose: () => { $('#garage').hidden = true; $('#armoury').hidden = true; setPlayer(G.idx); buildStudio(); showCarName(); social.home(); }
});
$('#car').onclick = () => { $('#menu').hidden = $('#chip').hidden = true; $('#garage').hidden = false; $('#armoury').hidden = true; garage.open(); };
const armoury = initArmoury({ getSave: () => save, persist, onBack: () => { $('#armoury').hidden = true; $('#garage').hidden = false; garage.refresh(); } });
initShop({ getSave: () => save, persist, onChange: () => { showCarName(); if (!$('#garage').hidden) garage.refresh(); if (!$('#armoury').hidden) armoury.render(); } });
showCarName();
for (const r of document.querySelectorAll('[name=raceMode]')) r.onchange = () => { selectedMode = r.value; };
$('#solo').onclick = () => { initAudio(); lockLandscape(); begin(Date.now() & 0xffffff, ['me'], pick, selectedMode !== 'timetrial'); };
$('#host').onclick = async () => { initAudio(); lockLandscape(); try { say('Creating room...'); room = await net.createHost(); say(`Room code: ${room}. Share it with friends.\nPlayers: 1/4`); $('#go').hidden = false; $('#go').disabled = true; $('#go').textContent = 'Waiting for another player…'; } catch (e) { sfx.error(); say('Could not create room: ' + (e.message || e.type)); } };
$('#join').onclick = async () => { initAudio(); lockLandscape(); try { say('Joining...'); await net.join($('#code').value); sfx.join(); say('Connected. Waiting for the host to start...'); } catch (e) { sfx.error(); say('Could not join: ' + (e.message || e.type)); } };
$('#go').onclick = () => {
  const ids = net.ids();
  if (!net.host || ids.length < 2 || ids.length > 4) return say('At least 2 players are needed to start.');
  const seed = Date.now() & 0xffffff;
  net.send({ t: 'start', seed, ids, theme: pick });
  begin(seed, ids, pick);
};
let lastStage;
function startStage(i, stage) {
  const [, th, sky, speed] = (lastStage = stage), mode = selectedMode;
  initAudio(); lockLandscape();
  pick = th; weather = sky; $('#weather').value = sky; $('#scene').value = th;
  $('#menu').hidden = true; $('#end').hidden = true; confetti(false);
  selectedMode = 'grandprix'; begin(Date.now() & 0xffffff, ['me'], th, true); selectedMode = mode;
  const base = ({ easy: 0.82, normal: 1, hard: 1.16, expert: 1.25 })[settings().difficulty] || 1;
  bots.forEach((b, n) => { b.top = RIVALS[n].top * base * speed; b.acc = RIVALS[n].acc * base * speed; });
  G.stage = i;
}
const careerMap = makeCareerMap({ getSave: () => save, persist, start: startStage });
const mapBtn = document.createElement('button'); mapBtn.textContent = 'Career map'; mapBtn.id = 'mapBtn'; mapBtn.className = 'sec'; mapBtn.onclick = careerMap.open;
$('#careerBtn').before(mapBtn);
// Home groups: one sheet at a time replaces the button grid.
const openSheet = name => {
  for (const el of document.querySelectorAll('.sheet')) el.hidden = el.id !== 'sh-' + name;
  for (const el of document.querySelectorAll('[data-open]')) el.setAttribute('aria-expanded', el.dataset.open === name);
  $('#menu').classList.toggle('sheet-open', !!name);
};
for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => openSheet(b.getAttribute('aria-expanded') === 'true' ? '' : b.dataset.open);
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => openSheet('');
function startDuel(rival) {
  initAudio(); lockLandscape();
  const g = rival.ghost;
  begin(g ? g.seed : Date.now() & 0xffffff, ['me'], g ? g.theme : pick, true, rival);
}
async function invite() {
  await $('#host').onclick();
  if (!net.host) return;
  const web = /^https?:/.test(location.protocol) && location.hostname !== 'localhost'; // the Android app has no shareable address
  const text = `${save.name} challenges you in Highway Rush! Room code: ${room}` + (web ? `\n${location.origin}${location.pathname}?room=${room}` : '');
  try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); say($('#msg').textContent + '\nInvite copied.'); } } catch {}
}
$('#retry').onclick = () => { if (G.stage !== null) return startStage(G.stage, lastStage); if (G.duel) return startDuel(G.duel); const seed = Date.now() & 0xffffff, ids = G.online ? net.ids() : ['me']; if (G.online && ids.length < 2) return pop('NO OTHER PLAYERS IN THE ROOM'); if (G.online) net.send({ t: 'start', seed, ids, theme: pick }); begin(seed, ids, pick, G.ai); };
$('#ad2x').onclick = async () => {
  const bonus = G.cash; $('#ad2x').disabled = true;
  if (await showAd(save, bonus)) { save.cash += bonus; persist(); $('#enote').textContent = `Bonus +${bonus} added. You now have ${save.cash} cash.`; toast(`+${bonus} cash`); }
  else $('#ad2x').disabled = false;
};
$('#pbtn').onclick = () => { if (G.mode === 'race') { sfx.pause(); $('#pause').hidden = false; $('#pause [data-replay]').hidden = G.online || !replay.ready; if (!G.online) G.mode = 'paused'; syncAudioSettings(); } };
$('#resume').onclick = () => { sfx.resume(); $('#pause').hidden = true; if (G.mode === 'paused') G.mode = 'race'; syncAudioSettings(); };
$('#quit').onclick = () => { save.cash += G.coins * 10; persist(); location.reload(); };
$('#menu2').onclick = $('#endBack').onclick = () => location.reload();
$('#pauseBack').onclick = () => $('#resume').click();


const settingsUI = initSettingsUI();
function openSettings() {
  const s = settings();
  $('#difficulty').value = s.difficulty;
  $('#graphicsQuality').value = s.graphicsQuality || 'auto';
  $('#cameraSetting').value = String(save.cam || 0);
  $('#musicEnabled').checked = s.musicEnabled; $('#musicVolume').value = s.musicVolume; $('#musicValue').textContent = s.musicVolume + '%';
  $('#sfxEnabled').checked = s.sfxEnabled; $('#sfxVolume').value = s.sfxVolume; $('#sfxValue').textContent = s.sfxVolume + '%';
  $('#sensitivity').value = s.sensitivity; $('#sensitivityValue').textContent = s.sensitivity + '%';
  $('#vibrationEnabled').checked = s.vibrationEnabled;
  settingsUI.sync();
  $('#menu').hidden = $('#chip').hidden = true; $('#settings').hidden = false;
}
$('#settingsBtn').onclick = openSettings;
function openCareer() {
  const d = save.daily || { type: 'finish', progress: 0, claimed: false }, names = { finish: 'Finish one race', coins: 'Collect 12 coins', drift: 'Score 1,000 drift points' }, goals = { finish: 1, coins: 12, drift: 1000 };
  const goal = goals[d.type] || 1, progress = d.progress || 0;
  $('#careerStats').innerHTML = `<div class="career-grid"><div><b>LEVEL ${save.level || 1}</b><small>${save.xp || 0} XP · ${500 - ((save.xp || 0) % 500)} XP to next level</small></div><div><b>${save.wins || 0} WINS</b><small>${save.races || 0} races completed</small></div><div><b>${(save.drift || 0).toLocaleString()}</b><small>Total drift points</small></div><div><b>${(save.cash || 0).toLocaleString()} 🪙</b><small>Available cash</small></div></div><h3>DAILY CHALLENGE</h3><p>${names[d.type] || names.finish}</p><div class="career-progress"><i style="width:${Math.min(100, progress / goal * 100)}%"></i></div><small>${Math.min(progress, goal)} / ${goal} ${d.claimed ? '· REWARD CLAIMED (+250)' : '· Reward: 250 coins'}</small><h3>ACHIEVEMENTS</h3><p>${(save.achievements || []).length ? save.achievements.map(x => '🏅 ' + x.replaceAll('-', ' ').toUpperCase()).join(' · ') : 'Complete races to unlock your first achievement.'}</p>`;
  $('#menu').hidden = true; $('#career').hidden = false;
}
$('#careerBtn').onclick = openCareer;
$('#careerClose').onclick = () => { $('#career').hidden = true; $('#menu').hidden = false; };
$('#settingsBack').onclick = $('#settingsDone').onclick = () => { saveSettings(); $('#settings').hidden = true; $('#menu').hidden = $('#chip').hidden = false; showCamName(); };
$('#difficulty').onchange = e => { settings().difficulty = e.target.value; saveSettings(); };
$('#graphicsQuality').onchange = e => { settings().graphicsQuality = e.target.value; applyGraphicsQuality(); saveSettings(); };
$('#cameraSetting').onchange = e => { save.cam = Number(e.target.value); showCamName(); persist(); };
$('#musicEnabled').onchange = e => { settings().musicEnabled = e.target.checked; saveSettings(); };
$('#musicVolume').oninput = e => { settings().musicVolume = Number(e.target.value); $('#musicValue').textContent = e.target.value + '%'; syncAudioSettings(); };
$('#sfxEnabled').onchange = e => { settings().sfxEnabled = e.target.checked; saveSettings(); };
$('#sfxVolume').oninput = e => { settings().sfxVolume = Number(e.target.value); $('#sfxValue').textContent = e.target.value + '%'; saveSettings(); };
$('#sensitivity').oninput = e => { settings().sensitivity = Number(e.target.value); $('#sensitivityValue').textContent = e.target.value + '%'; saveSettings(); };
$('#vibrationEnabled').onchange = e => { settings().vibrationEnabled = e.target.checked; saveSettings(); };
$('#settingsReset').onclick = () => { save.settings = { ...DEFAULT_SETTINGS }; applyGraphicsQuality(); openSettings(); saveSettings(); };
applyGraphicsQuality();

const social = initSocial({
  onUser: () => { save = current(); showCarName(); setPlayer(0); buildStudio(); showCamName(); },
  onDuel: startDuel, onInvite: invite
});
const connectParams = new URLSearchParams(location.search);
const invited = connectParams.get('room');
if (invited || connectParams.has('connect')) { // use the invite once: "Menu" reloads the page and must not rejoin
  const rest = new URLSearchParams(location.search); rest.delete('room'); rest.delete('connect');
  history.replaceState(null, '', location.pathname + (rest.size ? '?' + rest : ''));
}
addEventListener('pagehide', () => net.close()); // tell the others at once when you leave
if (invited) {
  $('#code').value = invited.slice(0, 4).toUpperCase();
  openSheet('friends');
  say('Joining your friend’s room…');
  $('#join').click();
} else if (connectParams.get('connect') === 'host') {
  openSheet('friends');
  $('#host').click();
}
