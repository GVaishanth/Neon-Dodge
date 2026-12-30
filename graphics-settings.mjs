const PROFILES = Object.freeze({
  low: Object.freeze({
    quality: 'low',
    bloomStrength: 0.3,
    bloomRadius: 0.36,
    bloomThreshold: 0.86,
    renderScale: 1,
    proceduralChannelIntensity: 0.34,
    proceduralSurfaceIntensity: 0.12,
    proceduralSpeed: 15,
    proceduralDetailLevel: 0,
    fresnelRimIntensity: 0.24,
    fresnelRimPower: 3.2,
    shadowMapSize: 512,
    shadowExtent: 8,
    shadowDistance: 28,
    shadowLift: 10,
    shadowForwardOffset: 2.5
  }),
  balanced: Object.freeze({
    quality: 'balanced',
    bloomStrength: 0.43,
    bloomRadius: 0.42,
    bloomThreshold: 0.8,
    renderScale: 1.2,
    proceduralChannelIntensity: 0.42,
    proceduralSurfaceIntensity: 0.16,
    proceduralSpeed: 18,
    proceduralDetailLevel: 1,
    fresnelRimIntensity: 0.38,
    fresnelRimPower: 2.8,
    shadowMapSize: 1024,
    shadowExtent: 8.5,
    shadowDistance: 34,
    shadowLift: 11,
    shadowForwardOffset: 3
  }),
  high: Object.freeze({
    quality: 'high',
    bloomStrength: 0.56,
    bloomRadius: 0.48,
    bloomThreshold: 0.75,
    renderScale: 1.5,
    proceduralChannelIntensity: 0.52,
    proceduralSurfaceIntensity: 0.2,
    proceduralSpeed: 20,
    proceduralDetailLevel: 2,
    fresnelRimIntensity: 0.52,
    fresnelRimPower: 2.5,
    shadowMapSize: 2048,
    shadowExtent: 9,
    shadowDistance: 38,
    shadowLift: 12,
    shadowForwardOffset: 3.5
  })
});

function positiveNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

/**
 * Selects a conservative bloom profile from browser-exposed device hints.
 * These hints are advisory; the profile never changes simulation or gameplay.
 */
export function getGraphicsProfile({
  deviceMemory,
  hardwareConcurrency,
  devicePixelRatio,
  saveData = false
} = {}) {
  const memory = positiveNumber(deviceMemory, 4);
  const cores = positiveNumber(hardwareConcurrency, 4);
  const pixelRatio = positiveNumber(devicePixelRatio, 1);

  let quality = 'balanced';
  if (saveData === true || memory <= 2 || cores <= 2 || pixelRatio >= 3.5) {
    quality = 'low';
  } else if (memory >= 8 && cores >= 8 && pixelRatio <= 2) {
    quality = 'high';
  }

  return PROFILES[quality];
}

/**
 * The bloom chain uses HalfFloatType render targets. WebGL 2 requires
 * EXT_color_buffer_float for those targets to be framebuffer-renderable.
 */
export function supportsHdrBloom(gl) {
  if (!gl || typeof gl.getExtension !== 'function') return false;
  try {
    return Boolean(gl.getExtension('EXT_color_buffer_float'));
  } catch {
    return false;
  }
}
