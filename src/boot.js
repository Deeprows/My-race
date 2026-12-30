// Lightweight startup gate. Do not create a second WebGL renderer for the splash screen.
// A second context can exhaust mobile GPU resources and stall the actual game renderer.
let resolveBoot;
export const bootShown = new Promise(resolve => { resolveBoot = resolve; });
const finish = () => { if (resolveBoot) { const resolve = resolveBoot; resolveBoot = null; resolve(); } };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', finish, { once: true });
else queueMicrotask(finish);
setTimeout(finish, 1200);
