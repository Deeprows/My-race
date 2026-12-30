import { Peer } from 'peerjs';
const PFX = 'dhw-';
// Serverless room-code multiplayer over WebRTC. The host relays messages between guests (max 4 players).
export class Net {
  constructor(on) { this.on = on; this.conns = new Map(); this.peer = null; this.host = false; }
  get active() { return !!this.peer && !this.peer.destroyed; }
  get id() { return this.peer?.id; }
  ids() { return [this.id, ...this.conns.keys()]; }
  async _ice() { // STUN finds direct routes; TURN (public/net-config.json) relays when mobile networks block them
    if (this.ice) return this.ice;
    const stun = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
    try {
      const cfg = await (await fetch('./net-config.json', { cache: 'no-store' })).json();
      if (cfg.iceServers?.length) this.ice = [...stun, ...cfg.iceServers];
    } catch {}
    return this.ice;
  }
  async _open(id) {
    this.peer?.destroy(); this.peer = null; this.host = false; this.conns.clear(); this.seen?.clear(); // leave any earlier room
    const ice = await this._ice();
    return new Promise((res, rej) => {
      const p = new Peer(id, ice ? { config: { iceServers: ice } } : undefined);
      let settled = false;
      const fail = e => {
        if (settled) { this.on.error?.(e); return; }
        settled = true; p.destroy(); rej(e);
      };
      p.on('open', () => {
        if (settled) return;
        settled = true; this.peer = p;
        p.on('error', e => this.on.error?.(e));
        p.on('disconnected', () => setTimeout(() => { if (!p.destroyed) p.reconnect(); }, 2000));
        res();
      });
      p.on('error', fail);
    });
  }
  async createHost() {
    for (let i = 0; i < 5; i++) {
      const code = Math.random().toString(36).slice(2, 6).toUpperCase();
      try { await this._open(PFX + code); this.host = true; this.peer.on('connection', c => this._wire(c)); return code; }
      catch (e) { if (e.type !== 'unavailable-id') throw e; }
    }
    throw new Error('No room code available');
  }
  async join(code) {
    const room = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(room)) throw new Error('Enter a valid 4-character room code');
    await this._open();
    const peer = this.peer, c = peer.connect(PFX + room, { serialization: 'json', reliable: false });
    try {
      await new Promise((res, rej) => {
        let settled = false;
        const finish = (err) => {
          if (settled) return;
          settled = true; clearTimeout(timer);
          peer.off?.('error', onPeerError); c.off?.('error', onConnError);
          err ? rej(err) : res();
        };
        const onPeerError = e => finish(e.type === 'peer-unavailable' ? new Error('Room not found. Check the code and try again.') : e);
        const onConnError = e => finish(e);
        const timer = setTimeout(() => finish(new Error('Connection timed out. Check your internet and room code.')), 10000);
        c.on('open', () => finish());
        c.on('error', onConnError);
        peer.on('error', onPeerError);
      });
      this._wire(c);
    } catch (e) {
      c.close(); peer.destroy(); if (this.peer === peer) this.peer = null;
      this.host = false; this.conns.clear();
      throw e;
    }
  }
  _wire(c) {
    const reg = () => {
      if (this.conns.has(c.peer)) return;
      if (this.host && this.conns.size >= 3) {
        try { c.send({ t: 'room-full', message: 'This room already has 4 players.' }); } catch {}
        setTimeout(() => c.close(), 150);
        return;
      }
      this.conns.set(c.peer, c);
      this._broadcastLobby();
      this.on.peers?.(this.conns.size + 1);
    };
    c.open ? reg() : c.on('open', reg);
    c.on('data', d => {
      if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.t !== 'string') return;
      if (this.host && !this.conns.has(c.peer)) return; // a turned-away 5th player
      if (d.t === 'room-full') { this.conns.delete(c.peer); this.close(); this.on.error?.(new Error(d.message || 'Room is full')); return; }
      if (d.t === 'lobby') { this.on.lobby?.(d.players, d.ids); return; }
      if (d.t === 'host-left') { this.on.hostLeft?.(); return; }
      if (d.t === 's') {
        const seen = (this.seen ||= new Map());
        if (d.n <= seen.get(d.id)) return; // drop late positions
        seen.set(d.id, d.n);
      }
      if (this.host) for (const [id, o] of this.conns) if (id !== c.peer && o.open) {
        try { o.send(d); } catch (e) { this.on.error?.(e); }
      }
      this.on.msg?.(d);
    });
    c.on('close', () => {
      if (this.conns.delete(c.peer)) {
        this._broadcastLobby();
        this.on.peers?.(this.conns.size + 1);
        this.on.leave?.(c.peer);
        if (!this.host) this.on.hostLeft?.();
      }
    });
    c.on('error', e => this.on.error?.(e));
  }
  _broadcastLobby() {
    if (!this.host) return;
    const players = this.conns.size + 1, ids = this.ids();
    for (const c of this.conns.values()) if (c.open) {
      try { c.send({ t: 'lobby', players, ids }); } catch (e) { this.on.error?.(e); }
    }
  }
  send(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return;
    const state = d.t === 's';
    if (state) d = { ...d, n: (this.seq = (this.seq || 0) + 1) };
    for (const c of this.conns.values()) if (c.open) {
      if (state && c.dataChannel?.bufferedAmount > 16000) continue; // skip rather than queue lag
      try { c.send(d); } catch (e) { this.on.error?.(e); }
    }
  }
  close() {
    for (const c of this.conns.values()) c.close();
    this.conns.clear(); this.seen?.clear(); this.peer?.destroy(); this.peer = null; this.host = false;
    this.on.peers?.(0);
  }
}
