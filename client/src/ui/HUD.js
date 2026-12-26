// DOM HUD. All values come from the authoritative snapshot or local prediction.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class HUD {
  constructor() {
    this.menu = $('menu');
    this.game = $('game-hud');
    this.status = $('connection-status');
    this.killFeed = $('kill-feed');
    this.dead = $('dead-overlay');
    this.disconnect = $('disconnect-overlay');
    this.targetBox = $('target-box');
    this.lastHealth = 100;
  }

  setStatus(text, detail = '') {
    this.status.textContent = detail ? `${text} · ${detail}` : text;
    this.status.dataset.state = text.toLowerCase();
  }

  showGame() {
    this.menu.classList.add('hidden');
    this.game.classList.remove('hidden');
    this.disconnect.classList.add('hidden');
  }

  showMenu(message = '') {
    this.menu.classList.remove('hidden');
    this.game.classList.add('hidden');
    if (message) $('menu-message').textContent = message;
  }

  showDisconnect(show, text = 'Connection lost. Reconnecting…') {
    this.disconnect.classList.toggle('hidden', !show);
    if (show) $('disconnect-text').textContent = text;
  }

  update(s) {
    const own = s.own;
    if (!own) return;
    const speed = Math.hypot(own.v.x, own.v.y, own.v.z);
    const f = s.forward || { x: 0, y: 0, z: 1 };
    const heading = (Math.atan2(f.x, f.z) * 180 / Math.PI + 360) % 360;
    $('speed-value').textContent = Math.round(speed * 1.94384).toLocaleString();
    $('alt-value').textContent = Math.round(own.p.y).toLocaleString();
    $('heading-value').textContent = String(Math.round(heading)).padStart(3, '0');
    $('throttle-value').textContent = `${Math.round(own.throttle * 100)}%`;
    $('throttle-bar').style.width = `${Math.max(0, Math.min(100, own.throttle * 100))}%`;
    $('health-value').textContent = `${Math.max(0, Math.round(own.health))}`;
    $('health-bar').style.width = `${Math.max(0, Math.min(100, own.health / (s.maxHealth || 100) * 100))}%`;
    $('g-value').textContent = `${(own.gForce || 1).toFixed(1)} G`;
    $('g-value').classList.toggle('warning', (own.gForce || 1) > 6);
    $('aoa-value').textContent = `${((own.alpha || 0) * 180 / Math.PI).toFixed(1)}°`;
    $('mach-value').textContent = (own.mach || speed / 340.3).toFixed(2);
    $('camera-value').textContent = s.cameraMode === 'cockpit' ? 'COCKPIT' : 'CHASE';
    $('pilot-count').textContent = String(s.players.length);
    $('ping-value').textContent = `${s.ping} ms`;
    $('afterburner-indicator').classList.toggle('active', !!own.afterburner);
    $('airbrake-indicator').classList.toggle('active', !!s.input.airbrake);
    $('stall-indicator').classList.toggle('active', (own.stall || 0) > 0.2);
    $('assist-indicator').textContent = String(own.assist || s.assist || 'assisted').toUpperCase();

    if (own.health < this.lastHealth) {
      $('damage-flash').classList.remove('flash');
      void $('damage-flash').offsetWidth;
      $('damage-flash').classList.add('flash');
    }
    this.lastHealth = own.health;

    const rows = [...s.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map((p) => `
      <div class="score-row ${p.id === own.id ? 'you' : ''} ${p.status !== 'alive' ? 'dead' : ''}">
        <span>${esc(p.name)}</span><span>${p.kills} / ${p.deaths}</span><span>${p.status === 'alive' ? Math.round(p.health) : 'DOWN'}</span>
      </div>`).join('');
    $('scoreboard-rows').innerHTML = rows;

    if (s.target) {
      $('target-info').classList.remove('hidden');
      $('target-name').textContent = s.target.name;
      $('target-distance').textContent = `${Math.round(s.target.distance)} m`;
      $('target-health').textContent = `${Math.max(0, Math.round(s.target.health))} HP`;
      if (s.targetScreen && s.targetScreen.visible) {
        this.targetBox.classList.remove('hidden');
        this.targetBox.style.left = `${s.targetScreen.x}px`;
        this.targetBox.style.top = `${s.targetScreen.y}px`;
      } else this.targetBox.classList.add('hidden');
    } else {
      $('target-info').classList.add('hidden');
      this.targetBox.classList.add('hidden');
    }

    const isDead = own.status !== 'alive';
    this.dead.classList.toggle('hidden', !isDead);
    if (isDead) $('respawn-countdown').textContent = `Respawn in ${Math.max(0, s.respawnIn || 0).toFixed(1)} s · press R`;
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
    } else if (evt.type === 'hit' && evt.target === window.__skyfrontOwnId) {
      // The main loop also triggers the damage flash through health deltas.
    }
  }
}
