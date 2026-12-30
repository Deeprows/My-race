const $ = s => document.querySelector(s);
let peer, connection, last = 0, newest = 0, url = '', qrGeneration = 0;
const status = (text, state = 'wait') => { $('#status').textContent = text; $('.live').dataset.state = state; };
const loadGame = () => { if (!$('#game').getAttribute('src')) $('#game').src = './index.html?tv=1'; };
const toGame = data => $('#game').contentWindow.postMessage({ type: 'highway-rush-gamepad', ...data }, location.origin);
let background = () => {}, sceneStarted = false;
const loadScene = () => {
  if (sceneStarted) return;
  sceneStarted = true;
  import('./receiverbg.js').then(m => { background = m.receiverBackground($('#bg')); background(!$('#pair').hidden); }).catch(e => console.warn('Background unavailable', e));
};
let starter;
const autoStart = () => { clearInterval(starter); toGame({ cmd: 'autostart' }); starter = setInterval(() => toGame({ cmd: 'autostart' }), 500); };
addEventListener('message', e => {
  if (e.origin === location.origin && e.source === $('#game').contentWindow && e.data?.type === 'highway-rush-hud' && connection?.open) connection.send({ t: 'hud', ...e.data.hud });
  if (e.origin === location.origin && e.data?.type === 'highway-rush-state' && e.data.racing) clearInterval(starter);
});
const panel = open => {
  background(open);
  $('#pair').hidden = !open; $('#chip').hidden = open;
  $('#chip').textContent = connection ? '● Phone connected' : 'Pair a phone';
  if (!open) $('#game').focus();
};
const letGo = () => { last = 0; toGame({ input: {} }); };

// Always have a second QR renderer available. This prevents a failed or delayed
// bundled QR module from leaving the receiver with a blank QR panel.
function showQrImage(src, generation, fallback = false) {
  if (generation !== qrGeneration) return;
  const image = $('#qr');
  image.onload = () => {
    if (generation !== qrGeneration) return;
    image.hidden = false;
    $('#retry').hidden = true;
    if (fallback) status('QR ready. Scan to connect.', 'ready');
  };
  image.onerror = () => {
    if (generation !== qrGeneration) return;
    image.hidden = true;
    status('QR could not be displayed. Use the six-digit code below or try again.', 'error');
    $('#retry').hidden = false;
  };
  image.src = src;
  if (image.complete && image.naturalWidth) image.hidden = false;
}

async function renderPairingQr(target, generation) {
  let fallbackStarted = false;
  const fallback = () => {
    if (fallbackStarted || generation !== qrGeneration) return;
    fallbackStarted = true;
    const remote = 'https://api.qrserver.com/v1/create-qr-code/?size=512x512&margin=12&data=' + encodeURIComponent(target);
    showQrImage(remote, generation, true);
  };
  // Use a remote fallback if the bundled QR module is unavailable or stalls.
  const fallbackTimer = setTimeout(fallback, 4500);
  try {
    const { default: QRCode } = await import('qrcode');
    const dataUrl = await QRCode.toDataURL(target, {
      width: 512, margin: 2, errorCorrectionLevel: 'M',
      color: { dark: '#080808', light: '#ffffff' }
    });
    if (generation !== qrGeneration || fallbackStarted) return;
    clearTimeout(fallbackTimer);
    showQrImage(dataUrl, generation);
  } catch (e) {
    console.error('Local QR generation failed; using fallback.', e);
    fallback();
  }
}

async function start() {
  const generation = ++qrGeneration;
  const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X');
  $('#pin').innerHTML = [...code].map(c => `<b>${c}</b>`).join('');
  url = new URL('./controller.html?code=' + code, location.href).href;
  $('#qr').hidden = true;
  $('#retry').hidden = true;
  status('Preparing QR and registering receiver…');
  // Keep the QR visible even while PeerJS is still registering. The phone retries
  // briefly if it scans during this registration window.
  renderPairingQr(url, generation);

  let ready = false;
  const readyTimer = setTimeout(() => {
    if (ready) return;
    status('Still connecting. Check the internet, or try again.', 'error');
    $('#retry').hidden = false;
    loadScene();
  }, 12000);
  try {
    const { Peer } = await import('peerjs');
    peer = new Peer('hrtv-' + code.toLowerCase());
  } catch (e) {
    console.error(e);
    clearTimeout(readyTimer);
    status('Pairing could not load. Check the internet, then try again.', 'error');
    $('#retry').hidden = false;
    return;
  }
  peer.on('open', () => {
    ready = true;
    clearTimeout(readyTimer);
    if (!connection) status('Ready. Waiting for your phone…', 'ready');
    loadGame(); loadScene();
  });
  peer.on('connection', c => {
    c.on('open', () => {
      const old = connection; connection = c; newest = 0; old?.close();
      status('Phone connected ✓', 'ready'); loadGame(); panel(false); autoStart();
    });
    c.on('data', d => {
      if (c !== connection || !d) return;
      if (d.t === 'ping') c.send({ t: 'pong', at: d.at });
      if (d.t === 'input' && !(d.n <= newest)) { newest = d.n || newest; last = Date.now(); toGame({ input: d.input }); }
      if (d.t === 'cmd' && !(d.k && d.k === c.lastCmd)) { c.lastCmd = d.k; toGame({ cmd: d.cmd }); }
    });
    c.on('close', () => {
      if (c !== connection) return;
      connection = null; clearInterval(starter); letGo(); status('Phone disconnected. Waiting…'); panel(true);
    });
  });
  peer.on('disconnected', () => {
    if (!peer.destroyed) {
      status('Reconnecting to pairing service…');
      setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000);
    }
  });
  peer.on('error', e => {
    clearTimeout(readyTimer);
    if (e.type === 'unavailable-id') {
      peer.destroy();
      status('Pairing code already in use. Generating another…');
      setTimeout(start, 250);
    } else {
      status('Pairing error: ' + e.type + '. Check the internet, then try again.', 'error'); $('#retry').hidden = false;
    }
  });
}
setInterval(() => { if (last && Date.now() - last > 700) letGo(); }, 200);
$('#chip').onclick = () => panel(true);
$('#retry').onclick = () => {
  try { peer?.destroy(); } catch {}
  peer = null; connection = null;
  start();
};
start();
