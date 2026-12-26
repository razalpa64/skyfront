import * as THREE from 'three';

class ParticlePool {
  constructor(scene, capacity, additive) {
    this.scene = scene;
    this.capacity = capacity;
    this.maxActive = capacity;
    this.items = [];
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 3);
    this.sizes = new Float32Array(capacity);
    this.alphas = new Float32Array(capacity);
    this.geometry = new THREE.BufferGeometry();
    for (const [name, array, itemSize] of [
      ['position', this.positions, 3], ['aColor', this.colors, 3],
      ['aSize', this.sizes, 1], ['aAlpha', this.alphas, 1],
    ]) this.geometry.setAttribute(name, new THREE.BufferAttribute(array, itemSize).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (420.0 / max(1.0, -mv.z)), 1.0, 160.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float distanceToCenter = length(gl_PointCoord - vec2(0.5));
          float alpha = (1.0 - smoothstep(0.06, 0.5, distanceToCenter)) * vAlpha;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(vColor, alpha);
        }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
  }

  spawn(position, velocity, life, color, size, gravity = 0) {
    if (this.items.length >= this.maxActive) this.items.shift();
    this.items.push({
      position: { ...position }, velocity: { ...velocity }, life, maxLife: life,
      color: new THREE.Color(color), size, gravity,
    });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.life -= dt;
      if (item.life <= 0) { this.items.splice(i, 1); continue; }
      item.velocity.y += item.gravity * dt;
      item.position.x += item.velocity.x * dt;
      item.position.y += item.velocity.y * dt;
      item.position.z += item.velocity.z * dt;
    }
    for (let i = 0; i < this.items.length; i++) {
      const item = this.items[i], offset = i * 3;
      const t = Math.max(0, item.life / item.maxLife);
      this.positions[offset] = item.position.x;
      this.positions[offset + 1] = item.position.y;
      this.positions[offset + 2] = item.position.z;
      this.colors[offset] = item.color.r;
      this.colors[offset + 1] = item.color.g;
      this.colors[offset + 2] = item.color.b;
      this.sizes[i] = item.size * (1 + (1 - t) * 1.8);
      this.alphas[i] = Math.min(1, t * 1.5);
    }
    this.geometry.setDrawRange(0, this.items.length);
    for (const name of ['position', 'aColor', 'aSize', 'aAlpha']) this.geometry.attributes[name].needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
    this.items.length = 0;
  }
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.particleScale = 1;
    this.lightsEnabled = true;
    this.lights = [];
    this.additive = new ParticlePool(scene, 1200, true);
    this.smoke = new ParticlePool(scene, 700, false);
  }

  setQuality(settings) {
    this.particleScale = settings.particleScale;
    this.additive.maxActive = Math.min(this.additive.capacity, Math.max(40, Math.round(650 * settings.particleScale)));
    this.smoke.maxActive = Math.min(this.smoke.capacity, Math.max(30, Math.round(360 * settings.particleScale)));
    this.lightsEnabled = settings.preset === 'ultra' || (settings.preset === 'custom' && settings.bloom);
  }

  _spawn(position, velocity, life, color, size, additive = true, gravity = 0) {
    const scaledSize = size * Math.max(0.65, this.particleScale);
    (additive ? this.additive : this.smoke).spawn(position, velocity, life, color, scaledSize, gravity);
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
    this._spawn(position, { x: side * 1.5, y: 0.4, z: -5 }, 0.42, 0xe5fbff, 1.4, true, 0);
  }

  update(dt) {
    this.additive.update(dt);
    this.smoke.update(dt);
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const item = this.lights[i]; item.life -= dt;
      if (item.life <= 0) { this.scene.remove(item.light); this.lights.splice(i, 1); }
      else item.light.intensity = item.intensity * (item.life / item.maxLife);
    }
  }

  dispose() {
    this.additive.dispose();
    this.smoke.dispose();
    for (const item of this.lights) this.scene.remove(item.light);
    this.lights.length = 0;
  }
}
