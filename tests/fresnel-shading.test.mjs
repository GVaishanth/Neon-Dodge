import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attachFresnelRimShader } from '../fresnel-shading.mjs';
import { attachTunnelPanelShader } from '../procedural-shaders.mjs';

function tintStub() {
  return {
    r: 0,
    g: 0,
    b: 0,
    copy(color) {
      this.r = color.r;
      this.g = color.g;
      this.b = color.b;
      return this;
    },
    setHex(hex) {
      this.r = ((hex >> 16) & 255) / 255;
      this.g = ((hex >> 8) & 255) / 255;
      this.b = (hex & 255) / 255;
      return this;
    }
  };
}

function materialStub() {
  return {
    needsUpdate: false,
    onBeforeCompile: null,
    customProgramCacheKey: () => 'base-material-key'
  };
}

function shaderStub() {
  return {
    uniforms: {},
    vertexShader: `
#include <common>
void main() {
  #include <begin_vertex>
  gl_Position = vec4(position, 1.0);
}
`,
    fragmentShader: `
#include <common>
void main() {
  vec4 diffuseColor = vec4(1.0);
  vec3 totalEmissiveRadiance = vec3(0.0);
  vec3 normal = vec3(0.0, 0.0, 1.0);
  vec3 vViewPosition = vec3(0.0, 0.0, 1.0);
  #include <color_fragment>
  #include <normal_fragment_maps>
  #include <emissivemap_fragment>
  gl_FragColor = diffuseColor + vec4(totalEmissiveRadiance, 0.0);
}
`
  };
}

test('Fresnel rim shader uses the post-normal-map view-space normal and a distinct cache key', () => {
  const material = materialStub();
  const tint = tintStub();
  const effect = attachFresnelRimShader(material, {
    tint,
    intensity: 0.42,
    power: 2.6,
    threshold: 0.2
  });
  const shader = shaderStub();

  material.onBeforeCompile(shader);

  assert.equal(material.needsUpdate, true);
  assert.match(shader.fragmentShader, /uniform vec3 uNdG07RimTint/);
  assert.match(shader.fragmentShader, /dot\(normalize\(normal\), normalize\(vViewPosition\)\)/);
  assert.match(shader.fragmentShader, /ndG07RimProfile/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \+= uNdG07RimTint/);
  assert.equal(shader.uniforms.uNdG07RimIntensity.value, 0.42);
  assert.equal(shader.uniforms.uNdG07RimPower.value, 2.6);
  assert.equal(shader.uniforms.uNdG07RimThreshold.value, 0.2);
  assert.match(material.customProgramCacheKey(), /nd-g07-fresnel-v1:standard-rim/);

  effect.setTint({ r: 0.2, g: 0.4, b: 0.8 });
  effect.setIntensity(0.55);
  effect.setPower(3.1);
  effect.setThreshold(0.3);
  assert.deepEqual([tint.r, tint.g, tint.b], [0.2, 0.4, 0.8]);
  assert.equal(shader.uniforms.uNdG07RimIntensity.value, 0.55);
  assert.equal(shader.uniforms.uNdG07RimPower.value, 3.1);
  assert.equal(shader.uniforms.uNdG07RimThreshold.value, 0.3);

  effect.setTint(0xff8000);
  assert.deepEqual([tint.r, tint.g, tint.b], [1, 128 / 255, 0]);
});

test('Fresnel rim shader chains after the ND-G03 tunnel panel shader without replacing its effect', () => {
  const material = materialStub();
  const tint = tintStub();
  const panelEffect = attachTunnelPanelShader(material, {
    detail: 1,
    intensity: 0.16,
    speed: 18,
    tint: tintStub()
  });
  const rimEffect = attachFresnelRimShader(material, {
    tint,
    intensity: 0.3,
    power: 2.8
  });
  const shader = shaderStub();

  material.onBeforeCompile(shader);

  assert.match(shader.vertexShader, /attribute vec2 ndG03Uv/);
  assert.match(shader.vertexShader, /vNdG03Uv = ndG03Uv/);
  assert.match(shader.fragmentShader, /ndG03PanelPulse/);
  assert.match(shader.fragmentShader, /ndG07RimProfile/);
  assert.ok(shader.fragmentShader.indexOf('ndG07RimProfile') < shader.fragmentShader.indexOf('#include <emissivemap_fragment>'));
  assert.equal(shader.uniforms.uNdG07RimTint.value, tint);
  assert.equal(typeof panelEffect.setTime, 'function');
  assert.equal(typeof rimEffect.setTint, 'function');
  assert.match(material.customProgramCacheKey(), /nd-g03-procedural-v1:tunnel-panels:detail-1/);
  assert.match(material.customProgramCacheKey(), /nd-g07-fresnel-v1:standard-rim/);
});

test('Fresnel rim shader reports incompatible Three.js shader layouts clearly', () => {
  const material = materialStub();
  attachFresnelRimShader(material, { tint: tintStub() });
  const shader = shaderStub();
  shader.fragmentShader = 'void main() { gl_FragColor = vec4(1.0); }';

  assert.throws(
    () => material.onBeforeCompile(shader),
    /ND-G07 could not find the Fresnel uniform declarations/
  );
});

test('Fresnel rim shader clamps invalid and out-of-range tuning values', () => {
  const material = materialStub();
  const effect = attachFresnelRimShader(material, {
    tint: tintStub(),
    intensity: Number.NaN,
    power: 99,
    threshold: -3
  });
  const shader = shaderStub();

  material.onBeforeCompile(shader);

  assert.equal(shader.uniforms.uNdG07RimIntensity.value, 0.38);
  assert.equal(shader.uniforms.uNdG07RimPower.value, 8);
  assert.equal(shader.uniforms.uNdG07RimThreshold.value, 0);
  effect.setPower(0);
  effect.setThreshold(1);
  assert.equal(shader.uniforms.uNdG07RimPower.value, 1);
  assert.equal(shader.uniforms.uNdG07RimThreshold.value, 0.95);
});
