const SHADER_REVISION = 'nd-g07-fresnel-v1';

function finiteNonNegative(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function finiteRange(value, fallback, min, max) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function replaceChunk(source, marker, replacement, stage) {
  if (typeof source !== 'string' || !source.includes(marker)) {
    throw new Error(`ND-G07 could not find the ${stage} shader insertion point: ${marker}`);
  }
  return source.replace(marker, replacement);
}

/**
 * Adds a view-dependent Fresnel rim to an existing MeshStandardMaterial.
 * The calculation uses the post-normal-map view-space normal and Three.js'
 * existing view-space direction, so it does not need another vertex varying.
 */
export function attachFresnelRimShader(material, {
  tint,
  intensity = 0.38,
  power = 2.8,
  threshold = 0.18
} = {}) {
  if (!material || typeof material !== 'object') {
    throw new TypeError('ND-G07 requires a Three.js material');
  }
  if (!tint || typeof tint !== 'object') {
    throw new TypeError('ND-G07 requires a rim tint color');
  }

  const uniforms = {
    uNdG07RimTint: { value: tint },
    uNdG07RimIntensity: { value: finiteNonNegative(intensity, 0.38) },
    uNdG07RimPower: { value: finiteRange(power, 2.8, 1, 8) },
    uNdG07RimThreshold: { value: finiteRange(threshold, 0.18, 0, 0.95) }
  };

  const previousCompile = material.onBeforeCompile;
  const previousCacheKey = material.customProgramCacheKey
    ? material.customProgramCacheKey.bind(material)
    : () => '';

  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof previousCompile === 'function') {
      previousCompile.call(this, shader, renderer);
    }

    shader.uniforms.uNdG07RimTint = uniforms.uNdG07RimTint;
    shader.uniforms.uNdG07RimIntensity = uniforms.uNdG07RimIntensity;
    shader.uniforms.uNdG07RimPower = uniforms.uNdG07RimPower;
    shader.uniforms.uNdG07RimThreshold = uniforms.uNdG07RimThreshold;

    let fragment = replaceChunk(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
uniform vec3 uNdG07RimTint;
uniform float uNdG07RimIntensity;
uniform float uNdG07RimPower;
uniform float uNdG07RimThreshold;
`,
      'Fresnel uniform declarations'
    );

    fragment = replaceChunk(
      fragment,
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
float ndG07ViewFacing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
float ndG07ViewGrazing = 1.0 - ndG07ViewFacing;
float ndG07RimProfile = pow(max(ndG07ViewGrazing, 0.0), uNdG07RimPower);
float ndG07RimGate = smoothstep(uNdG07RimThreshold, 1.0, ndG07ViewGrazing);
totalEmissiveRadiance += uNdG07RimTint * (uNdG07RimIntensity * ndG07RimProfile * ndG07RimGate);
`,
      'Fresnel rim lighting'
    );

    shader.fragmentShader = fragment;
  };

  material.customProgramCacheKey = () =>
    `${previousCacheKey()}|${SHADER_REVISION}:standard-rim`;
  material.needsUpdate = true;

  return Object.freeze({
    uniforms,
    setTint(color) {
      if (color && Number.isFinite(color.r) && Number.isFinite(color.g) && Number.isFinite(color.b)) {
        tint.copy(color);
      } else if (Number.isInteger(color)) {
        tint.setHex(color);
      }
    },
    setIntensity(value) {
      if (Number.isFinite(value)) {
        uniforms.uNdG07RimIntensity.value = Math.max(0, value);
      }
    },
    setPower(value) {
      if (Number.isFinite(value)) {
        uniforms.uNdG07RimPower.value = Math.min(8, Math.max(1, value));
      }
    },
    setThreshold(value) {
      if (Number.isFinite(value)) {
        uniforms.uNdG07RimThreshold.value = Math.min(0.95, Math.max(0, value));
      }
    }
  });
}
