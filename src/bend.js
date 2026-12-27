import * as THREE from 'three';
// Track curves: bend what the camera sees, leaving the straight-line game maths untouched.
export const bend = { value: 0 };
const project = 'gl_Position = projectionMatrix * mvPosition;';
const curve = `if (projectionMatrix[2][3] < -0.5) { float bd = clamp(-mvPosition.z - 6.0, 0.0, 220.0); mvPosition.x += uBend * bd * bd; }\n${project}`;
THREE.ShaderChunk.clipping_planes_pars_vertex += '\nuniform float uBend;';
THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace(project, curve);
THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace(project, curve);
THREE.Material.prototype.onBeforeCompile = function (shader) { shader.uniforms.uBend = bend; };
// alternating bends; the start line is straight
export const curveAt = d => 0.0005 * Math.min(1, Math.max(0, (d - 60) / 160)) * Math.max(-1, Math.min(1, 1.6 * Math.sin(d / 170) + 0.4 * Math.sin(d / 61)));
