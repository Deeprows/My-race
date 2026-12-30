// Driver accounts, stored on this device. To go online, replace read/write/register/login with calls to a server.
const KEY = 'hr_users', SESSION = 'hr_session', GUEST = 'dr_save'; // dr_save = progress from before accounts existed
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
export const AVATARS = ['🏁', '🏎️', '🔥', '⚡', '👑', '🦅', '🐺', '🚀'];
const fill = u => {
  for (const k of ['cash', 'coins', 'races', 'wins', 'over', 'distance', 'bestTime', 'car', 'cam']) u[k] ||= 0;
  u.history ||= []; u.avatar ||= AVATARS[0];
  return u;
};
let users = load(KEY, []).map(fill);
const guest = fill({ ...load(GUEST, {}), id: 'guest', name: 'GUEST' });
let me = users.find(u => u.id === load(SESSION, null) && u.provider === 'google') || (load(SESSION, null) === 'guest' ? guest : null);

export const current = () => me || guest;
export const signedIn = () => !!me;
export const allUsers = () => users;
export const persist = () => { store(KEY, users); store(GUEST, guest); };
const enter = u => { me = u; store(SESSION, u.id); return u; };
export const playAsGuest = () => enter(guest);
export const logout = () => { me = null; store(SESSION, null); };

// Google-backed account sign-in. The token is verified by the existing Deeprowss Worker.
const AUTH_ENDPOINT = 'https://deeprowss-feed.deeprows.workers.dev/fan/auth';
export async function signInWithGoogle(idToken, mode = 'login') {
  const response = await fetch(AUTH_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode, idToken })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok || !data.user?.id) {
    const error = new Error(data.error || 'Google sign-in failed. Please try again.');
    error.switchTo = data.switchTo;
    throw error;
  }
  const remote = data.user;
  let u = users.find(x => x.id === remote.id);
  if (!u) {
    const old = [...users].reverse().find(x => x.provider !== 'google'); // carry over an old PIN account
    // Keep progress earned as a guest when the player creates their first online account.
    const keepGuestProgress = !users.length || (guest.races || guest.cash || guest.coins || guest.wins);
    u = fill({
      ...(old ? { ...old, pin: undefined } : keepGuestProgress ? { ...guest, history: [...(guest.history || [])] } : {}),
      id: remote.id, name: (remote.name || remote.email?.split('@')[0] || 'DRIVER').slice(0, 14).toUpperCase(),
      email: remote.email || '', photo: remote.photo || '', avatar: remote.photo ? 'google' : AVATARS[0],
      joined: Date.now(), provider: 'google'
    });
    users = users.filter(x => x !== old);
    users.push(u);
    u.isNew = true;
  } else {
    if (!u.custom) u.name = (remote.name || u.name || 'DRIVER').slice(0, 14).toUpperCase();
    u.email = remote.email || u.email || '';
    u.photo = remote.photo || u.photo || '';
    u.provider = 'google';
    if (!u.avatar) u.avatar = u.photo ? 'google' : AVATARS[0];
  }
  persist();
  return enter(u);
}

export function saveProfile({ name, bio, country, avatar }) {
  if (!me || me.id === 'guest') return;
  name = String(name).trim().toUpperCase().replace(/\s+/g, ' ');
  if (!/^[\p{L}\p{N}_ ]{3,14}$/u.test(name)) throw new Error('Name: 3–14 letters or numbers');
  if (users.some(u => u !== me && u.name === name)) throw new Error('That name is taken');
  const clean = v => String(v).replace(/[<>&"]/g, '').trim();
  Object.assign(me, { name, bio: clean(bio).slice(0, 90), country: clean(country).slice(0, 24), avatar, custom: true });
  persist();
}
