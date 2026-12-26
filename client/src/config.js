// Local development uses the same-origin WebSocket fallback in NetChannel.
// The Vercel build replaces this module with SKYFRONT_WS_URL from the build env.
export const SKYFRONT_WS_URL = globalThis.SKYFRONT_WS_URL || '';
