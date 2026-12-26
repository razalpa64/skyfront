// Render-only quality presets. These never affect authoritative simulation.
export const GRAPHICS_PRESETS = {
  low: {
    label: 'LOW', pixelRatio: 0.75, shadows: false, shadowMapSize: 512,
    terrainRadius: 1, terrainSegments: 8, cloudCount: 6, waterSegments: 12,
    particleScale: 0.35, postProcessing: false, bloom: false, motionBlur: false,
    fogDensity: 0.00016,
  },
  medium: {
    label: 'MEDIUM', pixelRatio: 1, shadows: false, shadowMapSize: 512,
    terrainRadius: 2, terrainSegments: 12, cloudCount: 16, waterSegments: 20,
    particleScale: 0.65, postProcessing: false, bloom: false, motionBlur: false,
    fogDensity: 0.00012,
  },
  high: {
    label: 'HIGH', pixelRatio: 1.25, shadows: true, shadowMapSize: 1024,
    terrainRadius: 2, terrainSegments: 16, cloudCount: 32, waterSegments: 32,
    particleScale: 1, postProcessing: true, bloom: false, motionBlur: false,
    fogDensity: 0.0001,
  },
  ultra: {
    label: 'ULTRA', pixelRatio: 1.5, shadows: true, shadowMapSize: 2048,
    terrainRadius: 3, terrainSegments: 22, cloudCount: 52, waterSegments: 48,
    particleScale: 1.35, postProcessing: true, bloom: true, motionBlur: true,
    fogDensity: 0.000085,
  },
};

export const DEFAULT_CUSTOM = { ...GRAPHICS_PRESETS.high, label: 'CUSTOM', preset: 'custom' };

export const CUSTOM_DEFAULTS = {
  pixelRatio: 1.25,
  shadows: true,
  shadowMapSize: 1024,
  terrainRadius: 2,
  terrainSegments: 16,
  cloudCount: 32,
  waterSegments: 32,
  particleScale: 1,
  postProcessing: true,
  bloom: false,
  motionBlur: false,
  fogDensity: 0.0001,
};

function numberIn(value, fallback, min, max) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}
function bool(value, fallback) { return typeof value === 'boolean' ? value : fallback; }

export function normalizeCustom(input = {}) {
  const shadowSizes = [512, 1024, 2048, 4096];
  const requestedShadow = numberIn(input.shadowMapSize, CUSTOM_DEFAULTS.shadowMapSize, 512, 4096);
  const shadowMapSize = shadowSizes.reduce((best, size) => Math.abs(size - requestedShadow) < Math.abs(best - requestedShadow) ? size : best, 512);
  return {
    pixelRatio: numberIn(input.pixelRatio, CUSTOM_DEFAULTS.pixelRatio, 0.5, 2),
    shadows: bool(input.shadows, CUSTOM_DEFAULTS.shadows),
    shadowMapSize,
    terrainRadius: Math.round(numberIn(input.terrainRadius, CUSTOM_DEFAULTS.terrainRadius, 0, 4)),
    terrainSegments: Math.round(numberIn(input.terrainSegments, CUSTOM_DEFAULTS.terrainSegments, 6, 28)),
    cloudCount: Math.round(numberIn(input.cloudCount, CUSTOM_DEFAULTS.cloudCount, 0, 64)),
    waterSegments: Math.round(numberIn(input.waterSegments, CUSTOM_DEFAULTS.waterSegments, 4, 64)),
    particleScale: numberIn(input.particleScale, CUSTOM_DEFAULTS.particleScale, 0.1, 2),
    postProcessing: bool(input.postProcessing, CUSTOM_DEFAULTS.postProcessing),
    bloom: bool(input.bloom, CUSTOM_DEFAULTS.bloom),
    motionBlur: bool(input.motionBlur, CUSTOM_DEFAULTS.motionBlur),
    fogDensity: numberIn(input.fogDensity, CUSTOM_DEFAULTS.fogDensity, 0.00004, 0.0003),
  };
}

export function getGraphicsSettings(preset = 'high', custom = {}) {
  if (preset === 'custom') {
    return { ...normalizeCustom(custom), label: 'CUSTOM', preset: 'custom' };
  }
  const selected = GRAPHICS_PRESETS[preset] || GRAPHICS_PRESETS.high;
  return { ...selected, preset: GRAPHICS_PRESETS[preset] ? preset : 'high' };
}

export function loadGraphicsPreference(storage) {
  try {
    const raw = storage?.getItem('skyfront.graphics');
    if (!raw) return { preset: 'high', custom: { ...CUSTOM_DEFAULTS } };
    const parsed = JSON.parse(raw);
    return {
      preset: ['low', 'medium', 'high', 'ultra', 'custom'].includes(parsed.preset) ? parsed.preset : 'high',
      custom: normalizeCustom({ ...CUSTOM_DEFAULTS, ...(parsed.custom || {}) }),
    };
  } catch {
    return { preset: 'high', custom: { ...CUSTOM_DEFAULTS } };
  }
}

export function saveGraphicsPreference(storage, preset, custom) {
  try { storage?.setItem('skyfront.graphics', JSON.stringify({ preset, custom: normalizeCustom(custom) })); } catch { /* storage is optional */ }
}
