import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  attachSignalChannelShader,
  attachTunnelPanelShader
} from '../procedural-shaders.mjs';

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
  #include <color_fragment>
  #include <emissivemap_fragment>
  gl_FragColor = diffuseColor + vec4(totalEmissiveRadiance, 0.0);
}
`
  };
}

test('signal-channel shader adds world-position pulse uniforms and a profile-specific cache key', () => {
  const material = materialStub();
  const effect = attachSignalChannelShader(material, {
    detail: 2,
    intensity: 0.6,
    speed: 20
  });
  const shader = shaderStub();

  material.onBeforeCompile(shader);

  assert.equal(material.needsUpdate, true);
  assert.match(shader.vertexShader, /vNdG03WorldPosition = \(modelMatrix \* vec4\(position, 1\.0\)\)\.xyz/);
  assert.match(shader.fragmentShader, /ND_G03_DETAIL_LEVEL 2/);
  assert.match(shader.fragmentShader, /ndG03PulsePhase/);
  assert.equal(shader.uniforms.uNdG03Intensity.value, 0.6);
  assert.equal(shader.uniforms.uNdG03Speed.value, 20);
  assert.match(material.customProgramCacheKey(), /nd-g03-procedural-v1:signal-channel:detail-2/);

  effect.setTime(12.5);
  assert.equal(shader.uniforms.uNdG03Time.value, 12.5);
});

test('signal-channel shader rejects an unexpected Three.js shader layout clearly', () => {
  const material = materialStub();
  attachSignalChannelShader(material);
  const shader = shaderStub();
  shader.vertexShader = 'void main() { gl_Position = vec4(position, 1.0); }';

  assert.throws(
    () => material.onBeforeCompile(shader),
    /ND-G03 could not find the signal-channel vertex declarations/
  );
});

test('tunnel-panel shader binds its custom UV attribute and emissive signal pattern', () => {
  const material = materialStub();
  const tint = {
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
  const effect = attachTunnelPanelShader(material, {
    detail: 1,
    intensity: 0.18,
    speed: 17,
    tint
  });
  const shader = shaderStub();

  material.onBeforeCompile(shader);

  assert.match(shader.vertexShader, /attribute vec2 ndG03Uv/);
  assert.match(shader.vertexShader, /vNdG03Uv = ndG03Uv/);
  assert.match(shader.fragmentShader, /varying vec2 vNdG03Uv/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \+= uNdG03Tint/);
  assert.match(shader.fragmentShader, /ND_G03_DETAIL_LEVEL 1/);
  assert.equal(shader.uniforms.uNdG03Tint.value, tint);
  assert.equal(shader.uniforms.uNdG03Intensity.value, 0.18);

  effect.setTime(4.25);
  effect.setTint({ r: 0.2, g: 0.4, b: 0.8 });
  assert.equal(shader.uniforms.uNdG03Time.value, 4.25);
  assert.deepEqual([tint.r, tint.g, tint.b], [0.2, 0.4, 0.8]);

  effect.setTint(0xff8000);
  assert.deepEqual([tint.r, tint.g, tint.b], [1, 128 / 255, 0]);
});

test('tunnel-panel shader requires a sector tint object', () => {
  assert.throws(
    () => attachTunnelPanelShader(materialStub()),
    /requires a sector tint color/
  );
});
