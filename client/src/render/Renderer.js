import * as THREE from 'three';
import { Environment } from './Environment.js';
import { Effects } from './Effects.js';
import { AircraftModel } from '../aircraft/AircraftModel.js';
import { heightAt } from '../../../shared/terrain.js';

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const RIGHT = new THREE.Vector3(1, 0, 0);

export class Renderer {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x9bb6c1, 0.000105);
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.5, 60000);
    this.camera.position.set(0, 1800, 2500);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xc4e8ff, 0x34443a, 1.25));
    const sun = new THREE.DirectionalLight(0xffe0b0, 2.1);
    sun.position.set(-3000, 5000, -4000); this.scene.add(sun);
    this.environment = new Environment(this.scene);
    this.effects = new Effects(this.scene);
    this.models = new Map();
    this.projectiles = new Map();
    this.projectileGeometry = new THREE.SphereGeometry(0.42, 6, 4);
    this.projectileMaterial = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    this.cameraMode = 'chase';
    this.quality = 'high';
    this.hasCameraTarget = false;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
  }

  setQuality(quality) {
    this.quality = quality;
    this.renderer.setPixelRatio(quality === 'low' ? 1 : Math.min(2, devicePixelRatio || 1));
    this.environment.setQuality(quality);
    this.environment.clouds.visible = quality === 'high';
    this.resize();
  }

  toggleCamera() {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    this.hasCameraTarget = false;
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
        this.models.set(p.id, model); this.scene.add(model.group);
      }
    }
  }

  addAircraft(id, klass) {
    if (this.models.has(id)) return this.models.get(id);
    const model = new AircraftModel(klass);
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
        mesh.scale.set(0.65, 0.65, 4.5); this.scene.add(mesh);
        item = { mesh, target: new THREE.Vector3() }; this.projectiles.set(p.id, item);
      }
      item.target.set(p.p.x, p.p.y, p.p.z);
      if (item.mesh.position.lengthSq() === 0) item.mesh.position.copy(item.target);
      item.mesh.position.lerp(item.target, 0.48);
      const v = new THREE.Vector3(p.v.x, p.v.y, p.v.z).normalize();
      item.mesh.quaternion.setFromUnitVectors(FORWARD, v);
    }
  }

  project(position) {
    const v = new THREE.Vector3(position.x, position.y, position.z).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, visible: v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
  }

  renderFrame({ own, input, remoteStates = [], projectiles = [], dt = 0.016, time = 0 }) {
    if (!own) return;
    this.environment.update(own.p, this.quality);
    this.syncAircraft([...remoteStates.map((r) => ({ id: r.id, klass: r.klass })), { id: own.id, klass: own.klass }]);
    const ownModel = this.models.get(own.id);
    if (ownModel) {
      ownModel.setState(own, input, dt);
      ownModel.canopy.visible = this.cameraMode !== 'cockpit';
    }
    for (const r of remoteStates) {
      const model = this.models.get(r.id);
      if (model) model.setState(r.state, r.state.ci || {}, dt);
    }
    this._updateProjectiles(projectiles);
    this.effects.update(dt);

    const q = new THREE.Quaternion(own.q.x, own.q.y, own.q.z, own.q.w);
    const f = FORWARD.clone().applyQuaternion(q).normalize();
    const u = UP.clone().applyQuaternion(q).normalize();
    const r = RIGHT.clone().applyQuaternion(q).normalize();
    const speed = Math.hypot(own.v.x, own.v.y, own.v.z);
    if (this.cameraMode === 'chase') {
      const desired = new THREE.Vector3(own.p.x, own.p.y, own.p.z).addScaledVector(f, -31).addScaledVector(u, 8).addScaledVector(r, 2);
      desired.y = Math.max(desired.y, heightAt(desired.x, desired.z) + 4);
      if (!this.hasCameraTarget) { this.camera.position.copy(desired); this.hasCameraTarget = true; }
      else this.camera.position.lerp(desired, 1 - Math.exp(-dt * 5.5));
      this.camera.lookAt(new THREE.Vector3(own.p.x, own.p.y, own.p.z).addScaledVector(f, 32).addScaledVector(u, 2));
      this.camera.fov += ((58 + Math.min(14, speed / 45)) - this.camera.fov) * Math.min(1, dt * 3);
    } else {
      const desired = new THREE.Vector3(own.p.x, own.p.y, own.p.z).addScaledVector(f, 3.8).addScaledVector(u, 2.5);
      if (!this.hasCameraTarget) { this.camera.position.copy(desired); this.hasCameraTarget = true; }
      else this.camera.position.lerp(desired, 1 - Math.exp(-dt * 18));
      this.camera.lookAt(new THREE.Vector3(own.p.x, own.p.y, own.p.z).addScaledVector(f, 120).addScaledVector(u, 2.5));
      this.camera.fov += ((68 + Math.min(10, speed / 65)) - this.camera.fov) * Math.min(1, dt * 3);
    }
    this.camera.updateProjectionMatrix();
    this.environment.updateTime(time, this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    for (const model of this.models.values()) model.dispose();
    this.renderer.dispose();
  }
}
