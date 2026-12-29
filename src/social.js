// Sign-in, leaderboard and driver profile screens.
import * as sfx from './sfx.js';
import { AVATARS, current, signedIn, allUsers, persist, register, login, logout, playAsGuest, signInWithGoogle } from './account.js';

const $ = s => document.querySelector(s);
const fmt = t => (t ? String((t / 60) | 0).padStart(2, '0') + ':' + String(t % 60 | 0).padStart(2, '0') : '—');
const LINK = '<button class="ac-link" data-go="connect" aria-label="Connectivity">🔗<span> Connectivity</span></button>';
const points = u => u.wins * 240 + u.races * 45 + u.over * 2;
const SAMPLE = [['NITRO KING', '👑', 9840, 42, 58], ['APEX HUNTER', '⚡', 9210, 37, 54], ['TURBO ACE', '🏎️', 8870, 33, 49], ['ROAD PHANTOM', '👻', 8420, 29, 51], ['BLAZE 77', '🔥', 7960, 26, 46], ['DRIFT MASTER', '🛞', 7510, 24, 45], ['NOVA SPEED', '🌟', 7180, 21, 43], ['SHADOW X', '🌑', 6840, 19, 40], ['REDLINE', '🚦', 6420, 17, 38], ['STORM RIDER', '🌪️', 5980, 15, 36]];
const THEMES = ['desert', 'city', 'industrial'];
const face = u => {
  const photo = u?.avatar === 'google' && /^https:\/\/[^"'<>]+$/.test(u.photo || '') ? u.photo : '';
  return photo ? `<img src="${photo}" alt="" style="width:1em;height:1em;border-radius:50%;object-fit:cover;vertical-align:middle">` : (u?.avatar || '🏁');
};

function sampleDriver([name, avatar, pts, wins, races], i) {
  const rate = wins / races;
  return { id: 's' + i, name, avatar, pts, wins, races, sample: true, bestTime: 46 + i * 1.4, over: pts >> 3,
    history: Array.from({ length: 6 }, (_, k) => { const win = (k * 7 + i) % 10 < rate * 10; return { at: Date.now() - (k + 1) * 86400000, mode: 'Race', theme: THEMES[(i + k) % 3], place: win ? 1 : 2 + ((i + k) % 4), field: 12, time: 46 + i * 1.4 + k * 1.7 }; }),
    rival: { name, color: [0xffc400, 0x18b5d6, 0xd01818, 0x9fb4c7, 0xff7a00, 0x20a040, 0x1f6fe0, 0x3b4252, 0xe63a1e, 0x8e44ad][i], top: 73 - i * 1.3, acc: 26 - i * 0.7 } };
}
const drivers = () => [...SAMPLE.map(sampleDriver), ...[...allUsers(), ...(current().id === 'guest' ? [current()] : [])].map(u => ({ ...u, pts: points(u), user: u }))]
  .sort((a, b) => b.pts - a.pts).map((d, i) => ({ ...d, rank: i + 1 }));

export function initSocial({ onUser, onDuel, onInvite }) {
  let back = 'menu';
  const show = id => { for (const s of ['menu', 'login', 'leaderboard', 'profile']) $('#' + s).hidden = s !== id; $('#chip').hidden = id !== 'menu'; };
  const home = () => {
    const u = current(), guest = u.id === 'guest';
    $('#chip').innerHTML = guest
      ? `${LINK}<div class="ac-top"><span class="ac-face">👤</span><div><b>Join the grid</b><small>Save your record and get ranked</small></div></div><button class="ac-main" data-go="new">Create account</button><button class="sec" data-go="in">I already have one · Sign in</button>`
      : `${LINK}<div class="ac-top"><span class="ac-face">${face(u)}</span><div><b>${u.name}</b><small>Rank #${drivers().find(d => d.id === u.id).rank}</small></div></div><div class="ac-stats"><span><b>${u.races}</b>Races</span><span><b>${u.wins}</b>Wins</span><span><b>${u.cash}</b>Cash</span></div><button class="ac-main" data-go="profile">View profile ›</button>`;
    show('menu');
  };

  // ----- sign in -----
  // Google Identity Services uses the same web client and verified account endpoint as Deeprowss.
  const GOOGLE_CLIENT_ID = '227439941748-dqcen8jgapsbr7h4ddfl0aooiic5368t.apps.googleusercontent.com';
  const initGoogle = () => {
    if (!window.google?.accounts?.id || !$('#googleAuthBtn')) return;
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: async response => {
        if (!response?.credential) return;
        $('#err').textContent = 'Connecting your Google account…';
        $('#auth').disabled = true;
        try {
          await signInWithGoogle(response.credential, creating ? 'signup' : 'login');
          entered();
        } catch (e) {
          if (e.switchTo === 'login') mode(false);
          else if (e.switchTo === 'signup') mode(true);
          $('#err').textContent = e.message;
        } finally { $('#auth').disabled = false; }
      }
    });
    mode(creating);
  };
  const gis = document.createElement('script');
  gis.src = 'https://accounts.google.com/gsi/client';
  gis.async = true; gis.defer = true; gis.onload = initGoogle;
  gis.onerror = () => { if ($('#err')) $('#err').textContent = 'Google sign-in could not load. Check your connection.'; };
  document.head.appendChild(gis);

  let creating = !allUsers().length;
  const mode = c => {
    creating = c; $('#err').textContent = '';
    $('#tabNew').classList.toggle('sec', !c); $('#tabIn').classList.toggle('sec', c);
    $('#auth').textContent = c ? 'Create account  →' : 'Sign in  →';
    $('#lgTitle').textContent = c ? 'Create your driver' : 'Welcome back';
    if (window.google?.accounts?.id && $('#googleAuthBtn')) {
      $('#googleAuthBtn').innerHTML = '';
      window.google.accounts.id.renderButton($('#googleAuthBtn'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width: 280 });
    }
  };
  $('#tabNew').onclick = () => mode(true); $('#tabIn').onclick = () => mode(false);
  const entered = () => { $('#pin').value = ''; onUser(); home(); };
  $('#auth').onclick = async () => {
    try { await (creating ? register($('#uname').value, $('#pin').value, SAMPLE.map(s => s[0])) : login($('#uname').value, $('#pin').value)); entered(); }
    catch (e) { sfx.error(); $('#err').textContent = e.message; }
  };
  $('#pin').onkeydown = e => { if (e.key === 'Enter') $('#auth').click(); };
  $('#guest').onclick = () => { playAsGuest(); entered(); };

  // ----- leaderboard -----
  function leaderboard() {
    const all = drivers(), me = all.find(d => d.id === current().id);
    // 11 rows: you and other accounts on this device always appear (so they can be challenged), the rest are the top drivers
    const local = all.filter(d => !d.sample).sort((a, b) => (b.id === me.id) - (a.id === me.id) || a.rank - b.rank).slice(0, 6);
    const list = [...local, ...all.filter(d => d.sample).slice(0, 11 - local.length)].sort((a, b) => a.rank - b.rank);
    $('#lbPodium').innerHTML = [1, 0, 2].map(i => { const p = all[i]; return `<button class="lb-pod p${i + 1}" data-id="${p.id}"><span class="lb-face">${face(p)}</span><span class="lb-name">${p.name}</span><span class="lb-points">${p.pts.toLocaleString()}</span><span class="lb-step">${i + 1}</span></button>`; }).join('');
    $('#lbMe').innerHTML = [['Your rank', '#' + me.rank], ['Points', me.pts.toLocaleString()], ['Wins', me.wins], ['Races', me.races]].map(([n, v]) => `<div><b>${v}</b><span>${n}</span></div>`).join('');
    $('#lbTable').innerHTML = '<div class="lb-row header"><span>#</span><span>Driver</span><span>Points</span><span>Wins</span><span></span></div>' + list.map(p => `<button class="lb-row ${p.id === me.id ? 'me' : ''}" data-id="${p.id}"><span class="lb-muted">${p.rank}</span><span class="lb-player">${face(p)} ${p.name}</span><span class="lb-score">${p.pts.toLocaleString()}</span><span>${p.wins}</span><span class="lb-muted">›</span></button>`).join('');
    show('leaderboard');
  }
  $('#leaderboard').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) profile(b.dataset.id, 'leaderboard'); });
  $('#lbClose').onclick = home;
  $('#leaderboardBtn').onclick = leaderboard;

  // ----- profile -----
  function profile(id, from) {
    back = from;
    const d = drivers().find(x => x.id === id), mine = id === current().id;
    $('#pfFace').innerHTML = face(d); $('#pfName').textContent = d.name;
    $('#pfSub').textContent = [d.email || '', `Rank #${d.rank}`, d.sample ? 'Sample driver' : d.joined ? 'Joined ' + new Date(d.joined).toLocaleDateString() : 'Guest'].filter(Boolean).join(' · ');
    $('#pfStats').innerHTML = [['Points', d.pts.toLocaleString()], ['Races', d.races], ['Wins', d.wins], ['Win rate', d.races ? Math.round((d.wins / d.races) * 100) + '%' : '—'], ['Best time', fmt(d.bestTime)], ['Overtakes', d.over]].map(([n, v]) => `<div><b>${v}</b><span>${n}</span></div>`).join('');
    const rows = d.history.slice(0, 6);
    $('#pfHistory').innerHTML = '<div class="h-row header"><span>Result</span><span>Race</span><span>Time</span><span>Date</span></div>' + (rows.length ? rows.map(r => `<div class="h-row"><span class="badge ${r.place === 1 ? 'win' : r.place ? '' : 'dnf'}">${r.place ? `P${r.place}/${r.field}` : 'DNF'}</span><span>${r.opp ? 'vs ' + r.opp : r.mode} · ${r.theme[0].toUpperCase() + r.theme.slice(1)}</span><span>${r.place ? fmt(r.time) : '—'}</span><span class="lb-muted">${new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span></div>`).join('') : '<p class="empty">No races yet. Finish one and it appears here.</p>');
    const act = $('#pfAction');
    act.textContent = mine ? '📨 Challenge a friend online' : `⚔ Challenge ${d.name}`;
    $('#pfHint').textContent = mine ? 'Creates a room code to send to a friend.' : d.sample ? '1-on-1 against a computer driver with their pace.' : d.ghost ? `Race the ghost of their ${fmt(d.ghost.time)} run on the same road.` : 'No recorded run yet: they need to finish a race first.';
    act.disabled = !mine && !d.sample && !d.ghost;
    act.onclick = () => {
      if (mine) { home(); onInvite(); return; }
      show(''); onDuel(d.sample ? { ...d.rival } : { name: d.name, color: 0x7fd4ff, ghost: d.ghost });
    };
    $('#pfAvatar').hidden = $('#pfOut').hidden = !mine;
    $('#pfAvatar').onclick = () => { const u = current(); const choices = u.photo ? ['google', ...AVATARS] : AVATARS; u.avatar = choices[(choices.indexOf(u.avatar) + 1) % choices.length]; persist(); profile(id, from); };
    show('profile');
  }
  $('#pfBack').onclick = () => (back === 'leaderboard' ? leaderboard() : home());
  $('#pfOut').onclick = () => { logout(); $('#uname').value = ''; mode(false); show('login'); };
  $('#chip').onclick = e => {
    const go = e.target.closest('[data-go]')?.dataset.go || (current().id !== 'guest' && 'profile'); // a driver's whole card opens the profile
    if (go === 'connect') location.href = './connectivity.html'; // relative: works on GitHub Pages too
    else if (go === 'profile') profile(current().id, 'menu');
    else if (go) { mode(go === 'new'); show('login'); }
  };
  $('#lgClose').onclick = () => { if (!signedIn()) playAsGuest(); entered(); };
  $('#eye').onclick = () => { $('#pin').type = $('#pin').type === 'password' ? 'text' : 'password'; };

  mode(creating);
  home();
  return { home }; // refreshes the cash on the driver card
}
