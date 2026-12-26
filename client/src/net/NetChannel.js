// Browser transport. The only gameplay data sent upstream is pilot intent.
import { MSG } from '../../../shared/protocol.js';
import { INPUT_HZ } from '../../../shared/constants.js';
import { SKYFRONT_WS_URL } from '../config.js';

export class NetChannel {
  constructor(opts = {}) {
    this.name = opts.name || 'Pilot';
    this.klass = opts.klass || 'FALCON';
    this.token = opts.token || null;
    this.onWelcome = opts.onWelcome || (() => {});
    this.onSnapshot = opts.onSnapshot || (() => {});
    this.onStatus = opts.onStatus || (() => {});
    this.onPong = opts.onPong || (() => {});
    this.onInputSent = opts.onInputSent || (() => {});
    this.url = opts.url || SKYFRONT_WS_URL || `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
    this.socket = null;
    this.id = null;
    this.lastSnapshotSeq = 0;
    this.seq = 0;
    this.latestInput = null;
    this.manualClose = false;
    this.reconnectTimer = null;
    this.inputTimer = null;
    this.pingTimer = null;
    this.joinTimer = null;
    this.pingSentAt = 0;
    this.ping = 0;
  }

  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) return;
    this.manualClose = false;
    clearTimeout(this.reconnectTimer);
    this.onStatus('connecting');
    let ws;
    try { ws = new WebSocket(this.url); } catch (err) {
      this.onStatus('error', err.message);
      return;
    }
    this.socket = ws;
    // A previous socket can close after a replacement has already connected.
    // Such stale events must not tear down the new session.
    ws.addEventListener('open', () => { if (this.socket === ws) this._opened(); });
    ws.addEventListener('message', (event) => { if (this.socket === ws) this._message(event.data); });
    ws.addEventListener('close', () => { if (this.socket === ws) this._closed(); });
    ws.addEventListener('error', () => { if (this.socket === ws) this.onStatus('error'); });
  }

  _opened() {
    this.reconnectAttempts = 0;
    this.onStatus('connected');
    const join = () => this.send({ type: MSG.JOIN, name: this.name, klass: this.klass, token: this.token });
    join();
    // If the welcome itself is lost, retry the idempotent join.
    clearInterval(this.joinTimer);
    this.joinTimer = setInterval(() => { if (this.id == null) join(); }, 1000);
    clearInterval(this.inputTimer);
    clearInterval(this.pingTimer);
    this.inputTimer = setInterval(() => this._sendInput(), 1000 / INPUT_HZ);
    this.pingTimer = setInterval(() => {
      this.pingSentAt = performance.now();
      this.send({ type: MSG.PING, t: this.pingSentAt });
    }, 2000);
  }

  _message(raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || !msg.type) return;
    if (msg.type === MSG.WELCOME) {
      const newSession = this.id == null;
      this.id = msg.id;
      this.token = msg.token;
      if (newSession) this.seq = 0;
      clearInterval(this.joinTimer);
      this.joinTimer = null;
      this.lastSnapshotSeq = 0;
      this.onWelcome(msg);
    } else if (msg.type === MSG.SNAPSHOT) {
      // Link impairment can reorder delayed messages; never apply an old snapshot.
      if (typeof msg.seq === 'number' && msg.seq <= this.lastSnapshotSeq) return;
      if (typeof msg.seq === 'number') this.lastSnapshotSeq = msg.seq;
      this.onSnapshot(msg);
    } else if (msg.type === MSG.PONG) {
      this.ping = Math.max(0, Math.round(performance.now() - this.pingSentAt));
      this.onPong(this.ping);
    } else if (msg.type === MSG.CHAT) {
      this.onStatus('chat', msg);
    }
  }

  _closed() {
    clearInterval(this.inputTimer);
    clearInterval(this.pingTimer);
    clearInterval(this.joinTimer);
    this.joinTimer = null;
    this.inputTimer = null;
    this.pingTimer = null;
    this.socket = null;
    this.id = null;
    if (this.manualClose) { this.onStatus('closed'); return; }
    this.onStatus('reconnecting');
    const delay = Math.min(5000, 500 * Math.pow(1.7, this.reconnectAttempts || 0));
    this.reconnectAttempts = (this.reconnectAttempts || 0) + 1;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  _sendInput() {
    if (!this.latestInput || this.id == null || !this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const i = this.latestInput;
    const msg = {
      type: MSG.INPUT,
      seq: ++this.seq,
      pitch: i.pitch, roll: i.roll, yaw: i.yaw,
      throttle: i.throttle, afterburner: !!i.afterburner,
      airbrake: !!i.airbrake, fire: !!i.fire,
      assist: i.assist || 'assisted',
    };
    if (this.send(msg)) this.onInputSent(msg);
  }

  sendInput(input) { this.latestInput = input; }
  requestRespawn() { return this.send({ type: MSG.RESPAWN }); }
  send(obj) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(JSON.stringify(obj));
        return true;
      } catch { return false; }
    }
    return false;
  }

  disconnect() {
    this.manualClose = true;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.inputTimer);
    clearInterval(this.pingTimer);
    clearInterval(this.joinTimer);
    this.joinTimer = null;
    this.inputTimer = null;
    this.pingTimer = null;
    const socket = this.socket;
    // Clear first so the close event is ignored as a stale socket event.
    this.socket = null;
    this.id = null;
    if (socket) {
      try { socket.close(); } catch { /* already closed */ }
    }
  }
}
