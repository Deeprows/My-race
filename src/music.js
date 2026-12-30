// One soundtrack for every page: the main theme on the home screen, a shuffled song everywhere else.
const MAIN = 'race-music';
const OTHERS = ['gorilla', 'gangster', 'trap', 'vikings'];
const FADE = 0.9; // seconds of crossfade between songs
const url = name => `${import.meta.env.BASE_URL}audio/${name}.mp3`;

// Shuffle bag: every song plays once before any repeats. Kept for the visit, so it carries across pages.
function pick(current) {
  let bag = [];
  try { bag = JSON.parse(sessionStorage.getItem('hr_bag')) || []; } catch {}
  bag = bag.filter(name => OTHERS.includes(name));
  if (!bag.length) bag = OTHERS.map(name => [Math.random(), name]).sort().map(x => x[1]);
  let i = bag.findIndex(name => name !== current);
  if (i < 0) i = 0;
  const [name] = bag.splice(i, 1);
  try { sessionStorage.setItem('hr_bag', JSON.stringify(bag)); } catch {}
  return name;
}

export function createMusic(ac, out) {
  const decks = [0, 1].map(() => {
    const audio = new Audio(), level = ac.createGain();
    audio.preload = 'auto'; level.gain.value = 0;
    ac.createMediaElementSource(audio).connect(level).connect(out);
    return { audio, level, stop: 0 };
  });
  let live = 0, song = '', page = null, paused = false;
  const fade = (deck, to) => {
    const g = deck.level.gain, t = ac.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + FADE);
  };
  function play(name) {
    if (name === song) return;
    const old = decks[live], next = decks[live ^= 1];
    song = name;
    clearTimeout(next.stop);
    next.audio.src = url(name);
    fade(old, 0); fade(next, 1);
    old.stop = setTimeout(() => old.audio.pause(), FADE * 1000 + 50);
    if (!paused) next.audio.play().catch(() => {});
  }
  for (const d of decks) d.audio.addEventListener('ended', () => { if (d === decks[live]) play(pick(song)); });
  return {
    show(next) { if (next !== page) { page = next; play(next === 'home' ? MAIN : pick(song)); } },
    pause() { paused = true; for (const d of decks) d.audio.pause(); },
    resume() { paused = false; const a = decks[live].audio; if (song && a.paused) a.play().catch(() => {}); },
    get waiting() { return !!song && decks[live].audio.paused; }
  };
}

// For the pages outside the game (connectivity, controller, TV pairing): uses the game's music setting.
export function pageMusic(page, isOn = () => true) {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const volume = ac.createGain(); volume.connect(ac.destination);
    const music = createMusic(ac, volume);
    const sync = () => {
      let level = 0.4;
      try { level = Number(localStorage.getItem('hr_music_level') ?? level); } catch {}
      volume.gain.value = level;
      if (document.hidden || !isOn()) { music.pause(); return; }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      music.resume();
    };
    music.show(page); sync();
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, sync, true);
    document.addEventListener('visibilitychange', sync);
    return { sync };
  } catch (e) { console.warn('Music unavailable', e); return { sync() {} }; }
}
