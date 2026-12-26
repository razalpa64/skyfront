import * as THREE from 'three';

function particleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.texture = particleTexture();
    this.particles = [];
    this.lights = [];
    this.particleScale = 1;
    this.maxParticles = 240;
    this.lightsEnabled = true;
  }

  setQuality(settings) {
    this.particleScale = settings.particleScale;
    this.maxParticles = Math.max(40, Math.round(240 * settings.particleScale));
    this.lightsEnabled = settings.preset === 'ultra' || (settings.preset === 'custom' && settings.bloom);
  }

  _spawn(position, velocity, life, color, size, additive = true, gravity = 0) {
    if (this.particles.length >= this.maxParticles) {
      const old = this.particles.shift();
      this.scene.remove(old.sprite); old.sprite.material.dispose();
    }
    const mat = new THREE.SpriteMaterial({ map: this.texture, color, transparent: true, opacity: 1, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(position.x, position.y, position.z);
    const scaledSize = size * Math.max(0.65, this.particleScale);
    sprite.scale.set(scaledSize, scaledSize, 1);
    this.scene.add(sprite);
    this.particles.push({ sprite, velocity: { ...velocity }, life, maxLife: life, size: scaledSize, gravity, additive });
  }

  explosion(position, big = false) {
    const count = Math.max(4, Math.round((big ? 34 : 14) * this.particleScale));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
      const speed = (big ? 18 : 9) + Math.random() * (big ? 42 : 22);
      const velocity = { x: Math.cos(a) * Math.cos(b) * speed, y: Math.sin(b) * speed + 8, z: Math.sin(a) * Math.cos(b) * speed };
      const color = i % 3 === 0 ? 0xffe2a0 : i % 3 === 1 ? 0xff7b32 : 0xff3b21;
      this._spawn(position, velocity, 0.45 + Math.random() * (big ? 1.1 : 0.5), color, (big ? 4 : 2) + Math.random() * 4, true, -9);
    }
    const smokeCount = Math.max(2, Math.round((big ? 16 : 7) * this.particleScale));
    for (let i = 0; i < smokeCount; i++) {
      this._spawn(position, { x: (Math.random() - 0.5) * 12, y: 4 + Math.random() * 10, z: (Math.random() - 0.5) * 12 }, 1.4 + Math.random() * 1.8, 0x53606a, 5 + Math.random() * 8, false, 1.5);
    }
    if (this.lightsEnabled) {
      const light = new THREE.PointLight(0xff8a3c, big ? 8 : 3, big ? 180 : 80, 2);
      light.position.set(position.x, position.y, position.z); this.scene.add(light);
      this.lights.push({ light, life: big ? 0.65 : 0.3, maxLife: big ? 0.65 : 0.3, intensity: big ? 8 : 3 });
    }
  }

  hit(position) {
    const count = Math.max(2, Math.round(7 * this.particleScale));
    for (let i = 0; i < count; i++) this._spawn(position, { x: (Math.random() - 0.5) * 25, y: (Math.random() - 0.5) * 25, z: (Math.random() - 0.5) * 25 }, 0.25 + Math.random() * 0.25, 0xffd27a, 1.2 + Math.random() * 2, true, -12);
  }

  vortex(position, side = 1) {
    this._spawn(position, { x: side * 1.5, y: 0.4, z: -5 }, 0.32, 0xe5fbff, 1.8, true, 0);
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.sprite); p.sprite.material.dispose(); this.particles.splice(i, 1); continue;
      }
      p.velocity.y += p.gravity * dt;
      p.sprite.position.x += p.velocity.x * dt; p.sprite.position.y += p.velocity.y * dt; p.sprite.position.z += p.velocity.z * dt;
      const t = p.life / p.maxLife;
      p.sprite.material.opacity = Math.min(1, t * 1.5);
      const scale = p.size * (1 + (1 - t) * (p.additive ? 1.8 : 2.8));
      p.sprite.scale.set(scale, scale, 1);
    }
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i]; l.life -= dt;
      if (l.life <= 0) { this.scene.remove(l.light); this.lights.splice(i, 1); }
      else l.light.intensity = l.intensity * (l.life / l.maxLife);
    }
  }

  dispose() {
    for (const p of this.particles) { this.scene.remove(p.sprite); p.sprite.material.dispose(); }
    for (const l of this.lights) this.scene.remove(l.light);
    this.particles.length = 0; this.lights.length = 0;
    this.texture.dispose();
  }
}
