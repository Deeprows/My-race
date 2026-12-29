// Auto graphics: picks a starting level for the phone, then follows the real frame rate during races.
export const LEVELS = [
  // ratio = render resolution, view = metres of road drawn, plants = share of leaves and flowers kept
  { ratio: 0.7, shadow: 0, bloom: false, view: 260, plants: 0.15 },
  { ratio: 0.9, shadow: 0, bloom: false, view: 340, plants: 0.4 },
  { ratio: 1.15, shadow: 1024, bloom: false, view: 500, plants: 0.7 },
  { ratio: 1.35, shadow: 1024, bloom: true, view: 1000, plants: 1 }
];
const FIXED = { low: 1, medium: 2, high: 3 }, KEY = 'hr_perf';

// Weak or software GPUs start low whatever the phone says about its memory and cores.
export const isWeakGpu = name => /swiftshader|llvmpipe|mali-(4\d\d|t[678]\d\d)|adreno \(tm\) ([34]\d\d|50\d)|powervr (sgx|rogue ge8)|videocore/i.test(name);

export function makePerf(detected, apply, store = globalThis.localStorage) {
  let auto = true, level = FIXED[detected] ?? 2, ceiling = LEVELS.length - 1;
  let time = 0, frames = 0, warm = 0, smooth = 0;
  try { const saved = store.getItem(KEY); if (saved !== null && LEVELS[+saved]) level = +saved; } catch {}
  const reset = () => { time = frames = smooth = warm = 0; };
  const set = n => {
    level = Math.max(0, Math.min(LEVELS.length - 1, n));
    try { store.setItem(KEY, level); } catch {}
    apply(LEVELS[level]);
  };
  return {
    get now() { return LEVELS[level]; },
    get level() { return level; },
    choose(setting) { // 'auto' or a fixed quality from Settings
      auto = !(setting in FIXED); reset();
      if (auto) apply(LEVELS[level]); else { level = FIXED[setting]; apply(LEVELS[level]); }
    },
    frame(seconds, racing) { // call once per frame with the true time since the last one
      if (!auto || !racing || seconds > 0.25) return; // pauses and app switches don't count
      if ((warm += seconds) < 1.5) return; // shaders are still compiling
      time += seconds; frames++;
      if (time < 1.5) return;
      const fps = frames / time; time = frames = 0;
      if (fps < 50 && level > 0) {
        ceiling = level - 1; // don't climb back into a level that was too slow
        set(level - (fps < 28 ? 2 : 1)); reset();
      } else if (fps > 57 && level < ceiling) {
        if (++smooth >= 4) { set(level + 1); reset(); }
      } else smooth = 0;
    }
  };
}
