const SHADER_REVISION = 'nd-g03-procedural-v1';

function detailLevel(value) {
  return Number.isInteger(value) && value >= 0 && value <= 2 ? value : 1;
}

function finitePositive(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function replaceChunk(source, marker, replacement, stage) {
  if (typeof source !== 'string' || !source.includes(marker)) {
    throw new Error(`ND-G03 could not find the ${stage} shader insertion point: ${marker}`);
  }
  return source.replace(marker, replacement);
}

function createEffect(material, {
  name,
  detail,
  intensity,
  speed,
  tint = null,
  vertexAttribute = null,
  vertexValue,
  fragmentDeclaration,
  fragmentInsertionMarker,
  fragmentCode
}) {
  if (!material || typeof material !== 'object') {
    throw new TypeError('ND-G03 requires a Three.js material');
  }

  const level = detailLevel(detail);
  const uniforms = {
    uNdG03Time: { value: 0 },
    uNdG03Intensity: { value: finitePositive(intensity, 0.4) },
    uNdG03Speed: { value: finitePositive(speed, 18) }
  };
  if (tint) uniforms.uNdG03Tint = { value: tint };

  const previousCompile = material.onBeforeCompile;
  const previousCacheKey = material.customProgramCacheKey
    ? material.customProgramCacheKey.bind(material)
    : () => '';

  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof previousCompile === 'function') previousCompile.call(this, shader, renderer);

    shader.uniforms.uNdG03Time = uniforms.uNdG03Time;
    shader.uniforms.uNdG03Intensity = uniforms.uNdG03Intensity;
    shader.uniforms.uNdG03Speed = uniforms.uNdG03Speed;
    if (tint) shader.uniforms.uNdG03Tint = uniforms.uNdG03Tint;

    let vertex = replaceChunk(
      shader.vertexShader,
      '#include <common>',
      `#include <common>
varying ${vertexAttribute === 'ndG03Uv' ? 'vec2 vNdG03Uv;' : 'vec3 vNdG03WorldPosition;'}
`,
      `${name} vertex declarations`
    );

    if (vertexAttribute === 'ndG03Uv') {
      vertex = replaceChunk(
        vertex,
        '#include <common>\nvarying vec2 vNdG03Uv;\n',
        `#include <common>
attribute vec2 ndG03Uv;
varying vec2 vNdG03Uv;
`,
        `${name} custom UV attribute`
      );
      vertex = replaceChunk(
        vertex,
        '#include <begin_vertex>',
        `#include <begin_vertex>
vNdG03Uv = ndG03Uv;
`,
        `${name} vertex UV assignment`
      );
    } else {
      vertex = replaceChunk(
        vertex,
        '#include <begin_vertex>',
        `#include <begin_vertex>
vNdG03WorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
`,
        `${name} world-position assignment`
      );
    }

    let fragment = replaceChunk(
      shader.fragmentShader,
      '#include <common>',
      `#include <common>
uniform float uNdG03Time;
uniform float uNdG03Intensity;
uniform float uNdG03Speed;
${tint ? 'uniform vec3 uNdG03Tint;' : ''}
${vertexAttribute === 'ndG03Uv' ? 'varying vec2 vNdG03Uv;' : 'varying vec3 vNdG03WorldPosition;'}
#define ND_G03_DETAIL_LEVEL ${level}
`,
      `${name} fragment declarations`
    );

    fragment = replaceChunk(
      fragment,
      fragmentInsertionMarker,
      `${fragmentInsertionMarker}
${fragmentCode}
`,
      `${name} fragment effect`
    );

    shader.vertexShader = vertex;
    shader.fragmentShader = fragment;
  };

  material.customProgramCacheKey = () =>
    `${previousCacheKey()}|${SHADER_REVISION}:${name}:detail-${level}`;
  material.needsUpdate = true;

  return Object.freeze({
    uniforms,
    setTime(seconds) {
      if (Number.isFinite(seconds)) uniforms.uNdG03Time.value = seconds;
    },
    setIntensity(value) {
      if (Number.isFinite(value)) uniforms.uNdG03Intensity.value = Math.max(0, value);
    },
    setTint(color) {
      if (tint && color && Number.isFinite(color.r) && Number.isFinite(color.g) && Number.isFinite(color.b)) {
        tint.copy(color);
      } else if (tint && color && Number.isInteger(color)) {
        tint.setHex(color);
      }
    }
  });
}

