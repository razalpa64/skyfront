// shared/protocol.js
// Wire message schemas (JSON over WebSocket). Clients send only INTENT.
// The server never accepts client-authored position/health/score.

export const MSG = {
  JOIN: 'join',         // C->S { type, name, token? }
  WELCOME: 'welcome',   // S->C { type, id, token, you, world }
  INPUT: 'input',       // C->S { type, seq, pitch, roll, yaw, throttle, afterburner, airbrake, fire, assist }
  SNAPSHOT: 'snapshot', // S->C { type, t, youSeq, players[], projectiles[], events[] }
  PING: 'ping',         // C->S { type, t }
  PONG: 'pong',         // S->C { type, t }
  CHAT: 'chat',         // C->S / S->C { type, from, text }
  RESPAWN: 'respawn',   // C->S { type } -- server still decides when it is legal
};

// Event types carried inside a snapshot. Clients only RENDER these.
export const EVT = {
  EXPLOSION: 'explosion', // { x,y,z, big }
  HIT: 'hit',             // { target, attacker, dmg }
  KILL: 'kill',           // { victim, attacker, x,y,z }
  SPAWN: 'spawn',         // { id, x,y,z }
  RESPAWN: 'respawn',     // { id }
};
