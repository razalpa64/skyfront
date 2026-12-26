import * as THREE from 'three';
import { Environment } from './Environment.js';
import { Effects } from './Effects.js';
import { PostFX } from './PostFX.js';
import { getGraphicsSettings } from './GraphicsSettings.js';
import { AircraftModel } from '../aircraft/AircraftModel.js';
import { heightAt } from '../../../shared/terrain.js';

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

export class Renderer {
  constructor(container, initialPreset = 'high', custom = {}) {
    this.container = container;
    this.settings = getGraphicsSettings(initialPreset, custom);
    this.quality = this.settings.preset;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9bb6c1, this.settings.fogDensity);
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.35, 60000);
    this.camera.position.set(0, 1800, 2500);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(this._pixelRatioFor(this.settings));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.62;
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xc4e8ff, 0x34443a, 1.6));
    this.sun = new THREE.DirectionalLight(0xffe0b0, 2.4);
    this.sun.position.set(-3000, 5000, -4000);
    this.sun.castShadow = this.settings.shadows;
    this.sun.shadow.mapSize.set(this.settings.shadowMapSize, this.settings.shadowMapSize);
    this.sun.shadow.camera.left = -500;
    this.sun.shadow.camera.right = 500;
    this.sun.shadow.camera.top = 500;
    this.sun.shadow.camera.bottom = -500;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 6000;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.35;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.menuLight = new THREE.DirectionalLight(0xe2f0ff, 3.6);
    this.menuLight.visible = false;
    this.scene.add(this.menuLight);
    this.scene.add(this.menuLight.target);

    this.environment = new Environment(this.scene, this.renderer);
    this.effects = new Effects(this.scene);
    this.models = new Map();
    this.projectiles = new Map();
    this.projectileGeometry = new THREE.SphereGeometry(0.42, 6, 4);
    this.projectileMaterial = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    this.cameraMode = 'chase';
    this.hasCameraTarget = false;
    this.postFX = null;
    this.postFXFailed = false;
    this._basePixelRatio = this.renderer.getPixelRatio();
    this._adaptiveRatio = this._basePixelRatio;
    this._frameTimeAverage = 16.67;
    this._lastAdaptiveCheck = 0;
    this._q = new THREE.Quaternion();
    this._f = new THREE.Vector3();
    this._u = new THREE.Vector3();
    this._position = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._projectVector = new THREE.Vector3();
    this._projectileVelocity = new THREE.Vector3();
    this._syncPlayers = [];
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.applySettings(this.settings);
  }

  _pixelRatioFor(settings) {
    const requested = Math.min(2, Math.max(0.5, settings.pixelRatio));
    // High tiers do not supersample a standard 1x display. Custom remains an
    // explicit user-controlled render scale, including high-DPI displays.
    if (settings.preset === 'custom') return requested;
    const deviceRatio = window.devicePixelRatio || 1;
    return Math.min(requested, Math.max(1, Math.min(deviceRatio, 1.5)));
  }

  _adaptRenderScale(dt) {
    if (!['high', 'ultra'].includes(this.settings.preset) || !(dt > 0)) return;
    this._frameTimeAverage += (Math.min(dt, 0.25) * 1000 - this._frameTimeAverage) * 0.045;
    const now = performance.now();
    if (now - this._lastAdaptiveCheck < 3000) return;
    this._lastAdaptiveCheck = now;
    const fps = 1000 / Math.max(1, this._frameTimeAverage);
    let next = this._adaptiveRatio;
    if (fps < 42 && next > 0.7) next = Math.max(0.7, next - 0.15);
    else if (fps > 57 && next < this._basePixelRatio) next = Math.min(this._basePixelRatio, next + 0.1);
    if (Math.abs(next - this._adaptiveRatio) > 0.001) {
      this._adaptiveRatio = next;
      this.renderer.setPixelRatio(next);
      this.resize();
    }
  }

  resize() {
    const width = innerWidth, height = innerHeight;
    const ratio = this.renderer.getPixelRatio();
    const sizeChanged = width !== this._width || height !== this._height;
    const ratioChanged = ratio !== this._pixelRatio;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (sizeChanged || ratioChanged || this._width == null) this.renderer.setSize(width, height);
    if (this.postFX && (sizeChanged || ratioChanged || this._width == null)) {
      this.postFX.setPixelRatio(ratio);
      this.postFX.setSize(width, height);
    }
    this._width = width;
    this._height = height;
    this._pixelRatio = ratio;
  }

  _ensurePostFX() {
    if (this.postFX || this.postFXFailed) return;
    try {
      this.postFX = new PostFX(this.renderer, this.scene, this.camera);
      this.postFX.setPixelRatio(this.renderer.getPixelRatio());
      this.postFX.setSize(innerWidth, innerHeight);
    } catch (error) {
      // A browser without float render targets still gets the direct renderer.
      this.postFXFailed = true;
      this.postFX = null;
      console.warn('Cinematic post-processing unavailable; using direct rendering.', error);
    }
  }

  applySettings(settings) {
    this.settings = settings;
    this.quality = settings.preset;
    this._basePixelRatio = this._pixelRatioFor(settings);
    this._adaptiveRatio = this._basePixelRatio;
    this.renderer.setPixelRatio(this._adaptiveRatio);
    this._frameTimeAverage = 16.67;
    this._lastAdaptiveCheck = 0;
    this.renderer.shadowMap.enabled = settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = settings.shadows;
    if (this.sun.shadow.mapSize.x !== settings.shadowMapSize) {
      this.sun.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.scene.fog.density = settings.fogDensity;
    this.environment.setQuality(settings);
    this.effects.setQuality?.(settings);
    for (const model of this.models.values()) {
      model.setShadows?.(settings.shadows);
      model.setQuality?.(settings);
    }
    this.showcase?.setShadows?.(settings.shadows);
    this.showcase?.setQuality?.(settings);
    if (settings.postProcessing) this._ensurePostFX();
    if (this.postFX) this.postFX.setEnabled(settings.postProcessing, settings.bloom, settings.motionBlur, settings.godRays);
    this.resize();
  }

  setQuality(preset = 'high', custom = {}) {
    if (typeof preset === 'object') {
      this.applySettings(preset);
      return;
    }
    this.applySettings(getGraphicsSettings(preset, custom));
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    this.hasCameraTarget = false;
    const ownModel = this.models.get(this.ownId);
    ownModel?.setCameraMode?.(this.cameraMode);
    return this.cameraMode;
  }

  syncAircraft(players) {
    const ids = new Set(players.map((p) => p.id));
    for (const [id, model] of this.models) {
      if (!ids.has(id)) { this.scene.remove(model.group); model.dispose(); this.models.delete(id); }
    }
    for (const p of players) {
      if (!this.models.has(p.id) || this.models.get(p.id).klass !== p.klass) {
        const old = this.models.get(p.id);
        if (old) { this.scene.remove(old.group); old.dispose(); }
        const model = new AircraftModel(p.klass);
        model.setShadows(this.settings.shadows);
        model.setQuality(this.settings);
        this.models.set(p.id, model);
        this.scene.add(model.group);
      }
    }
  }

  addAircraft(id, klass) {
    this.ownId = id;
    if (this.models.has(id)) return this.models.get(id);
    const model = new AircraftModel(klass);
    model.setShadows(this.settings.shadows);
    model.setQuality(this.settings);
    this.models.set(id, model);
    this.scene.add(model.group);
    return model;
  }

  _updateProjectiles(list) {
    const ids = new Set(list.map((p) => p.id));
    for (const [id, item] of this.projectiles) {
      if (!ids.has(id)) { this.scene.remove(item.mesh); this.projectiles.delete(id); }
    }
    for (const p of list) {
      let item = this.projectiles.get(p.id);
      if (!item) {
        const mesh = new THREE.Mesh(this.projectileGeometry, this.projectileMaterial);
        mesh.scale.set(0.65, 0.65, 4.5);
        this.scene.add(mesh);
        item = { mesh, target: new THREE.Vector3() };
        this.projectiles.set(p.id, item);
      }
      item.target.set(p.p.x, p.p.y, p.p.z);
      if (item.mesh.position.lengthSq() === 0) item.mesh.position.copy(item.target);
      item.mesh.position.lerp(item.target, 0.48);
      const v = this._projectileVelocity.set(p.v.x, p.v.y, p.v.z).normalize();
      item.mesh.quaternion.setFromUnitVectors(FORWARD, v);
    }
  }

  project(position) {
    const v = this._projectVector.set(position.x, position.y, position.z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, visible: v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
  }

  _sunScreen() {
    this.camera.updateMatrixWorld();
    const world = this.camera.position.clone().addScaledVector(this.environment.atmosphere.sunDirection, 10000);
    const projected = world.project(this.camera);
    return {
      x: projected.x * 0.5 + 0.5,
      y: projected.y * 0.5 + 0.5,
      visible: projected.z > -1 && projected.z < 1 && Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1,
    };
  }

  renderFrame({ own, input, remoteStates = [], projectiles = [], dt = 0.016, time = 0 }) {
    if (!own) return;
    this.camera.clearViewOffset();
    this._adaptRenderScale(dt);
    if (this.showcase) this.showcase.group.visible = false;
    this.menuLight.visible = false;
    this.ownId = own.id;
    this.environment.update(own.p, this.settings);
    this._syncPlayers.length = 0;
    for (const remote of remoteStates) this._syncPlayers.push(remote);
    this._syncPlayers.push(own);
    this.syncAircraft(this._syncPlayers);
    const ownModel = this.models.get(own.id);
    if (ownModel) {
      ownModel.setState(own, input, dt);
      ownModel.setCameraMode(this.cameraMode);
    }
    for (const r of remoteStates) {
      const model = this.models.get(r.id);
      if (model) {
        model.setCameraMode('chase');
        model.setState(r.state, r.state.ci || {}, dt);
      }
    }
    this._updateProjectiles(projectiles);
    this.effects.update(dt);

    const q = this._q.set(own.q.x, own.q.y, own.q.z, own.q.w);
    const f = this._f.copy(FORWARD).applyQuaternion(q).normalize();
    const u = this._u.copy(UP).applyQuaternion(q).normalize();
    const speed = Math.hypot(own.v.x, own.v.y, own.v.z);
    const position = this._position.set(own.p.x, own.p.y, own.p.z);
    const desired = this._desired;
    const lookTarget = this._lookTarget;
    if (this.cameraMode === 'chase') {
      const chaseDistance = 26 + Math.min(4, speed * 0.006);
      desired.copy(position).addScaledVector(f, -chaseDistance).addScaledVector(u, 6);
      desired.y = Math.max(desired.y, heightAt(desired.x, desired.z) + 4);
      if (!this.hasCameraTarget || this.camera.position.distanceToSquared(desired) > 10000) {
        this.camera.position.copy(desired);
        this.hasCameraTarget = true;
      } else this.camera.position.lerp(desired, 1 - Math.exp(-dt * 5.5));
      // Aim just ahead of the airframe, not far above it: the jet remains
      // readable near the center while the horizon stays visible above it.
      this.camera.lookAt(lookTarget.copy(position).addScaledVector(f, 6).addScaledVector(u, 1.2));
      this.camera.fov += ((54 + Math.min(10, speed / 70)) - this.camera.fov) * Math.min(1, dt * 3);
    } else {
      // Sit at the pilot's eye point, rather than immediately behind the
      // canopy frame. The frame is a few metres ahead of this camera so the
      // view remains open instead of filling the screen with black boxes.
      desired.copy(position).addScaledVector(f, 0.35).addScaledVector(u, 1.15);
      if (!this.hasCameraTarget) { this.camera.position.copy(desired); this.hasCameraTarget = true; }
      else this.camera.position.lerp(desired, 1 - Math.exp(-dt * 18));
      this.camera.lookAt(lookTarget.copy(position).addScaledVector(f, 140).addScaledVector(u, 1.15));
      this.camera.fov += ((70 + Math.min(10, speed / 65)) - this.camera.fov) * Math.min(1, dt * 3);
    }
    // Small, state-driven vibration communicates load and stall without
    // changing the authoritative aircraft transform.
    const shake = Math.max(0, (own.gForce || 1) - 4) * 0.012 + (own.stall || 0) * 0.035;
    if (shake > 0.001) {
      this.camera.position.x += Math.sin(time * 41) * shake;
      this.camera.position.y += Math.cos(time * 37) * shake;
    }
    this.camera.updateProjectionMatrix();

    this.sun.position.set(own.p.x, own.p.y, own.p.z).addScaledVector(this.environment.atmosphere.sunDirection, 5000);
    this.sun.target.position.set(own.p.x, own.p.y, own.p.z);
    this.sun.target.updateMatrixWorld();
    this.environment.updateTime(time, this.camera.position);
    if (this.postFX && this.settings.postProcessing) {
      try { this.postFX.render(dt || 0.016, time, speed, this._sunScreen()); }
      catch (error) {
        console.warn('Post-processing failed; falling back to direct rendering.', error);
        this.postFXFailed = true;
        this.postFX?.dispose();
        this.postFX = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else this.renderer.render(this.scene, this.camera);
  }

  setShowcaseAircraft(klass = 'FALCON') {
    if (this.showcase?.klass === klass) return this.showcase;
    if (this.showcase) {
      this.scene.remove(this.showcase.group);
      this.showcase.dispose();
    }
    this.showcase = new AircraftModel(klass);
    this.showcase.setShadows(this.settings.shadows);
    this.showcase.setQuality(this.settings);
    this.showcase.group.visible = true;
    this.scene.add(this.showcase.group);
    return this.showcase;
  }

  renderMenu(time) {
    this.setShowcaseAircraft(this.showcase?.klass || 'FALCON');
    this.showcase.group.visible = true;
    this.environment.update({ x: 0, y: 0, z: 0 }, this.settings);
    const showcaseState = {
      p: { x: 0, y: 280, z: 0 },
      q: { x: 0, y: 0, z: 0, w: 1 },
      v: { x: 0, y: 0, z: 170 },
      throttle: 0.85, afterburner: true, status: 'alive', mach: 0.5,
    };
    this.showcase.setState(showcaseState, { pitch: 0, roll: 0, yaw: 0 }, 0.016);
    this.showcase.setCameraMode('chase');
    const angle = time * 0.16;
    this.camera.position.set(Math.sin(angle) * 62, 286, Math.cos(angle) * 62);
    const showcaseOffset = innerWidth > 900 ? innerWidth * 0.085 : innerWidth * 0.04;
    this.camera.setViewOffset(innerWidth, innerHeight, -showcaseOffset, 0, innerWidth, innerHeight);
    this.camera.lookAt(0, 280, 0);
    this.camera.fov = 50;
    this.camera.updateProjectionMatrix();
    this.menuLight.visible = true;
    this.menuLight.position.copy(this.camera.position);
    this.menuLight.target.position.set(0, 280, 0);
    this.menuLight.target.updateMatrixWorld();
    this.sun.position.set(0, 280, 0).addScaledVector(this.environment.atmosphere.sunDirection, 5000);
    this.sun.target.position.set(0, 280, 0);
    this.sun.target.updateMatrixWorld();
    this.environment.updateTime(time, this.camera.position);
    // Keep the menu backdrop on the direct path; cinematic passes are for flight.
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    for (const model of this.models.values()) model.dispose();
    this.showcase?.dispose();
    this.postFX?.dispose();
    this.projectileGeometry.dispose();
    this.projectileMaterial.dispose();
    this.effects.dispose?.();
    this.environment.dispose?.();
    this.renderer.dispose();
  }
}
