// Home screen: the six new cars on a turning ring in a dark studio.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeCar } from './assets.js';

const RX = 6, RZ = 6.5, HOLD = 4.5; // ring size, seconds each car stays in front

export function makeShowroom(renderer, onFeature) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 2, 0.1, 100);
  // Keep the home screen visually populated while car models are downloading.
  const backdrop = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'loading.jpg');
  backdrop.colorSpace = THREE.SRGBColorSpace;
  scene.background = backdrop;
  scene.fog = new THREE.Fog(0x0a101f, 24, 46);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; pmrem.dispose();
  const light = (color, power, x, y, z) => { const l = new THREE.DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); };
  light(0xffffff, 1.8, -5, 9, 8); light(0xffb060, 1.4, 8, 4, -9); light(0x4fdcff, 1.1, -9, 3, -6);

  const flat = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m); return m; };
  const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
  flat(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x0d1424, roughness: 0.38, metalness: 0.55 }), -0.02);
  flat(new THREE.RingGeometry(0.985, 1, 96), glow(0x4fdcff, 0.45), 0).scale.set(RX + 1.9, RZ + 1.9, 1);
  flat(new THREE.RingGeometry(0.97, 1, 96), glow(0xffffff, 0.14), 0).scale.set(RX - 1.9, RZ - 1.9, 1);
  const pad = flat(new THREE.CircleGeometry(3, 64), glow(0xffd21f, 0.09), 0.005); pad.position.z = RZ;
  flat(new THREE.RingGeometry(2.92, 3.04, 80), glow(0xffd21f), 0.01).position.z = RZ;
  for (let i = -7; i <= 7; i++) { // light strips on the back wall
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, i % 2 ? 3.4 : 5.2, 0.09), glow(i % 3 ? 0x2b4a86 : 0xffd21f));
    bar.position.set(i * 2.6, bar.geometry.parameters.height / 2, -14 + Math.abs(i) * 0.45); scene.add(bar);
  }

  let cars = [], turn = 0, target = 0, clock = 0, shown = -1, time = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = i => ((i % cars.length) + cars.length) % cars.length;

  return {
    build(list) { // [{ name, color }]
      for (const c of cars) scene.remove(c);
      cars = list.map(({ name, color }) => {
        const car = makeCar(color, true, 'sport', true, name);
        car.userData.fl?.forEach(f => (f.visible = false)); // parked: no exhaust flames
        car.traverse(o => (o.castShadow = false)); // the soft blob under each car is enough here
        scene.add(car); return car;
      });
      shown = -1;
    },
    show(i) { // bring car i to the front, turning the short way round
      let step = wrap(i - target); if (step > cars.length / 2) step -= cars.length;
      target += step; clock = 0;
    },
    render(dt, w, h) {
      if (!cars.length) return;
      time += dt;
      if (!calm.matches && (clock += dt) > HOLD) { clock = 0; target++; }
      turn += (target - turn) * Math.min(1, dt * 3);
      cars.forEach((car, i) => {
        const a = (i - turn) * Math.PI * 2 / cars.length, front = Math.max(0, Math.cos(a)) ** 8;
        car.position.set(Math.sin(a) * RX, 0, Math.cos(a) * RZ);
        car.rotation.y = Math.PI + 0.7 + (calm.matches ? 0 : Math.sin(time * 0.6) * 0.45 * front);
        car.scale.setScalar(1 + 0.15 * front);
      });
      const asp = w / h; // keep the whole ring in view on narrower screens
      camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(17)) * Math.max(1, 2.24 / asp)));
      camera.position.set(0, 4, 19); camera.lookAt(0, 0.5, 0);
      camera.setViewOffset(w, h, -0.09 * w, 0.03 * h, w, h);
      renderer.setRenderTarget(null); renderer.render(scene, camera);
      if (wrap(target) !== shown) { shown = wrap(target); onFeature(shown); }
    }
  };
}
