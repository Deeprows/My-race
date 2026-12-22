import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Net } from './net.js';
import { loadModels } from './models.js';
import { makeCar, spinCar, makeTile, fillHill, CAR_LEN, TILE } from './assets.js';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmt = t => String((t / 60) | 0).padStart(2, '0') + ':' + String(t % 60 | 0).padStart(2, '0');
const rng = seed => { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
const ROAD_W = 16, LANES = [-6, -2, 2, 6], LANE_V = [22, 28, 34, 40];
const TILES = 10, GOAL = 3000, MAXV = 75, MAX_CRASH = 5;
const COLORS = [0xd01818, 0x1f6fe0, 0x20a040, 0xf2c200, 0xeeeeee, 0x222222, 0xff7a00, 0x18b5d6];
const AI_NAMES = ['NOVA', 'BLAZE', 'VORTEX', 'APEX', 'TITAN', 'FALCON', 'SHADOW', 'PHANTOM', 'ROCKET', 'STORM'];
let save; try { save = JSON.parse(localStorage.getItem('dr_save')) || { cash: 0 }; } catch { save = { cash: 0 }; }
const persist = () => { try { localStorage.setItem('dr_save', JSON.stringify(save)); } catch {} };
save.races ||= 0; save.wins ||= 0; save.bestTime ||= 0;
save.over ||= 0; save.distance ||= 0;


// ---------- renderer, sky, light ----------
const rotated = matchMedia('(orientation: portrait) and (pointer: coarse)'); // same query as the CSS
const viewW = () => rotated.matches ? innerHeight : innerWidth, viewH = () => rotated.matches ? innerWidth : innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(viewW(), viewH());
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.55;
$('#app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, viewW() / viewH(), 0.1, 2500);
scene.fog = new THREE.Fog(0xc9d6e3, 120, 700);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const sky = new Sky(); sky.scale.setScalar(2000); scene.add(sky);
const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(55), THREE.MathUtils.degToRad(160));
Object.assign(sky.material.uniforms.turbidity, { value: 6 }); sky.material.uniforms.rayleigh.value = 1.5;
sky.material.uniforms.mieCoefficient.value = 0.005; sky.material.uniforms.mieDirectionalG.value = 0.8;
sky.material.uniforms.sunPosition.value.copy(sun);
scene.add(new THREE.HemisphereLight(0xcfe3ff, 0xb99a6a, 1.2));
const dl = new THREE.DirectionalLight(0xfff0d8, 3.2);
dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048); dl.shadow.bias = -0.0004;
Object.assign(dl.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 });
scene.add(dl, dl.target);

// ---------- road tiles (theme: desert | city) ----------
let theme = 'desert', tiles = [];
function buildTiles(th) {
  theme = th; for (const t of tiles) scene.remove(t);
  tiles = Array.from({ length: TILES }, (_, i) => { const t = makeTile(th); t.position.z = TILE - i * TILE; scene.add(t); fillHill(t); return t; });
}
buildTiles('desert');

// Finish-line gantry: a visible overhead checkered banner and trackside pylons.
const finishGate = new THREE.Group();
const gateRed = new THREE.MeshStandardMaterial({ color: 0xf04b22, metalness: 0.35, roughness: 0.45 });
const gateDark = new THREE.MeshStandardMaterial({ color: 0x111923, metalness: 0.25, roughness: 0.55 });
const gateWhite = new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.65 });
for (const x of [-9.2, 9.2]) {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 7.2, 0.65), gateRed);
  post.position.set(x, 3.6, -GOAL); post.castShadow = true; finishGate.add(post);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 1.5), gateDark);
  foot.position.set(x, 0.18, -GOAL); finishGate.add(foot);
}
const header = new THREE.Mesh(new THREE.BoxGeometry(19.2, 1.8, 0.7), gateDark);
header.position.set(0, 7.0, -GOAL); header.castShadow = true; finishGate.add(header);
const bannerCanvas = document.createElement('canvas'); bannerCanvas.width = 1024; bannerCanvas.height = 128;
const bannerCtx = bannerCanvas.getContext('2d');
for (let y = 0; y < 4; y++) for (let x = 0; x < 32; x++) {
  bannerCtx.fillStyle = (x + y) % 2 ? '#f5f5f5' : '#151a22';
  bannerCtx.fillRect(x * 32, y * 32, 32, 32);
}
bannerCtx.fillStyle = '#f04b22'; bannerCtx.fillRect(384, 20, 256, 88);
bannerCtx.fillStyle = '#ffffff'; bannerCtx.font = '900 54px Arial'; bannerCtx.textAlign = 'center'; bannerCtx.textBaseline = 'middle';
bannerCtx.fillText('FINISH', 512, 65);
const bannerTex = new THREE.CanvasTexture(bannerCanvas); bannerTex.colorSpace = THREE.SRGBColorSpace;
const banner = new THREE.Mesh(new THREE.PlaneGeometry(18.8, 1.55), new THREE.MeshBasicMaterial({ map: bannerTex }));
banner.position.set(0, 7.0, -GOAL - 0.38); finishGate.add(banner);
const finishText = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, 0.18), new THREE.MeshBasicMaterial({ color: 0xff7b2d }));
finishText.position.set(0, 5.75, -GOAL); finishGate.add(finishText);
scene.add(finishGate);
const coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.12, 20).rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc400, metalness: 1, roughness: 0.3, emissive: 0x553300 });

