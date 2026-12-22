import { Peer } from 'peerjs';
const PFX = 'dhw-';
// Serverless room-code multiplayer over WebRTC. The host relays messages between guests (max 4 players).
export class Net {
  constructor(on) { this.on = on; this.conns = new Map(); this.peer = null; this.host = false; }
  get active() { return !!this.peer; }
  get id() { return this.peer?.id; }
  ids() { return [this.id, ...this.conns.keys()]; }
  _open(id) {
    return new Promise((res, rej) => {
      const p = new Peer(id);
      p.on('open', () => { this.peer = p; res(); });
      p.on('error', e => { if (!this.peer) { p.destroy(); rej(e); } else this.on.error?.(e); });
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
    await this._open();
    const c = this.peer.connect(PFX + code.trim().toUpperCase(), { serialization: 'json' });
    await new Promise((res, rej) => {
      c.on('open', res);
      this.peer.on('error', e => rej(e.type === 'peer-unavailable' ? new Error('Room not found') : e));
      setTimeout(() => rej(new Error('Timed out')), 9000);
    });
    this._wire(c);
  }
  _wire(c) {
    const reg = () => { if (this.conns.size >= 3) return c.close(); this.conns.set(c.peer, c); this.on.peers?.(this.conns.size + 1); };
    c.open ? reg() : c.on('open', reg);
    c.on('data', d => {
      if (this.host) for (const [id, o] of this.conns) if (id !== c.peer && o.open) o.send(d);
      this.on.msg?.(d);
    });
    c.on('close', () => { if (this.conns.delete(c.peer)) { this.on.peers?.(this.conns.size + 1); this.on.leave?.(c.peer); } });
  }
  send(d) { for (const c of this.conns.values()) if (c.open) c.send(d); }
}
