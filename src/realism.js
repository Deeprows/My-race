// Surface detail for the scenery: grain, relief and uneven shine, projected in world space so it
// never stretches on big boxes. One small generated texture; no downloads.
import * as THREE from 'three';
import { bend } from './bend.js';

function noiseTexture(size = 512) { // tileable: R = fine-to-medium grain, G = broad patches
  const data = new Uint8Array(size * size * 4);
  const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x, y, cells, s) => {
    const fx = (x / size) * cells, fy = (y / size) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
    const u = (fx - x0) ** 2 * (3 - 2 * (fx - x0)), v = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
    const at = (i, j) => hash(i % cells, j % cells, s);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * u, b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * u;
    return a + (b - a) * v;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    data[i] = 255 * (noise(x, y, 16, 1) * 0.3 + noise(x, y, 64, 2) * 0.35 + noise(x, y, 256, 3) * 0.35);
    data[i + 1] = 255 * (noise(x, y, 4, 4) * 0.6 + noise(x, y, 12, 5) * 0.4);
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

let detail;
const done = new WeakSet();

function patch(mat, scale, contrast, bump) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uBend = bend; shader.uniforms.uDetail = { value: detail };
    shader.uniforms.uK = { value: new THREE.Vector3(scale, contrast, bump) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDetailPos;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 dPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          dPos = instanceMatrix * dPos;
        #endif
        vDetailPos = (modelMatrix * dPos).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDetailPos;\nuniform sampler2D uDetail;\nuniform vec3 uK;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 dW = pow(abs(normalize(cross(dFdx(vDetailPos), dFdy(vDetailPos)))), vec3(4.0));
        dW /= dW.x + dW.y + dW.z;
        vec3 q = vDetailPos * uK.x;
        vec2 dS = texture2D(uDetail, q.zy).rg * dW.x + texture2D(uDetail, q.xz).rg * dW.y + texture2D(uDetail, q.xy).rg * dW.z;
        float dGrain = dS.r - 0.5, dPatch = texture2D(uDetail, (vDetailPos.xz + vDetailPos.y) * uK.x * 0.13).g - 0.5;
        diffuseColor.rgb *= clamp(1.0 + (dGrain * 1.4 + dPatch) * uK.y, 0.35, 1.65);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor - dGrain * 0.5, 0.08, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), r1 = cross(sY, normal), r2 = cross(normal, sX);
        float det = dot(sX, r1);
        vec2 dH = vec2(dFdx(dGrain), dFdy(dGrain)) * uK.z;
        normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));`);
  };
  mat.needsUpdate = true;
}

// Call on static scenery only: the pattern is fixed to the world, so it would slide across moving things.
export function enrich(root) {
  detail ||= noiseTexture();
  const hsl = {};
  root.traverse(o => {
    for (const m of [].concat(o.material || [])) {
      if (done.has(m)) continue; done.add(m);
      // the road already has photographed maps; lamps and glass stay clean
      if (!m.isMeshStandardMaterial || m.normalMap || m.transparent || m.emissive.getHex() || m.roughness < 0.2) continue;
      m.color.getHSL(hsl);
      if (m.metalness > 0.5) patch(m, 0.9, 0.18, 0.015); // galvanised steel
      else if (hsl.s > 0.2 && hsl.h > 0.17 && hsl.h < 0.45) patch(m, 0.3, 0.75, 0.22); // grass, leaves
      else if (hsl.s > 0.2 && hsl.h > 0.03 && hsl.h <= 0.17) patch(m, 0.25, 0.5, 0.18); // sand, rock, bark
      else patch(m, 0.4, m.map ? 0.25 : 0.42, 0.07); // concrete, plaster, painted surfaces
    }
  });
}
