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
let me = users.find(u => u.id === load(SESSION, null)) || (load(SESSION, null) === 'guest' ? guest : null);

export const current = () => me || guest;
export const signedIn = () => !!me;
export const allUsers = () => users;
export const persist = () => { store(KEY, users); store(GUEST, guest); };
const enter = u => { me = u; store(SESSION, u.id); return u; };
export const playAsGuest = () => enter(guest);
export const logout = () => { me = null; store(SESSION, null); };

async function digest(text) { // the PIN only keeps friends who share the phone out of each other's profile
  if (crypto.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
  let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); // plain-http fallback
  return (h >>> 0).toString(16);
}
function check(name, pin) {
  name = name.trim().toUpperCase().replace(/\s+/g, ' ');
  if (!/^[A-Z0-9_ ]{3,14}$/.test(name)) throw new Error('Name: 3–14 letters or numbers');
  if (!/^\d{4}$/.test(pin)) throw new Error('PIN must be 4 digits');
  return name;
}
export async function register(name, pin, taken = []) {
  name = check(name, pin);
  if (name === 'GUEST' || taken.includes(name) || users.some(u => u.name === name)) throw new Error('That name is taken');
  const id = 'u' + Date.now().toString(36);
  const old = users.length ? {} : { ...guest, history: [...guest.history] }; // first account keeps earlier progress
  const u = fill({ ...old, id, name, pin: await digest(id + pin), joined: Date.now() });
  users.push(u); persist(); return enter(u);
}
export async function login(name, pin) {
  name = check(name, pin);
  const u = users.find(x => x.name === name);
  if (!u || u.pin !== (await digest(u.id + pin))) throw new Error('Wrong name or PIN');
  return enter(u);
}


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
    // Keep progress earned as a guest when the player creates their first online account.
    const keepGuestProgress = !users.length || (guest.races || guest.cash || guest.coins || guest.wins);
    u = fill({
      ...(keepGuestProgress ? { ...guest, history: [...(guest.history || [])] } : {}),
      id: remote.id, name: (remote.name || remote.email?.split('@')[0] || 'DRIVER').slice(0, 14).toUpperCase(),
      email: remote.email || '', photo: remote.photo || '', avatar: remote.photo ? 'google' : AVATARS[0],
      joined: Date.now(), provider: 'google'
    });
    users.push(u);
  } else {
    u.name = (remote.name || u.name || 'DRIVER').slice(0, 14).toUpperCase();
    u.email = remote.email || u.email || '';
    u.photo = remote.photo || u.photo || '';
    u.provider = 'google';
    if (!u.avatar) u.avatar = u.photo ? 'google' : AVATARS[0];
  }
  persist();
  return enter(u);
}