// ---------- world & state ----------
let traffic = [], coinList = [], bots = [], player, room = '';
const remote = new Map();
const G = { mode: 'menu', T: 0, cd: 0, car: { x: 2, z: 0, v: 0, st: 0 }, coins: 0, over: 0, crashes: 0, hits: 0, ai: false, cool: 0, shake: 0, fin: {}, ids: [], idx: 0, send: 0, cash: 0 };
function buildWorld(seed) {
  const r = rng(seed);
  for (const o of [...traffic, ...coinList]) o.mesh && scene.remove(o.mesh);
  traffic = []; coinList = [];
  for (let l = 0; l < 4; l++) for (let z = -100 - r() * 60; z > -GOAL - 400; z -= 60 + r() * 160)
    { const k = r(), type = l < 2 && k < 0.08 ? 'bus' : l < 2 && k < 0.16 ? 'truck' : k < 0.5 ? 'sport' : k < 0.75 ? 'sedan' : 'suv'; traffic.push({ x: LANES[l], v: LANE_V[l], z0: z, type, len: CAR_LEN[type], dir: l < 2 ? 1 : -1, col: COLORS[(r() * COLORS.length) | 0], mesh: null, passed: false }); }
  for (let z = -60; z > -GOAL - 100; z -= 25 + r() * 35) coinList.push({ x: LANES[(r() * 4) | 0], z, mesh: null, got: false });
}
const tz = t => t.z0 + t.dir * t.v * G.T; // traffic is a pure function of race time, so every player sees the same cars
function setPlayer(idx) { if (player) scene.remove(player); player = makeCar(COLORS[idx % COLORS.length], true, 'sport'); scene.add(player); }
buildWorld(7); setPlayer(0);
loadModels().then(() => setPlayer(G.idx));

function begin(seed, ids, th = 'desert', vsComputer = false) {
  if (th !== theme) buildTiles(th);
  buildWorld(seed);
  for (const b of bots) scene.remove(b.mesh); bots = [];
  for (const id of [...remote.keys()]) dropRemote(id);
  G.ids = [...ids].sort(); G.idx = Math.max(0, G.ids.indexOf(net.id));
  Object.assign(G, { T: 0, cd: 3, coins: 0, over: 0, crashes: 0, hits: 0, ai: vsComputer, cool: 0, shake: 0, fin: {}, mode: 'count' });
  Object.assign(G.car, { x: LANES[G.idx % 4], z: 0, v: 0, st: 0 });
  setPlayer(G.idx);
  if (G.ai) for (let i = 0; i < 10; i++) { const lane = LANES[(i + 1) % LANES.length]; const mesh = makeCar(COLORS[(i + 2) % COLORS.length], false, 'sport'); scene.add(mesh); bots.push({ mesh, name: AI_NAMES[i], x: lane, z: G.car.z - 34 - i * 16, v: 43 + (i % 5) * 3.2, targetV: 47 + (i % 5) * 3.8, phase: i * 1.37, hit: 0, passed: false, finishTime: null }); }
  for (const s of ['#menu', '#end', '#pause']) $(s).hidden = true;
  $('#hud').hidden = false;
}

