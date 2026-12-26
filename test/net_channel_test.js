import assert from 'node:assert/strict';
import { NetChannel } from '../client/src/net/NetChannel.js';

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances = [];

  constructor(url) {
    this.url = url;
    this.readyState = FakeWebSocket.CONNECTING;
    this.listeners = new Map();
    this.sent = [];
    this.failSend = false;
    FakeWebSocket.instances.push(this);
  }
  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }
  emit(type, event = {}) {
    for (const listener of this.listeners.get(type) || []) listener(event);
  }
  send(data) {
    if (this.failSend) throw new Error('simulated send failure');
    this.sent.push(data);
  }
  close() {
    this.readyState = FakeWebSocket.CLOSED;
    this.emit('close');
  }
}

globalThis.WebSocket = FakeWebSocket;
const statuses = [];
const sentInputs = [];
const channel = new NetChannel({
  url: 'ws://test.invalid',
  onStatus: (status) => statuses.push(status),
  onInputSent: (msg) => sentInputs.push(msg),
});

try {
  channel.connect();
  const first = FakeWebSocket.instances.at(-1);
  first.readyState = FakeWebSocket.OPEN;
  first.emit('open');
  channel.id = 1;
  channel.sendInput({ pitch: 0, roll: 0, yaw: 0, throttle: 0.7, assist: 'advanced' });
  channel._sendInput();
  assert.equal(sentInputs.length, 1);
  assert.equal(sentInputs[0].assist, 'advanced');
  assert.equal(JSON.parse(first.sent.at(-1)).assist, 'advanced');

  // Replace the socket without delivering the old close event first. The old
  // event must not mark the replacement as disconnected.
  first.readyState = FakeWebSocket.CLOSED;
  channel.connect();
  const second = FakeWebSocket.instances.at(-1);
  assert.notEqual(first, second);
  second.readyState = FakeWebSocket.OPEN;
  second.emit('open');
  const statusCount = statuses.length;
  first.emit('close');
  assert.equal(statuses.length, statusCount, 'stale close must be ignored');
  assert.equal(channel.socket, second);

  second.failSend = true;
  channel._sendInput();
  assert.equal(sentInputs.length, 1, 'failed sends must not enter prediction replay');

  const beforeManualClose = statuses.length;
  channel.disconnect();
  assert.equal(channel.socket, null);
  second.emit('close');
  assert.equal(statuses.length, beforeManualClose, 'manual disconnect should not emit a stale close status');
  console.log('✓ transport assist intent, stale-socket isolation, and send acknowledgement');
} finally {
  channel.disconnect();
}
