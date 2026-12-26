// Local development uses the same-origin WebSocket fallback in NetChannel.
// The Vercel build replaces this module with the build-time backend settings.
export const SKYFRONT_WS_URL = globalThis.SKYFRONT_WS_URL || '';
export const SKYFRONT_STATIC_HOSTING = globalThis.SKYFRONT_STATIC_HOSTING || false;