// ---------- networking ----------
const say = s => ($('#msg').textContent = s);
const net = new Net({
  peers: n => { if (net.host) say(`Room code: ${room}. Share it with friends.\nPlayers: ${n}/4`); },
  msg: m => {
    if (m.t === 's') {
      let r = remote.get(m.id);
      if (!r) { const mesh = makeCar(m.c, true, 'sport'); scene.add(mesh); r = { mesh, x: m.x, z: m.z }; remote.set(m.id, r); }
      Object.assign(r, { tx: m.x, tz: m.z, yaw: m.yaw, sp: m.sp, seen: performance.now() });
    } else if (m.t === 'start') begin(m.seed, m.ids, m.theme);
    else if (m.t === 'fin') { G.fin[m.id] = m.time; renderResults(); }
  },
  leave: id => dropRemote(id)
});
function dropRemote(id) { const r = remote.get(id); if (r) { scene.remove(r.mesh); remote.delete(id); } }
function renderResults() {
  const rows = Object.entries(G.fin).map(([id, time]) => ({
    name: id === net.id ? 'YOU' : (AI_NAMES.includes(id) ? id : 'PLAYER'),
    time, dnf: false
  }));
  if (G.ai) {
    for (const bot of bots) if (bot.finishTime === null && !rows.some(r => r.name === bot.name)) rows.push({ name: bot.name, time: Infinity, dnf: true });
  }
  if ((G.ai || G.mode === 'end') && !rows.some(r => r.name === 'YOU')) rows.push({ name: 'YOU', time: G.T, dnf: false });
  $('#res').textContent = rows.sort((a, b) => a.time - b.time)
    .map((r, i) => `${String(i + 1).padStart(2, '0')}  ${r.name.padEnd(8)}  ${r.dnf ? 'DNF' : fmt(r.time)}`).join('\n');
}// ---------- input ----------
const keys = {}, touch = { gas: false, brake: false, steer: null };
addEventListener('keydown', e => (keys[e.code] = true)); addEventListener('keyup', e => (keys[e.code] = false));
const held = (el, k) => { el.addEventListener('pointerdown', e => { e.preventDefault(); touch[k] = true; }); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, () => (touch[k] = false)); };
held($('#gas'), 'gas'); held($('#brake'), 'brake');
const wheel = $('#wheel'); let sx = 0;
wheel.addEventListener('pointerdown', e => { wheel.setPointerCapture(e.pointerId); sx = rotated.matches ? e.clientY : e.clientX; touch.steer = 0; });
wheel.addEventListener('pointermove', e => { if (touch.steer === null) return; touch.steer = clamp(((rotated.matches ? e.clientY : e.clientX) - sx) / 50, -1, 1); wheel.style.transform = `rotate(${touch.steer * 100}deg)`; });
for (const ev of ['pointerup', 'pointercancel']) wheel.addEventListener(ev, () => { touch.steer = null; wheel.style.transform = ''; });
const readInput = () => ({
  gas: touch.gas || keys.ArrowUp || keys.KeyW, brake: touch.brake || keys.ArrowDown || keys.KeyS || keys.Space,
  steer: touch.steer ?? ((keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0))
});

// ---------- audio ----------
let osc, vol;
function initAudio() {
  if (osc) return;
  const ac = new (window.AudioContext || window.webkitAudioContext)(), f = ac.createBiquadFilter();
  osc = ac.createOscillator(); osc.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 700;
  vol = ac.createGain(); vol.gain.value = 0; osc.connect(f).connect(vol).connect(ac.destination); osc.start();
}

