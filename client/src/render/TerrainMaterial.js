import * as THREE from 'three';

// MeshStandardMaterial keeps Three.js PBR lighting and shadows. The injected
// fragment stage blends procedural grass, rock, snow, and shoreline detail in
// world space, so tiling does not stretch across the terrain chunks.
export function createTerrainMaterial() {
  const uniforms = {
    uTerrainDetail: { value: 1 },
    uTerrainSnowLine: { value: 1050 },
  };
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  material.userData.terrainUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
       varying vec3 vTerrainWorld;
       varying vec3 vTerrainNormal;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vTerrainWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vTerrainNormal = normalize(mat3(modelMatrix) * objectNormal);`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
       varying vec3 vTerrainWorld;
       varying vec3 vTerrainNormal;
       uniform float uTerrainDetail;
       uniform float uTerrainSnowLine;
       float terrainHash(vec2 p) {
         return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
       }
       float terrainNoise(vec2 p) {
         vec2 i = floor(p), f = fract(p);
         f = f * f * (3.0 - 2.0 * f);
         return mix(mix(terrainHash(i), terrainHash(i + vec2(1.0, 0.0)), f.x),
                    mix(terrainHash(i + vec2(0.0, 1.0)), terrainHash(i + vec2(1.0, 1.0)), f.x), f.y);
       }
       float terrainFbm(vec2 p) {
         float value = 0.0, amplitude = 0.5;
         for (int i = 0; i < 4; i++) {
           value += terrainNoise(p) * amplitude;
           p = p * 2.03 + vec2(17.0, 9.0);
           amplitude *= 0.5;
         }
         return value;
       }`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       if (uTerrainDetail > 0.01) {
         vec3 terrainN = normalize(vTerrainNormal);
         float terrainFine = terrainNoise(vTerrainWorld.xz * 0.11 + vTerrainWorld.y * 0.006);
         float terrainBroad = terrainFbm(vTerrainWorld.xz * 0.018);
         float terrainDistance = distance(cameraPosition, vTerrainWorld);
         float terrainFineFade = 1.0 - smoothstep(250.0, 1400.0, terrainDistance);
         terrainFine = mix(0.5, terrainFine, terrainFineFade);
         float terrainSlope = 1.0 - clamp(terrainN.y, 0.0, 1.0);
         float rockMask = smoothstep(0.16, 0.58, terrainSlope + (terrainBroad - 0.5) * 0.24);
         float snowMask = smoothstep(uTerrainSnowLine, uTerrainSnowLine + 420.0,
                                     vTerrainWorld.y + (terrainBroad - 0.5) * 300.0);
         vec3 grass = mix(vec3(0.105, 0.19, 0.075), vec3(0.28, 0.36, 0.14), terrainFine);
         vec3 rock = mix(vec3(0.17, 0.18, 0.17), vec3(0.43, 0.41, 0.36), terrainFine);
         vec3 snow = mix(vec3(0.68, 0.74, 0.78), vec3(0.94, 0.96, 0.98), terrainFine);
         vec3 sand = mix(vec3(0.30, 0.28, 0.20), vec3(0.52, 0.48, 0.34), terrainFine);
         vec3 splat = mix(grass, rock, rockMask);
         splat = mix(sand, splat, smoothstep(-45.0, 95.0, vTerrainWorld.y));
         splat = mix(splat, snow, snowMask);
         float detail = mix(0.82, 1.13, terrainFine);
         diffuseColor.rgb = mix(diffuseColor.rgb, splat * detail, 0.82 * uTerrainDetail);
       }`,
    );
  };
  material.customProgramCacheKey = () => 'skyfront-terrain-splat-v2';
  return material;
}

export function updateTerrainMaterial(material, settings) {
  const uniforms = material.userData.terrainUniforms;
  if (!uniforms) return;
  uniforms.uTerrainDetail.value = settings.preset === 'low' ? 0 : settings.preset === 'medium' ? 0.7 : 1;
  uniforms.uTerrainSnowLine.value = settings.preset === 'low' ? 1250 : 1050;
  // Keep interpolated normals across LOD changes. Flat shading on the coarse
  // low-tier chunks produces large dark triangular facets across the ground.
  material.flatShading = false;
  material.needsUpdate = true;
}
