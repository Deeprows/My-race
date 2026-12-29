// Receiver background: your own photo if public/receiver-bg.jpg exists,
// otherwise the 3D supercar at speed with fire streaming from its wheels.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function receiverBackground(canvas) {
  let loop = null, visible = true, renderer;
  const run = on => { visible = on; renderer?.setAnimationLoop(on ? loop : null); };
  const photo = new Image();
  photo.onload = () => (canvas.style.background = `url("${photo.src}") center/cover`);
  photo.onerror = () => { try { scene3d(); } catch { /* no WebGL: gradient only */ } };
  photo.src = './receiver-bg.jpg';

  function scene3d() {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100), car = new THREE.Group();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    for (const [color, x, z] of [[0xff5a1f, -5, -3], [0x3ee6ff, 5, -3], [0xfff0dd, 1, 6]]) {
      const light = new THREE.DirectionalLight(color, 2.5); light.position.set(x, 3, z); scene.add(light);
    }
    car.rotation.y = -1.05; // nose points down and left, flames trail to the right
    scene.add(car);

    const dot = document.createElement('canvas'); dot.width = dot.height = 64;
    const g = dot.getContext('2d'), fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, '#fff'); fade.addColorStop(0.4, '#fff9'); fade.addColorStop(1, '#fff0');
    g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(dot);
    const flames = [], streaks = [], hot = new THREE.Color(0xffe27a), cool = new THREE.Color(0xd91404);

    new GLTFLoader().load('./models/garage/flowing-red-supercar.glb', ({ scene: model }) => {
      const holder = new THREE.Group(); holder.add(model);
      let box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3());
      if (size.x > size.z) { model.rotation.y = Math.PI / 2; box = new THREE.Box3().setFromObject(holder); size = box.getSize(new THREE.Vector3()); }
      const mid = box.getCenter(new THREE.Vector3()), s = 4.6 / size.z;
      holder.scale.setScalar(s); holder.position.set(-mid.x, -box.min.y, -mid.z).multiplyScalar(s);
      car.add(holder);
      for (const x of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < 40; i++) {
        const f = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        f.userData = { x: x * size.x * s * 0.47, z: z * size.z * s * 0.31, age: i / 40, seed: Math.random() * 6.3 };
        car.add(f); flames.push(f);
      }
    });
    const line = new THREE.BoxGeometry(0.03, 0.01, 1.6);
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(line, new THREE.MeshBasicMaterial({ color: i % 3 ? 0xffb000 : 0x3ee6ff, transparent: true, opacity: 0.6 }));
      m.position.set((Math.random() - 0.5) * 9, 0.01, (Math.random() - 0.5) * 18);
      car.add(m); streaks.push(m);
    }

    let before = 0;
    loop = now => {
      const dt = Math.min((now - before) / 1000, 0.05); before = now;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.setViewOffset(w, h, w > h ? w * 0.1 : 0, w > h ? -h * 0.24 : -h * 0.04, w, h); // on the road, clear of the pairing card
      const d = Math.max(3.1 / (Math.tan(THREE.MathUtils.degToRad(16)) * camera.aspect), 9);
      camera.position.set(0, d * 0.24, d); camera.lookAt(0, 0.6, 0);
      for (const f of flames) {
        const u = f.userData, t = (u.age = (u.age + dt * 1.9) % 1), flick = Math.sin(now / 60 + u.seed);
        f.position.set(u.x + flick * 0.07 * t, 0.3 + t * t * 0.7 + Math.abs(flick) * 0.08, u.z - t * 1.7);
        f.scale.setScalar(0.55 * (1 - t) + 0.1);
        f.material.color.lerpColors(hot, cool, t); f.material.opacity = 0.75 * (1 - t);
      }
      for (const m of streaks) { m.position.z -= dt * 22; if (m.position.z < -9) m.position.z += 18; }
      car.position.y = Math.sin(now / 45) * 0.012; // road shake
      renderer.render(scene, camera);
    };
    run(visible);
  }
  return run;
}
