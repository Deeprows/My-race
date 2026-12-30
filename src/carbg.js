// Live 3D supercar behind the Connectivity pages.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function carBackground(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100), car = new THREE.Group();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  for (const [color, x, z] of [[0xff1f3d, -5, -3], [0x3ee6ff, 5, -3], [0xfff0dd, 1, 6]]) {
    const light = new THREE.DirectionalLight(color, 2.5); light.position.set(x, 3, z); scene.add(light);
  }
  scene.add(car);
  new GLTFLoader().load(`${import.meta.env.BASE_URL}models/garage/flowing-red-supercar.glb`, ({ scene: m }) => {
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const s = 4.6 / Math.max(size.x, size.z);
    m.position.set(-mid.x, -box.min.y, -mid.z).multiplyScalar(s); m.scale.multiplyScalar(s);
    car.add(m);
  });
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  renderer.setAnimationLoop(now => {
    const w = canvas.clientWidth, h = canvas.clientHeight, tan = Math.tan(THREE.MathUtils.degToRad(16));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.setViewOffset(w, h, -w * 0.18, -h * 0.08, w, h); // car sits right of the text
    const d = Math.max(2.9 / (tan * camera.aspect), 2.3 / tan);
    camera.position.set(0, d * 0.22, d); camera.lookAt(0, 0.7, 0);
    car.rotation.y = -0.6 + (still ? 0 : Math.sin(now / 2600) * 0.25);
    renderer.render(scene, camera);
  });
}
