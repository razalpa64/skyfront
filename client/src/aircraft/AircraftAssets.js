import * as THREE from 'three';

// The GLB files carry their original author, source and CC BY 4.0 metadata.
// See client/assets/aircraft/CREDITS.md for the human-readable attribution.
export const AIRCRAFT_ASSETS = {
  FALCON: {
    file: 'f16.glb', rotationY: -Math.PI / 2, length: 17,
    // The CC BY F-16D has its deployed gear fused into the airframe. These
    // are the same narrow boxes used by the upstream asset cleanup: only
    // triangles below y=.66 inside these x/|z| regions are removed.
    gearCut: { y: 0.66, boxes: [[-2.1, -0.45, 0.5, 1.65], [2.2, 3.45, 0, 0.5]] },
  },
  PHANTOM: { file: 'fa18.glb', rotationY: -Math.PI / 2, length: 18 },
  WRAITH: { file: 'f22.glb', rotationY: -Math.PI / 2, length: 17 },
};

const cache = new Map();
let loaderPromise = null;

async function getLoader() {
  if (!loaderPromise) {
    loaderPromise = Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/libs/meshopt_decoder.module.js'),
    ]).then(([{ GLTFLoader }, { MeshoptDecoder }]) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      return loader;
    });
  }
  return loaderPromise;
}

export function loadAircraftAsset(klass) {
  const config = AIRCRAFT_ASSETS[klass];
  if (!config || typeof document === 'undefined') return Promise.resolve(null);
  if (!cache.has(klass)) {
    const request = getLoader()
      .then((loader) => loader.loadAsync(`/client/assets/aircraft/${config.file}`))
      .then((gltf) => gltf.scene)
      .catch((error) => {
        cache.delete(klass);
        console.warn(`Aircraft asset ${config.file} unavailable; using procedural fallback.`, error);
        return null;
      });
    cache.set(klass, request);
  }
  return cache.get(klass);
}

function attributeComponent(attribute, index, component) {
  if (attribute.getComponent) return attribute.getComponent(index, component);
  if (component === 0) return attribute.getX(index);
  if (component === 1) return attribute.getY(index);
  if (component === 2) return attribute.getZ(index);
  return attribute.getW(index);
}

// Split a baked mesh into body triangles and deployed-gear triangles. The
// returned body geometry is intentionally unindexed: it is small, and this
// avoids retaining a second copy of the complete vertex buffer.
function removeGearTriangles(geometry, cut) {
  const index = geometry.index;
  const position = geometry.attributes.position;
  const triangleCount = (index ? index.count : position.count) / 3;
  const vertexIndex = (triangle, corner) => index ? index.getX(triangle * 3 + corner) : triangle * 3 + corner;
  const kept = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const ia = vertexIndex(triangle, 0), ib = vertexIndex(triangle, 1), ic = vertexIndex(triangle, 2);
    a.fromBufferAttribute(position, ia); b.fromBufferAttribute(position, ib); c.fromBufferAttribute(position, ic);
    const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3;
    const gear = y < cut.y && cut.boxes.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && Math.abs(z) >= z0 && Math.abs(z) < z1);
    if (!gear) kept.push(triangle);
  }
  if (kept.length === triangleCount) return geometry;
  const result = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const itemSize = attribute.itemSize;
    const ArrayType = attribute.normalized ? Float32Array : (attribute.array?.constructor || Float32Array);
    const values = new ArrayType(kept.length * 3 * itemSize);
    let offset = 0;
    for (const triangle of kept) {
      for (let corner = 0; corner < 3; corner++) {
        const sourceIndex = vertexIndex(triangle, corner);
        for (let component = 0; component < itemSize; component++) {
          values[offset++] = attributeComponent(attribute, sourceIndex, component);
        }
      }
    }
    result.setAttribute(name, new THREE.BufferAttribute(values, itemSize, attribute.normalized));
  }
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

function cloneGeometryForBake(geometry) {
  // GLTFLoader may store position and normal in one interleaved buffer.
  // BufferGeometry.clone() can preserve that sharing while applyMatrix4()
  // transforms each attribute, so make independent, de-interleaved arrays.
  const result = new THREE.BufferGeometry();
  if (geometry.index) result.setIndex(geometry.index.clone());
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const ArrayType = attribute.normalized ? Float32Array : (attribute.array?.constructor || Float32Array);
    const values = new ArrayType(attribute.count * attribute.itemSize);
    let offset = 0;
    for (let index = 0; index < attribute.count; index++) {
      for (let component = 0; component < attribute.itemSize; component++) {
        values[offset++] = attributeComponent(attribute, index, component);
      }
    }
    result.setAttribute(name, new THREE.BufferAttribute(values, attribute.itemSize, false));
  }
  result.groups = geometry.groups.map((group) => ({ ...group }));
  result.drawRange = { ...geometry.drawRange };
  return result;
}

function bakeAndRemoveGear(root, cut) {
  root.updateMatrixWorld(true);
  const inverseRoot = root.matrixWorld.clone().invert();
  const output = new THREE.Group();
  root.traverse((object) => {
    if (!object.isMesh || Array.isArray(object.material)) return;
    const geometry = cloneGeometryForBake(object.geometry);
    geometry.applyMatrix4(inverseRoot.clone().multiply(object.matrixWorld));
    const body = removeGearTriangles(geometry, cut);
    const mesh = new THREE.Mesh(body, object.material);
    mesh.name = object.name;
    mesh.userData.assetMaterial = true;
    mesh.userData.assetGeometryShared = body === geometry ? true : false;
    // A cloned geometry is unique even when no triangles were removed.
    if (body === geometry) mesh.userData.assetGeometryShared = false;
    output.add(mesh);
    if (body !== geometry) geometry.dispose();
  });
  return output;
}

export function prepareAircraftAsset(source, klass) {
  const config = AIRCRAFT_ASSETS[klass];
  if (!config || !source) return null;
  let model = source.clone(true);
  if (config.gearCut) model = bakeAndRemoveGear(model, config.gearCut);
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.userData.assetMaterial = true;
    if (object.userData.assetGeometryShared == null) object.userData.assetGeometryShared = true;
  });

  const wrapper = new THREE.Group();
  wrapper.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const longestSide = Math.max(size.x, size.y, size.z) || 1;
  model.scale.multiplyScalar(config.length / longestSide);
  model.updateMatrixWorld(true);
  box.setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.sub(center);
  wrapper.rotation.y = config.rotationY;
  return wrapper;
}
