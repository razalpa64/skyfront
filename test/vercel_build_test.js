import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
const backend = 'wss://backend.example.test';

try {
  execFileSync(process.execPath, ['scripts/build-vercel.mjs'], {
    cwd: root,
    env: { ...process.env, SKYFRONT_WS_URL: backend },
    stdio: 'pipe',
  });
  for (const required of [
    'index.html',
    'client/index.html',
    'client/src/main.js',
    'client/src/config.js',
    'shared/constants.js',
    'vendor/three/build/three.module.js',
    'vendor/three/examples/jsm/postprocessing/EffectComposer.js',
    'vendor/three/examples/jsm/utils/BufferGeometryUtils.js',
    'client/assets/aircraft/f16.glb',
    'client/assets/aircraft/f22.glb',
    'client/assets/aircraft/fa18.glb',
    'client/assets/aircraft/CREDITS.md',
  ]) assert(existsSync(path.join(output, required)), `missing Vercel output: ${required}`);
  const html = readFileSync(path.join(output, 'index.html'), 'utf8');
  assert(html.includes('/client/src/main.js'));
  assert(html.includes('AIRCRAFT CREDITS'), 'menu must expose aircraft attribution');
  assert(readFileSync(path.join(output, 'client/src/config.js'), 'utf8').includes(backend));
  console.log('✓ Vercel static entrypoint, vendor modules, and WebSocket backend configuration');
} finally {
  rmSync(output, { recursive: true, force: true });
}
