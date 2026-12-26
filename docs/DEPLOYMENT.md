# Deployment — SKYFRONT

## Local / full-stack Node deployment

`npm start` serves the client, shared modules, Three.js vendor files, and the authoritative WebSocket server from one Node process on `0.0.0.0:8080`. This remains the complete local prototype deployment.

## Vercel static frontend

Vercel can serve the browser client as a static site, but it cannot provide the persistent Node/WebSocket process required by the authoritative dogfight server.

The repository includes `vercel.json` with:

- Install command: `npm ci`
- Build command: `npm run build`
- Output directory: `dist`

Run the same build locally:

```bash
npm ci
npm run build
```

The build creates `dist/index.html`, the client and shared modules, and the required Three.js vendor modules. The root HTML is generated from the game shell, so opening the Vercel root URL does not depend on a dashboard-only rewrite. `dist/` is ignored by Git and is regenerated during deployment.

### Authoritative backend

Deploy `server/index.js` to a Node hosting provider that supports persistent WebSocket connections, then set the Vercel **build environment variable**:

```text
SKYFRONT_WS_URL=wss://your-websocket-backend.example.com
```

Rebuild/redeploy the Vercel frontend after setting it. The generated client configuration uses that URL instead of `location.host`. Without it, the client retains the same-origin fallback, which only works when the Node server is hosted on that same origin; a static Vercel deployment alone will not provide multiplayer.

Do not point `SKYFRONT_WS_URL` at a Vercel static URL and expect WebSocket authority to work. Use a WebSocket-capable backend and verify its TLS certificate and CORS/origin requirements during deployment QA.

## Project/domain checks

- Confirm the Vercel project is connected to `razalpa64/skyfront` and that the intended production domain belongs to that project. A Vercel 404 can also mean the URL belongs to a different or empty project.
- Check the Vercel build log for `npm run build` and the `dist/` output directory.
- After deployment, test the root page, a second browser client, flight input, and authoritative snapshots. A successful static build alone does not validate multiplayer.

## Verification

```bash
npm run test:vercel
npm test
```

The Vercel regression test checks the generated root entrypoint, required vendor modules, and backend URL injection. Rendered browser and two-client QA remain separate manual checks.
