// server/index.js
// Single process: serves the static client AND the authoritative WebSocket
// game server on ONE port. This makes the Live Preview a single URL with no
// cross-origin WebSocket issues (ws://location.host).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameNet } from './net.js';
import { Simulation } from './simulation.js';
import { NET } from '../shared/constants.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED = [
  { prefix: '/vendor/three/', dir: path.join(ROOT, 'node_modules/three') },
  { prefix: '/node_modules/', dir: path.join(ROOT, 'node_modules') },
  { prefix: '/shared/', dir: path.join(ROOT, 'shared') },
  { prefix: '/client/', dir: path.join(ROOT, 'client') },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.md': 'text/markdown; charset=utf-8',
  '.ico': 'image/x-icon',
};

function safeResolve(urlPath) {
  for (const r of ALLOWED) {
    if (urlPath.startsWith(r.prefix)) {
      let rel;
      try { rel = decodeURIComponent(urlPath.slice(r.prefix.length)); } catch { return null; }
      const full = path.normalize(path.join(r.dir, rel));
      if (full === r.dir || full.startsWith(r.dir + path.sep)) return full; // block traversal
    }
  }
  return null;
}

export function createServer(opts = {}) {
  const sim = opts.sim || new Simulation();
  const gameNet = new GameNet({
    sim,
    linkOpts: opts.linkOpts,
  });

  const server = http.createServer((req, res) => {
    let urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/') urlPath = '/client/index.html';
    const filePath = safeResolve(urlPath);
    if (!filePath) { res.writeHead(403); res.end('Forbidden'); return; }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        // SPA-style fallback only for extensionless client navigation. Asset
        // requests must return 404 rather than HTML that looks like a module.
        if (urlPath.startsWith('/client/') && !path.extname(urlPath)) {
          fs.readFile(path.join(ROOT, 'client/index.html'), (e2, d2) => {
            if (e2) { res.writeHead(404); res.end('Not found'); }
            else { res.writeHead(200, { 'Content-Type': MIME['.html'] }); res.end(d2); }
          });
          return;
        }
        res.writeHead(404); res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    });
  });

  gameNet.attach(server);
  server._gameNet = gameNet;
  server._sim = sim;
  return { server, gameNet, sim };
}

// Run directly -> listen.
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || NET.defaultPort);
  const { server } = createServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`SKYFRONT authoritative server + client on http://localhost:${port}`);
    console.log(`Latency=${NET.latencyMs}ms  Jitter=${NET.jitterMs}ms  Loss=${NET.lossPct}%`);
  });
}
