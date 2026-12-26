// DOM HUD. Values come from authoritative snapshots or the explicitly local
// solo simulation. Repeated text and score markup are cached to avoid layout
// work on every animation frame.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SVG_NS = 'http://www.w3.org/2000/svg';

export class HUD {
  constructor() {
    this.menu = $('menu');
    this.game = $('game-hud');
    this.status = $('connection-status');
    this.killFeed = $('kill-feed');
    this.dead = $('dead-overlay');
    this.disconnect = $('disconnect-overlay');
    this.targetBox = $('target-box');
    this.radarContacts = $('radar-contacts');
    this.radarItems = new Map();
    this.textCache = new Map();
    this.lastHealth = 100;
    this.lastScoreSignature = '';
  }

  setText(id, value) {
    const text = String(value);
    if (this.textCache.get(id) === text) return;
    const element = $(id);
    if (element) element.textContent = text;
    this.textCache.set(id, text);
  }

  setStatus(text, detail = '') {
    this.status.textContent = detail ? `${text} · ${detail}` : text;
    this.status.dataset.state = text.toLowerCase().replace(/\s+/g, '-');
  }

  showGame() {
    this.menu.classList.add('hidden');
    this.game.classList.remove('hidden');
    this.disconnect.classList.add('hidden');
    this.dead.classList.add('hidden');
    this.lastHealth = 100;
    this.lastScoreSignature = '';
  }

  showMenu(message = '') {
    this.menu.classList.remove('hidden');
    this.game.classList.add('hidden');
    this.dead.classList.add('hidden');
    this.disconnect.classList.add('hidden');
    if (message) $('menu-message').textContent = message;
  }

  showDisconnect(show, text = 'Connection lost. Reconnecting…') {
    this.disconnect.classList.toggle('hidden', !show);
    if (show) $('disconnect-text').textContent = text;
  }

  updateRadar(players, own) {
    if (!this.radarContacts || !own) return;
    const forward = { x: 0, z: 1 };
    // The caller supplies the body forward vector through the radar metadata.
    const f = own.radarForward || { x: 0, z: 1 };
    const length = Math.hypot(f.x, f.z) || 1;
    forward.x = f.x / length;
    forward.z = f.z / length;
    const right = { x: forward.z, z: -forward.x };
    const range = 6000;
    const seen = new Set();
    for (const player of players) {
      if (player.id === own.id || player.status !== 'alive') continue;
      const dx = player.p.x - own.p.x;
      const dz = player.p.z - own.p.z;
      const along = dx * forward.x + dz * forward.z;
      const side = dx * right.x + dz * right.z;
      const distance = Math.hypot(dx, dz);
      if (distance > range) continue;
      const x = 60 + side / range * 52;
      const y = 60 - along / range * 52;
      let item = this.radarItems.get(player.id);
      if (!item) {
        item = document.createElementNS(SVG_NS, 'circle');
        item.setAttribute('r', '2.6');
        item.setAttribute('class', `radar-contact${player.id !== own.id ? ' enemy' : ''}`);
        this.radarContacts.appendChild(item);
        this.radarItems.set(player.id, item);
      }
      item.setAttribute('cx', x.toFixed(2));
      item.setAttribute('cy', y.toFixed(2));
      seen.add(player.id);
    }
    for (const [id, item] of this.radarItems) {
      if (!seen.has(id)) { item.remove(); this.radarItems.delete(id); }
    }
  }

