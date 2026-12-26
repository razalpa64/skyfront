// server/net.js
// Connection + session management over WebSocket. Routes INTENT only.
// Owns the authoritative Simulation and the snapshot broadcast loop.

import { WebSocketServer } from 'ws';
import { MSG } from '../shared/protocol.js';
import { NET, WORLD } from '../shared/constants.js';
import { Link } from './netsim.js';
import { Simulation } from './simulation.js';

export class GameNet {
  constructor({ sim, port, linkOpts } = {}) {
    this.sim = sim || new Simulation();
    this.linkOpts = linkOpts || { latency: NET.latencyMs, jitter: NET.jitterMs, loss: NET.lossPct / 100 };
    this.wss = null;
    this.clients = new Map(); // ws -> { playerId, link }
    this.port = port;
    this.snapshotSeq = 0;
  }

  attach(httpServer) {
    this.wss = new WebSocketServer({ server: httpServer });
    this.wss.on('connection', (ws) => this._onConnect(ws));
    this._snapTimer = setInterval(() => this._broadcast(), 1000 / 20);
    this._tickTimer = setInterval(() => this.sim.step(), 1000 / 60);
    return this;
  }

  _onConnect(ws) {
    const link = new Link(this.linkOpts);
    const rec = { playerId: null, link };
    this.clients.set(ws, rec);
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      link.send(() => this._onMessage(ws, rec, msg));
    });
    ws.on('close', () => this._onClose(ws, rec));
    ws.on('error', () => this._onClose(ws, rec));
  }

  _onClose(ws, rec) {
    if (rec.playerId != null) {
      const p = this.sim.players.get(rec.playerId);
      if (p) { p.connected = false; p.disconnectedAt = this.sim.time; }
    }
    this.clients.delete(ws);
  }

  _onMessage(ws, rec, msg) {
    if (!msg || !msg.type || this.clients.get(ws) !== rec) return;
    switch (msg.type) {
      case MSG.JOIN: {
        const token = typeof msg.token === 'string' ? msg.token : null;
        let player = rec.playerId != null ? this.sim.players.get(rec.playerId) : null;
        if (!player && token) player = this.sim.resumePlayer(token, msg.name);
        if (!player) player = this.sim.addPlayer(msg.name, msg.klass);
        rec.playerId = player.id;
        this._send(ws, rec, {
          type: MSG.WELCOME, id: player.id, token: player.token, klass: player.klass, name: player.name,
          you: player.state,
          world: { halfSize: WORLD.halfSize, spawnAltitude: WORLD.spawnAltitude },
        });
        break;
      }
      case MSG.INPUT:
        if (rec.playerId != null) this.sim.applyInput(rec.playerId, msg);
        break;
      case MSG.PING:
        this._send(ws, rec, { type: MSG.PONG, t: msg.t });
        break;
      case MSG.RESPAWN:
        if (rec.playerId != null) this.sim.requestRespawn(rec.playerId);
        break;
      case MSG.CHAT: {
        if (rec.playerId == null) return;
        const p = this.sim.players.get(rec.playerId);
        this._broadcastMsg({ type: MSG.CHAT, from: p ? p.name : '?', text: String(msg.text || '').slice(0, 120) });
        break;
      }
      default:
        // Unknown message types are ignored. A client cannot author state.
        break;
    }
  }

  _send(ws, rec, obj) {
    // Serialize now, not after a simulated delay: snapshots must be immutable
    // at the moment the server produced them.
    let data;
    try { data = JSON.stringify(obj); } catch { return; }
    rec.link.send(() => {
      if (ws.readyState === 1) {
        try { ws.send(data); } catch { /* close/reconnect handles it */ }
      }
    });
  }

  _broadcastMsg(obj) {
    for (const [ws, rec] of this.clients) this._send(ws, rec, obj);
  }

  _broadcast() {
    const seq = ++this.snapshotSeq;
    for (const [ws, rec] of this.clients) {
      if (rec.playerId == null) continue;
      const snap = this.sim.getSnapshot(rec.playerId);
      this._send(ws, rec, { type: MSG.SNAPSHOT, seq, ...snap });
    }
    this.sim.drainEvents();
  }

  close() {
    clearInterval(this._snapTimer);
    clearInterval(this._tickTimer);
    if (this.wss) this.wss.close();
  }
}
