import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

// Preetham atmospheric scattering supplies the sky and a small, cached PMREM
// environment for PBR reflections. The bake is lazy and optional on low tiers.
export class Atmosphere {
  constructor(scene, renderer, settings) {
    this.scene = scene;
    this.renderer = renderer;
    // A lower afternoon sun keeps the Rayleigh sky blue instead of clipping
    // to white, and gives the crepuscular pass a readable solar direction.
    this.sunDirection = new THREE.Vector3(-0.42, 0.22, -0.66).normalize();
    this.sky = new Sky();
    this.sky.scale.setScalar(45000);
    this.sky.frustumCulled = false;
    scene.add(this.sky);
    this.pmrem = null;
    this.environmentTarget = null;
    this.environmentKey = '';
    this.setQuality(settings);
  }

  _uniforms() {
    return this.sky.material.uniforms;
  }

  _ensureEnvironment() {
    if (this.environmentTarget || !this.renderer) return;
    try {
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      const skyScene = new THREE.Scene();
      const environmentSky = new Sky();
      environmentSky.scale.setScalar(100);
      environmentSky.material = this.sky.material;
      skyScene.add(environmentSky);
      this.environmentTarget = this.pmrem.fromScene(skyScene, 0.04, 0.1, 1000);
      environmentSky.geometry.dispose();
      // The material is shared with the visible sky and must stay alive.
    } catch (error) {
      console.warn('Sky environment bake unavailable; using analytic lights.', error);
      this.environmentTarget = null;
      this.pmrem?.dispose();
      this.pmrem = null;
    }
  }

  setQuality(settings) {
    this.settings = settings;
    const uniforms = this._uniforms();
    const tier = settings.preset;
    uniforms.turbidity.value = tier === 'low' ? 8 : tier === 'medium' ? 3.2 : tier === 'ultra' ? 2.4 : 2.8;
    uniforms.rayleigh.value = tier === 'low' ? 0.7 : tier === 'medium' ? 1.25 : tier === 'ultra' ? 2.1 : 1.5;
    uniforms.mieCoefficient.value = tier === 'low' ? 0.008 : 0.005;
    uniforms.mieDirectionalG.value = 0.82;
    uniforms.sunPosition.value.copy(this.sunDirection);
    // Metallic aircraft need image-based lighting even on Medium. Low keeps
    // the cheaper analytic-light path for constrained devices.
    const useIBL = tier !== 'low';
    const environmentKey = `${tier}:${useIBL}`;
    if (environmentKey !== this.environmentKey) {
      this.environmentTarget?.dispose();
      this.environmentTarget = null;
      this.environmentKey = environmentKey;
    }
    if (useIBL) this._ensureEnvironment();
    this.scene.environment = useIBL && this.environmentTarget ? this.environmentTarget.texture : null;
  }

  updateTime(time, cameraPosition) {
    this.sky.position.copy(cameraPosition);
  }

  dispose() {
    this.scene.remove(this.sky);
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    if (this.scene.environment === this.environmentTarget?.texture) this.scene.environment = null;
    this.environmentTarget?.dispose();
    this.pmrem?.dispose();
    this.environmentTarget = null;
  }
}