// ---------- game loop ----------
function drive(dt) {
  const c = G.car, i = readInput();
  G.T += dt; G.cool -= dt;
  c.v += i.gas ? 24 * (1 - c.v / (MAXV * 1.15)) * dt : -5 * dt;
  if (i.brake) c.v -= 45 * dt;
  c.v = clamp(c.v, 0, MAXV);
  c.st += (i.steer - c.st) * Math.min(1, dt * 8);
  c.x += c.st * 9 * Math.min(1, c.v / 18) * (1 - (c.v / MAXV) * 0.35) * dt * 1.6;
  if (Math.abs(c.x) > 8.6) { c.v *= 1 - 0.8 * dt; G.shake = Math.max(G.shake, 0.3); } c.x = clamp(c.x, -9, 9);
  c.z -= c.v * dt;
  for (const t of traffic) {
    const z = tz(t);
    if (t.dir < 0 && !t.passed && z > c.z + 3) { t.passed = true; G.over++; }
    if (G.cool <= 0 && Math.abs(z - c.z) < t.len / 2 + 2.2 && Math.abs(t.x - c.x) < 2.2) {
      G.cool = 0.7;
      if (t.dir > 0) {
        G.crashes++; c.v *= 0.48; c.x = clamp(c.x + (c.x <= t.x ? -1 : 1) * 1.1, -9, 9); G.shake = 1.15;
      } else {
        t.x = clamp(t.x + Math.sign(t.x - c.x || 1) * 3.2, -8.5, 8.5);
        c.v = Math.max(c.v * 0.9, t.v * 0.68); G.hits++; G.shake = 0.55;
      }
    }
  }
  for (const b of bots) {
    if (b.finishTime !== null) continue;
    b.hit = Math.max(0, b.hit - dt); b.v += (b.targetV - b.v) * Math.min(1, dt * 0.22); b.z -= b.v * dt;
    b.x += Math.sin(G.T * 0.9 + b.phase) * 0.65 * dt;
    if (Math.abs(b.z - c.z) < 4.6 && Math.abs(b.x - c.x) < 2.5 && b.hit <= 0) {
      const side = Math.sign(b.x - c.x) || (c.x < 0 ? 1 : -1);
      b.x = clamp(b.x + side * 3.4, -8.7, 8.7); b.v = Math.max(18, b.v * 0.72); b.hit = 1.0;
      c.v *= 0.92; G.hits++; G.over++; G.shake = 0.8;
    }
    if (b.z > c.z + 24 && !b.passed) { b.passed = true; G.over++; }
    if (-b.z >= GOAL) { b.finishTime = G.T; G.fin[b.name] = G.T; renderResults(); }
  }
  for (const k of coinList) if (!k.got && Math.abs(k.z - c.z) < 2 && Math.abs(k.x - c.x) < 1.6) { k.got = true; G.coins++; k.mesh && (k.mesh.visible = false); }
  if (G.crashes >= MAX_CRASH) end('wrecked'); else if (-c.z >= GOAL) end('finish');
}
function end(kind) {
  G.mode = 'end';
  $('#end').classList.toggle('victory', kind === 'finish');
  G.cash = G.coins * 10 + G.over * 5 + (kind === 'finish' ? 200 : 0);
  save.cash += G.cash; save.races = (save.races||0)+1; if (kind === 'finish') save.wins = (save.wins||0)+1; save.over = (save.over||0)+G.over; save.distance = (save.distance||0)+Math.min(GOAL,Math.max(0,-G.car.z)); persist();
  if (kind === 'finish' && net.active) { G.fin[net.id] = G.T; net.send({ t: 'fin', id: net.id, time: G.T }); }
  $('#etitle').textContent = kind === 'finish' ? (G.ai && Object.entries(G.fin).filter(([name]) => name !== net.id).every(([, time]) => time >= G.T) ? '🏆 YOU ARE THE CHAMPION!' : '🏁 FINISH LINE!') : 'RACE OVER';
  $('#estats').textContent = `Time ${fmt(G.T)}\nCoins ${G.coins}   Overtakes ${G.over}\nRival hits ${G.hits}\nCash +${G.cash}  (total ${save.cash})`;
  $('#ad2x').disabled = false; $('#retry').hidden = net.active && !net.host;
  renderResults(); $('#end').hidden = false;
}
function update(dt) {
  const c = G.car;
  if (G.mode === 'count') { G.cd -= dt; $('#count').textContent = G.cd > 0 ? Math.ceil(G.cd) : 'GO!'; if (G.cd <= 0) { G.mode = 'race'; setTimeout(() => ($('#count').textContent = ''), 700); } }
  if (G.mode === 'race') drive(dt);
  if (G.mode === 'menu') { G.T += dt; c.v = 30; c.z -= c.v * dt; }
  for (const t of tiles) if (t.position.z - c.z > TILE * 1.5) t.position.z -= TILE * TILES;
  for (const t of traffic) {
    const z = tz(t), vis = z < c.z + 30 + t.len && z > c.z - 380;
    if (vis && !t.mesh) { t.mesh = makeCar(t.col, false, t.type); scene.add(t.mesh); }
    if (t.mesh) { t.mesh.visible = vis; t.mesh.position.set(t.x, 0, z); }
  }
  for (const b of bots) { b.mesh.visible = b.z < c.z + 35 && b.z > c.z - 420; b.mesh.position.set(b.x, 0, b.z); b.mesh.rotation.y = Math.sin(G.T + b.phase) * 0.025; spinCar(b.mesh, b.v, dt); }
  for (const k of coinList) {
    const vis = !k.got && k.z < c.z + 10 && k.z > c.z - 300;
    if (vis && !k.mesh) { k.mesh = new THREE.Mesh(coinGeo, coinMat); k.mesh.position.set(k.x, 1, k.z); scene.add(k.mesh); }
    if (k.mesh) { k.mesh.visible = vis; k.mesh.rotation.y = G.T * 3; }
  }
  player.position.set(c.x, 0, c.z); player.rotation.y = -c.st * 0.18; spinCar(player, c.v, dt);
  const now = performance.now();
  for (const [id, r] of remote) {
    if (now - r.seen > 4000) { dropRemote(id); continue; }
    const k = Math.min(1, dt * 10); r.x += (r.tx - r.x) * k; r.z += (r.tz - r.z) * k;
    r.mesh.position.set(r.x, 0, r.z); r.mesh.rotation.y = r.yaw; spinCar(r.mesh, r.sp, dt);
  }
  if (net.active && (G.mode === 'race' || G.mode === 'count') && (G.send += dt) > 0.066) {
    G.send = 0; net.send({ t: 's', id: net.id, x: +c.x.toFixed(2), z: +c.z.toFixed(1), yaw: +player.rotation.y.toFixed(3), sp: Math.round(c.v), c: COLORS[G.idx % COLORS.length] });
  }
  const sh = G.shake; G.shake = Math.max(0, sh - dt * 2);
  camera.position.set(c.x * 0.8 + (Math.random() - 0.5) * sh * 0.4, 3.1 + (Math.random() - 0.5) * sh * 0.2, c.z + 8.5);
  camera.lookAt(c.x * 0.9, 1.2, c.z - 14);
  camera.fov = 62 + c.v * 0.22; camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
  dl.position.set(c.x + sun.x * 60, sun.y * 60, c.z + sun.z * 60); dl.target.position.set(c.x, 0, c.z);
  if (osc) { osc.frequency.value = 45 + c.v * 3.5; vol.gain.value = G.mode === 'race' ? 0.04 : 0; }
  $('#coins').textContent = G.coins; $('#time').textContent = fmt(G.T); $('#dist').textContent = (-c.z / 1000).toFixed(2);
  $('#over').textContent = G.over; $('#crash').textContent = `${G.crashes}/${MAX_CRASH}`; $('#kmh').textContent = Math.round(c.v * 3.6);
  $('#pos').textContent = remote.size ? `P${1 + [...remote.values()].filter(r => r.z < c.z).length}/${remote.size + 1}` : '';
}
let last = performance.now();
renderer.setAnimationLoop(now => { const dt = Math.min((now - last) / 1000, 0.05); last = now; if (G.mode !== 'paused') update(dt); renderer.render(scene, camera); });
addEventListener('resize', () => { renderer.setSize(viewW(), viewH()); camera.aspect = viewW() / viewH(); });