/**
 * Adds a travelling energy pulse to an existing MeshBasicMaterial signal channel.
 * The effect samples world-space route position, so it works with both baked
 * tunnel geometry and locally transformed signal fixtures.
 */
export function attachSignalChannelShader(material, {
  detail = 1,
  intensity = 0.42,
  speed = 18
} = {}) {
  return createEffect(material, {
    name: 'signal-channel',
    detail,
    intensity,
    speed,
    vertexValue: 'world-position',
    fragmentInsertionMarker: '#include <color_fragment>',
    fragmentCode: `
float ndG03RouteDistance = max(0.0, -vNdG03WorldPosition.z);
float ndG03PulsePhase = mod(ndG03RouteDistance - uNdG03Time * uNdG03Speed, 42.0);
float ndG03Pulse = exp(-pow((ndG03PulsePhase - 8.0) / 1.7, 2.0));
float ndG03PulseTail = exp(-pow((ndG03PulsePhase - 12.0) / 3.6, 2.0));
diffuseColor.rgb += diffuseColor.rgb * uNdG03Intensity * (ndG03Pulse * 0.95 + ndG03PulseTail * 0.18);
#if ND_G03_DETAIL_LEVEL >= 1
float ndG03SignalFleck = 1.0 - smoothstep(0.0, 0.12, abs(fract(ndG03RouteDistance * 0.19 - uNdG03Time * 0.11) - 0.5));
diffuseColor.rgb += diffuseColor.rgb * uNdG03Intensity * ndG03SignalFleck * 0.045;
#endif
#if ND_G03_DETAIL_LEVEL >= 2
float ndG03SecondaryPulsePhase = mod(ndG03RouteDistance + uNdG03Time * (uNdG03Speed * 0.32), 67.0);
float ndG03SecondaryPulse = exp(-pow((ndG03SecondaryPulsePhase - 28.0) / 2.6, 2.0));
diffuseColor.rgb += diffuseColor.rgb * uNdG03Intensity * ndG03SecondaryPulse * 0.2;
#endif
`
  });
}

/**
 * Adds travelling data patterns and restrained animated emissive variation to
 * the existing tunnel-cladding MeshStandardMaterial. UV.x is route distance
 * in metres and UV.y is the normalized panel position around the tunnel.
 */
export function attachTunnelPanelShader(material, {
  detail = 1,
  intensity = 0.16,
  speed = 18,
  tint
} = {}) {
  if (!tint) throw new TypeError('ND-G03 tunnel-panel shader requires a sector tint color');

  return createEffect(material, {
    name: 'tunnel-panels',
    detail,
    intensity,
    speed,
    tint,
    vertexAttribute: 'ndG03Uv',
    fragmentInsertionMarker: '#include <emissivemap_fragment>',
    fragmentCode: `
float ndG03RouteDistance = vNdG03Uv.x;
float ndG03PanelAround = vNdG03Uv.y;
float ndG03PanelPhase = mod(ndG03RouteDistance - uNdG03Time * uNdG03Speed + ndG03PanelAround * 9.0, 72.0);
float ndG03PanelPulse = exp(-pow((ndG03PanelPhase - 14.0) / 2.8, 2.0));
float ndG03PanelWave = 0.5 + 0.5 * sin(ndG03RouteDistance * 0.42 - uNdG03Time * 3.2 + ndG03PanelAround * 18.0);
totalEmissiveRadiance += uNdG03Tint * uNdG03Intensity * (ndG03PanelPulse * 0.72 + ndG03PanelWave * 0.025);
#if ND_G03_DETAIL_LEVEL >= 1
float ndG03DataGridPhase = abs(fract(ndG03RouteDistance * 0.11 + ndG03PanelAround * 8.0) - 0.5);
float ndG03DataGrid = 1.0 - smoothstep(0.43, 0.49, ndG03DataGridPhase);
totalEmissiveRadiance += uNdG03Tint * uNdG03Intensity * ndG03DataGrid * 0.018;
#endif
#if ND_G03_DETAIL_LEVEL >= 2
float ndG03SecondaryBandPhase = mod(ndG03RouteDistance + uNdG03Time * (uNdG03Speed * 0.28) + ndG03PanelAround * 17.0, 116.0);
float ndG03SecondaryBand = exp(-pow((ndG03SecondaryBandPhase - 38.0) / 4.0, 2.0));
totalEmissiveRadiance += uNdG03Tint * uNdG03Intensity * ndG03SecondaryBand * 0.16;
#endif
`
  });
}