  update(s) {
    const own = s.own;
    if (!own) return;
    this.ownId = own.id;
    const speed = Math.hypot(own.v.x, own.v.y, own.v.z);
    const f = s.forward || { x: 0, y: 0, z: 1 };
    const heading = (Math.atan2(f.x, f.z) * 180 / Math.PI + 360) % 360;
    this.setText('speed-value', Math.round(speed * 1.94384).toLocaleString());
    this.setText('alt-value', Math.round(own.p.y).toLocaleString());
    this.setText('heading-value', String(Math.round(heading) % 360).padStart(3, '0'));
    this.setText('throttle-value', `${Math.round(own.throttle * 100)}%`);
    this.setText('health-value', `${Math.max(0, Math.round(own.health))}`);
    this.setText('g-value', `${(own.gForce || 1).toFixed(1)} G`);
    this.setText('aoa-value', `${((own.alpha || 0) * 180 / Math.PI).toFixed(1)}°`);
    this.setText('mach-value', (own.mach || speed / 340.3).toFixed(2));
    this.setText('camera-value', s.cameraMode === 'cockpit' ? 'COCKPIT' : 'CHASE');
    this.setText('pilot-count', String(s.players.length));
    this.setText('ping-value', `${s.ping} ms`);
    this.setText('afterburner-indicator', 'AFTERBURNER');
    this.setText('airbrake-indicator', 'AIRBRAKE');
    this.setText('stall-indicator', 'STALL');
    this.setText('assist-indicator', String(own.assist || s.input.assist || 'assisted').toUpperCase());
    $('throttle-bar').style.width = `${Math.max(0, Math.min(100, own.throttle * 100))}%`;
    $('health-bar').style.width = `${Math.max(0, Math.min(100, own.health / (s.maxHealth || 100) * 100))}%`;
    $('g-value').classList.toggle('warning', (own.gForce || 1) > 6);
    $('afterburner-indicator').classList.toggle('active', !!own.afterburner);
    $('airbrake-indicator').classList.toggle('active', !!s.input.airbrake);
    $('stall-indicator').classList.toggle('active', (own.stall || 0) > 0.2);

    if (own.health < this.lastHealth) {
      $('damage-flash').classList.remove('flash');
      void $('damage-flash').offsetWidth;
      $('damage-flash').classList.add('flash');
    }
    this.lastHealth = own.health;

    const players = [...s.players].sort((a, b) => (b.kills || 0) - (a.kills || 0) || (a.deaths || 0) - (b.deaths || 0));
    const scoreSignature = players.map((p) => `${p.id}:${p.name}:${p.kills || 0}:${p.deaths || 0}:${p.status}:${Math.round(p.health)}`).join('|');
    if (scoreSignature !== this.lastScoreSignature) {
      $('scoreboard-rows').innerHTML = players.map((p) => `
        <div class="score-row ${p.id === own.id ? 'you' : ''} ${p.status !== 'alive' ? 'dead' : ''}">
          <span>${esc(p.name)}</span><span>${p.kills || 0} / ${p.deaths || 0}</span><span>${p.status === 'alive' ? Math.round(p.health) : 'DOWN'}</span>
        </div>`).join('');
      this.lastScoreSignature = scoreSignature;
    }

    if (s.target) {
      $('target-info').classList.remove('hidden');
      this.setText('target-name', s.target.name || '—');
      this.setText('target-distance', `${Math.round(s.target.distance)} m`);
      this.setText('target-health', `${Math.max(0, Math.round(s.target.health))} HP`);
      if (s.targetScreen && s.targetScreen.visible) {
        this.targetBox.classList.remove('hidden');
        this.targetBox.style.left = `${s.targetScreen.x}px`;
        this.targetBox.style.top = `${s.targetScreen.y}px`;
      } else this.targetBox.classList.add('hidden');
    } else {
      $('target-info').classList.add('hidden');
      this.targetBox.classList.add('hidden');
    }

    this.updateRadar(players, { ...own, radarForward: f });
    const isDead = own.status !== 'alive';
    this.dead.classList.toggle('hidden', !isDead);
    if (isDead) this.setText('respawn-countdown', `Respawn in ${Math.max(0, s.respawnIn || 0).toFixed(1)} s · press R`);
  }

  event(evt) {
    if (!evt) return;
    if (evt.type === 'kill') {
      const row = document.createElement('div');
      row.className = 'feed-row';
      row.textContent = evt.attacker ? `${evt.attackerName || 'Pilot'} destroyed ${evt.victimName || 'aircraft'}` : `${evt.victimName || 'Aircraft'} ${evt.kind === 'crash' ? 'crashed' : 'was destroyed'}`;
      this.killFeed.prepend(row);
      while (this.killFeed.children.length > 5) this.killFeed.lastChild.remove();
      setTimeout(() => row.remove(), 7000);
    } else if (evt.type === 'hit' && evt.target === this.ownId) {
      // The main loop also triggers the damage flash through health deltas.
    }
  }
}