const DEMO_DRIVERS = [
  {name:'NITRO KING',avatar:'👑',points:9840,wins:42,races:58,rate:72},
  {name:'APEX HUNTER',avatar:'⚡',points:9210,wins:37,races:54,rate:69},
  {name:'TURBO ACE',avatar:'🏎️',points:8870,wins:33,races:49,rate:67},
  {name:'ROAD PHANTOM',avatar:'👻',points:8420,wins:29,races:51,rate:57},
  {name:'BLAZE 77',avatar:'🔥',points:7960,wins:26,races:46,rate:57},
  {name:'DRIFT MASTER',avatar:'🛞',points:7510,wins:24,races:45,rate:53},
  {name:'NOVA SPEED',avatar:'🌟',points:7180,wins:21,races:43,rate:49},
  {name:'SHADOW X',avatar:'🌑',points:6840,wins:19,races:40,rate:48},
  {name:'REDLINE',avatar:'🚦',points:6420,wins:17,races:38,rate:45},
  {name:'STORM RIDER',avatar:'🌪️',points:5980,wins:15,races:36,rate:42},
  {name:'YOU',avatar:'🏁',points:Math.max(120,save.wins*240+save.races*45+save.over*2),wins:save.wins,races:save.races,rate:save.races?Math.round(save.wins/save.races*100):0,me:true}
];
function renderLeaderboard(){
  const ranked=[...DEMO_DRIVERS].sort((a,b)=>b.points-a.points);
  const top=ranked.slice(0,3), podiumOrder=[top[1],top[0],top[2]];
  $('#lbPodium').innerHTML=podiumOrder.map((p,i)=>`<div class="lb-pod ${i===1?'first':''}"><div class="lb-medal">${i===1?'🥇':i===0?'🥈':'🥉'}</div><div class="lb-name">${p.avatar} ${p.name}</div><div class="lb-points">${p.points.toLocaleString()} PTS</div><div class="lb-rank">${i===1?'1ST PLACE':i===0?'2ND PLACE':'3RD PLACE'}</div></div>`).join('');
  $('#lbTable').innerHTML='<div class="lb-row header"><span>#</span><span>DRIVER</span><span>POINTS</span><span>WINS</span><span>WIN RATE</span></div>'+ranked.map((p,i)=>`<div class="lb-row ${p.me?'me':''}"><span class="lb-muted">${String(i+1).padStart(2,'0')}</span><span class="lb-player"><span class="lb-avatar">${p.avatar}</span><span>${p.name}${p.me?' · YOU':''}</span></span><span class="lb-score">${p.points.toLocaleString()}</span><span>${p.wins}</span><span class="lb-muted">${p.rate}%</span></div>`).join('');
}

