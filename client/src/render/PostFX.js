import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const CinematicShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uMotionBlur: { value: 0 },
    uGodRays: { value: 0 },
    uSunScreen: { value: new THREE.Vector2(0.5, 0.5) },
    uVignette: { value: 0.32 },
    uGrain: { value: 0.012 },
    uResolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpeed;
    uniform float uMotionBlur;
    uniform float uGodRays;
    uniform vec2 uSunScreen;
    uniform float uVignette;
    uniform float uGrain;
    uniform vec2 uResolution;
    varying vec2 vUv;

    vec3 sampleColor(vec2 uv) { return texture2D(tDiffuse, uv).rgb; }

    void main() {
      vec2 uv = vUv;
      vec3 color = sampleColor(uv);
      if (uMotionBlur > 0.001) {
        vec2 radial = uv - 0.5;
        vec3 blurred = color;
        float weightSum = 1.0;
        for (int i = 1; i <= 4; i++) {
          float t = float(i) / 4.0;
          float weight = 1.0 - t * 0.55;
          blurred += sampleColor(uv - radial * t * 0.018 * uMotionBlur) * weight;
          weightSum += weight;
        }
        color = blurred / weightSum;
      }
      if (uGodRays > 0.001) {
        vec2 sunDelta = (uSunScreen - uv) / 10.0;
        vec2 rayUv = uv;
        float rays = 0.0;
        for (int i = 0; i < 10; i++) {
          rayUv += sunDelta;
          vec3 rayColor = sampleColor(clamp(rayUv, vec2(0.001), vec2(0.999)));
          float brightness = max(dot(rayColor, vec3(0.2126, 0.7152, 0.0722)) - 1.8, 0.0);
          rays += min(brightness, 2.0) * (1.0 - float(i) / 14.0);
        }
        color += vec3(1.0, 0.62, 0.28) * rays * uGodRays * 0.012;
      }
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, 1.12);
      color *= vec3(0.97, 1.015, 1.055);
      float speed = clamp(uSpeed / 650.0, 0.0, 1.0);
      color *= mix(vec3(1.0), vec3(0.94, 0.99, 1.06), speed * 0.22);
      float vignette = 1.0 - smoothstep(0.25, 0.82, length((uv - 0.5) * vec2(1.0, 0.86)));
      color *= mix(1.0, vignette, uVignette);
      float grain = fract(sin(dot(uv * uResolution + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      color += (grain - 0.5) * uGrain;
      gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
    }
  `,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = false;
    this.motionBlurEnabled = false;
    this.godRaysEnabled = false;
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.55, 0.82);
    this.bloomPass.enabled = false;
    this.gradePass = new ShaderPass(CinematicShader);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);
  }

  setSize(width, height) {
    this.composer.setSize(width, height);
    this.gradePass.uniforms.uResolution.value.set(width, height);
  }

  setPixelRatio(ratio) { this.composer.setPixelRatio(ratio); }

  setEnabled(enabled, bloom = false, motionBlur = false, godRays = false) {
    this.enabled = enabled;
    this.motionBlurEnabled = motionBlur;
    this.godRaysEnabled = godRays;
    this.bloomPass.enabled = enabled && bloom;
    this.gradePass.uniforms.uMotionBlur.value = 0;
    this.gradePass.uniforms.uGodRays.value = 0;
  }

  render(dt, time, speed, sunScreen = null) {
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.gradePass.uniforms.uTime.value = time;
    this.gradePass.uniforms.uSpeed.value = speed;
    this.gradePass.uniforms.uMotionBlur.value = this.motionBlurEnabled
      ? Math.max(0, Math.min(0.8, (speed - 180) / 650))
      : 0;
    this.gradePass.uniforms.uGodRays.value = this.godRaysEnabled && sunScreen?.visible ? 1 : 0;
    if (sunScreen) this.gradePass.uniforms.uSunScreen.value.set(sunScreen.x, sunScreen.y);
    this.composer.render(dt);
  }

  dispose() {
    for (const pass of [this.renderPass, this.bloomPass, this.gradePass, this.outputPass]) pass.dispose?.();
    this.composer.dispose();
  }
}
