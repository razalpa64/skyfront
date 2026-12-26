import * as THREE from 'three';

// A compact analytic daylight dome keeps the sky readable across direct and
// post-processed paths. The same dome is baked once into a PMREM environment
// for PBR aircraft reflections; there is no per-frame environment regeneration.
export class Atmosphere {
  constructor(scene, renderer, settings) {
    this.scene = scene;
    this.renderer = renderer;
    this.sunDirection = new THREE.Vector3(-0.38, 0.42, 0.55).normalize();
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uSunDirection: { value: this.sunDirection.clone() },
        uZenith: { value: new THREE.Color(0x326ea6) },
        uHorizon: { value: new THREE.Color(0xa9c8d8) },
        uHaze: { value: new THREE.Color(0x7897a3) },
        uSunColor: { value: new THREE.Color(0xffd6a0) },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorldPosition = world.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDirection;
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uHaze;
        uniform vec3 uSunColor;
        varying vec3 vWorldPosition;
        void main() {
          vec3 direction = normalize(vWorldPosition - cameraPosition);
          float height = clamp(direction.y * 1.35, 0.0, 1.0);
          float horizonMix = pow(1.0 - height, 4.0);
          vec3 color = mix(uZenith, uHorizon, horizonMix);
          float below = clamp(-direction.y * 5.0, 0.0, 1.0);
          color = mix(color, uHaze, below);
          float sunDot = max(dot(direction, normalize(uSunDirection)), 0.0);
          float disk = smoothstep(0.9995, 0.9999, sunDot);
          float glow = pow(sunDot, 18.0);
          color += uSunColor * (disk * 3.0 + glow * 0.22);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), this.skyMaterial);
    this.sky.scale.setScalar(45000);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1000;
    scene.add(this.sky);
    this.pmrem = null;
    this.environmentTarget = null;
    this.environmentKey = '';
    this.setQuality(settings);
  }

  _ensureEnvironment() {
    if (this.environmentTarget || !this.renderer) return;
    try {
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      const skyScene = new THREE.Scene();
      // Share the dome material and geometry with the visible sky. Do not
      // dispose either while the environment bake is using them.
      const environmentSky = new THREE.Mesh(this.sky.geometry, this.skyMaterial);
      environmentSky.scale.setScalar(100);
      skyScene.add(environmentSky);
      this.environmentTarget = this.pmrem.fromScene(skyScene, 0.04, 0.1, 1000);
      skyScene.remove(environmentSky);
    } catch (error) {
      console.warn('Sky environment bake unavailable; using analytic lights.', error);
      this.environmentTarget = null;
      this.pmrem?.dispose();
      this.pmrem = null;
    }
  }

  setQuality(settings) {
    this.settings = settings;
    const tier = settings.preset;
    const uniforms = this.skyMaterial.uniforms;
    uniforms.uSunDirection.value.copy(this.sunDirection);
    // Slightly clearer high tiers; low keeps the same readable palette with a
    // cheaper lighting path rather than a different, blown-out sky.
    uniforms.uZenith.value.set(tier === 'low' ? 0x4b82ae : tier === 'medium' ? 0x3979b0 : 0x326ea6);
    uniforms.uHorizon.value.set(tier === 'low' ? 0xb4cbd3 : 0xa9c8d8);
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
    this.skyMaterial.dispose();
    if (this.scene.environment === this.environmentTarget?.texture) this.scene.environment = null;
    this.environmentTarget?.dispose();
    this.pmrem?.dispose();
    this.environmentTarget = null;
  }
}