// ---------- menu, pause, end, rewarded ad ----------
async function lockLandscape() { // browsers only allow the lock in fullscreen
  try { if (matchMedia('(pointer: coarse)').matches && !document.fullscreenElement) await document.documentElement.requestFullscreen?.(); } catch {}
  try { await screen.orientation?.lock?.('landscape'); } catch {}
}
function showRewardedAd() { // placeholder: replace with an AdMob rewarded ad (see README)
  return new Promise(res => { const o = $('#ad'); let n = 3; o.hidden = false; const tick = () => { o.textContent = `Ad placeholder... ${n}s`; if (n-- <= 0) { o.hidden = true; res(true); } else setTimeout(tick, 1000); }; tick(); });
}
let pick = 'desert';
const THEMES = ['desert', 'city', 'industrial'];
$('#theme').onclick = () => { pick = THEMES[(THEMES.indexOf(pick) + 1) % 3]; $('#theme').textContent = 'Scene: ' + pick[0].toUpperCase() + pick.slice(1); };
$('#leaderboardBtn').onclick = () => { renderLeaderboard(); $('#leaderboard').hidden = false; };
$('#lbClose').onclick = () => { $('#leaderboard').hidden = true; };
$('#solo').onclick = () => { initAudio(); lockLandscape(); begin(Date.now() & 0xffffff, ['me'], pick, true); };
$('#host').onclick = async () => { initAudio(); lockLandscape(); try { say('Creating room...'); room = await net.createHost(); say(`Room code: ${room}. Share it with friends.\nPlayers: 1/4`); $('#go').hidden = false; } catch (e) { say('Could not create room: ' + (e.message || e.type)); } };
$('#join').onclick = async () => { initAudio(); lockLandscape(); try { say('Joining...'); await net.join($('#code').value); say('Connected. Waiting for the host to start...'); } catch (e) { say('Could not join: ' + (e.message || e.type)); } };
$('#go').onclick = () => { const seed = Date.now() & 0xffffff, ids = net.ids(); net.send({ t: 'start', seed, ids, theme: pick }); begin(seed, ids, pick); };
$('#retry').onclick = () => { const seed = Date.now() & 0xffffff, ids = net.active ? net.ids() : ['me']; if (net.active) net.send({ t: 'start', seed, ids, theme: pick }); begin(seed, ids, pick, G.ai); };
$('#ad2x').onclick = async () => { $('#ad2x').disabled = true; if (await showRewardedAd()) { save.cash += G.cash; persist(); $('#estats').textContent += `\nBonus +${G.cash} (total ${save.cash})`; G.cash *= 2; } };
$('#pbtn').onclick = () => { if (G.mode === 'race') { $('#pause').hidden = false; if (!net.active) G.mode = 'paused'; } };
$('#resume').onclick = () => { $('#pause').hidden = true; if (G.mode === 'paused') G.mode = 'race'; };
$('#quit').onclick = $('#menu2').onclick = () => location.reload();
