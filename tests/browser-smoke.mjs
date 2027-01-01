import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

let browser;

before(async () => {
  browser = await chromium.launch({
    headless: true,
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader'
    ]
  });
});

after(async () => {
  await browser?.close();
});

test('game loads, renders, and supports the core run controls', async () => {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1
  });
  const runtimeErrors = [];
  const shaderErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /(shader|program|webgl)/i.test(message.text())) {
      shaderErrors.push(message.text());
    }
  });

  try {
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle', timeout: 45000 });
    await page.locator('#game canvas').waitFor({ state: 'attached', timeout: 20000 });
    await page.waitForTimeout(500);

    const renderState = await page.locator('#game canvas').evaluate(canvas => {
      const gl = canvas.getContext('webgl2');
      return {
        width: canvas.width,
        height: canvas.height,
        webgl2: Boolean(gl),
        contextLost: gl ? gl.isContextLost() : true,
        graphicsPipeline: canvas.dataset.graphicsPipeline,
        graphicsQuality: canvas.dataset.graphicsQuality,
        hdrFloatTargets: canvas.dataset.hdrFloatTargets,
        floatColorBuffer: Boolean(gl?.getExtension('EXT_color_buffer_float')),
        shadowMapping: canvas.dataset.shadowMapping,
        shadowMapEnabled: canvas.dataset.shadowMapEnabled,
        shadowMapType: canvas.dataset.shadowMapType,
        shadowLightEnabled: canvas.dataset.shadowLightEnabled,
        shadowMapSize: Number(canvas.dataset.shadowMapSize),
        shadowDistance: Number(canvas.dataset.shadowDistance),
        proceduralEffects: canvas.dataset.proceduralEffects,
        proceduralDetail: Number(canvas.dataset.proceduralDetail),
        fresnelRimEffects: canvas.dataset.fresnelRimEffects,
        fresnelRimIntensity: Number(canvas.dataset.fresnelRimIntensity),
        uvScrollEffects: canvas.dataset.uvScrollEffects,
        uvScrollSpeed: Number(canvas.dataset.uvScrollSpeed),
        uvScrollRepeatDistance: Number(canvas.dataset.uvScrollRepeatDistance)
      };
    });

    assert.ok(renderState.width > 0 && renderState.height > 0, 'renderer canvas should have a non-zero drawing buffer');
    assert.equal(renderState.webgl2, true, 'WebGL 2 context should be available');
    assert.equal(renderState.contextLost, false, 'WebGL context should remain available');
    assert.equal(renderState.hdrFloatTargets, String(renderState.floatColorBuffer), 'HDR capability flag should match WebGL float color-buffer support');
    assert.equal(renderState.graphicsPipeline, renderState.floatColorBuffer ? 'aces-hdr-bloom' : 'direct-fallback', 'renderer should select HDR bloom only when float render targets are supported');
    assert.equal(renderState.shadowMapping, 'directional-pcf-soft', 'selective directional PCF soft shadows should be enabled');
    assert.equal(renderState.shadowMapEnabled, 'true', 'renderer shadow maps should be enabled');
    assert.equal(renderState.shadowMapType, 'pcf-soft', 'renderer should use PCF soft shadow filtering');
    assert.equal(renderState.shadowLightEnabled, 'true', 'directional shadow light should cast shadows');
    assert.ok([512, 1024, 2048].includes(renderState.shadowMapSize), 'shadow map should use a supported quality-tier resolution');
    assert.ok(renderState.shadowDistance >= 28 && renderState.shadowDistance <= 38, 'shadow camera should remain bounded to the near field');
    assert.match(renderState.graphicsQuality, /^(low|balanced|high)$/, 'graphics profile should resolve to a supported quality tier');
    assert.equal(renderState.proceduralEffects, 'signal-channel-pulses,tunnel-panel-energy', 'ND-G03 signal and panel shader effects should be installed');
    assert.ok([0, 1, 2].includes(renderState.proceduralDetail), 'procedural shader detail should follow the selected quality tier');
    assert.equal(renderState.fresnelRimEffects, 'tunnel-panels,envelope,packets,rotating-gates,turbines,closing-walls', 'ND-G07 Fresnel rim shading should be attached to the intended material groups');
    assert.ok(Number.isFinite(renderState.fresnelRimIntensity) && renderState.fresnelRimIntensity > 0, 'Fresnel rim intensity should follow the selected quality tier');
    assert.equal(renderState.uvScrollEffects, 'tunnel-panels,signal-channels', 'ND-G08 scrolling textures should be attached to tunnel panels and signal channels');
    assert.equal(renderState.uvScrollSpeed, 14, 'ND-G08 scroll speed should match the configured world-space speed');
    assert.equal(renderState.uvScrollRepeatDistance, 48, 'ND-G08 texture repeat distance should stay in world-space metres');

    const overlay = page.locator('#overlay');
    assert.equal(await overlay.isVisible(), true, 'start overlay should be visible before a run');
    assert.equal(await page.locator('#progressionTier').textContent(), 'HANDSHAKE');
    assert.equal(await page.locator('#distance').textContent(), '0.01 KM');
    assert.equal(await page.locator('#sectorName').textContent(), 'ORIGIN NODE');
    assert.equal(await page.locator('#sectorName').isVisible(), true, 'active sector should be visible in the HUD');
    assert.equal(await page.locator('#runObjective').textContent(), 'COLLECT DATA CORES');
    assert.equal(await page.locator('#runObjectiveProgress').textContent(), '0 / 10 CORES');
    assert.equal(await page.locator('#runSummary').isVisible(), false, 'run summary should remain hidden before a run ends');

    const firstPerson = page.locator('[data-view="first"]');
    const thirdPerson = page.locator('[data-view="third"]');
    await firstPerson.click();
    assert.equal(await firstPerson.getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#cameraMode').textContent(), /FIRST PERSON/);
    assert.equal(await page.locator('#debugToggle').isDisabled(), true, 'hitbox toggle should lock in first-person');
    assert.equal(await page.locator('#debugToggle').getAttribute('aria-pressed'), 'true');

    await thirdPerson.click();
    assert.equal(await thirdPerson.getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#cameraMode').textContent(), /THIRD PERSON/);
    assert.equal(await page.locator('#debugToggle').isDisabled(), false);

    await page.locator('#debugToggle').click();
    assert.equal(await page.locator('#debugToggle').getAttribute('aria-pressed'), 'true');
    await page.locator('#debugToggle').click();
    assert.equal(await page.locator('#debugToggle').getAttribute('aria-pressed'), 'false');

    await page.locator('#start').click();
    await overlay.waitFor({ state: 'hidden' });
    await page.waitForTimeout(250);
    assert.equal(await page.locator('#progressionTier').textContent(), 'HANDSHAKE');
    assert.equal(await page.locator('#runObjective').textContent(), 'COLLECT DATA CORES');
    assert.match(await page.locator('#distance').textContent(), /0\.0[1-9] KM/);
    assert.equal(await page.locator('#pauseToggle').isDisabled(), false, 'pause should be enabled during a run');

    await page.locator('#pauseToggle').click();
    await overlay.waitFor({ state: 'visible' });
    assert.match(await page.locator('#kicker').textContent(), /PAUSED/);
    assert.equal(await page.locator('#restartRun').isVisible(), true);

    await page.locator('#start').click();
    await overlay.waitFor({ state: 'hidden' });
    await page.locator('#pauseToggle').click();
    await overlay.waitFor({ state: 'visible' });
    await page.locator('#restartRun').click();
    await overlay.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#runSummary').isVisible(), false, 'starting a new run should clear the previous summary');

    assert.deepEqual(shaderErrors, [], 'procedural shaders should compile without WebGL program errors');
    assert.deepEqual(runtimeErrors, [], 'page should not emit uncaught JavaScript errors');
  } finally {
    await page.close();
  }
});

test('touch layout exposes the on-screen flight controls', async () => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));

  try {
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle', timeout: 45000 });
    const controls = page.locator('.touch-controls');
    await controls.waitFor({ state: 'attached' });
    assert.equal(await controls.isVisible(), true);
    for (const key of ['q', 'w', 'e', 'a', 's', 'd']) {
      assert.equal(await page.locator(`.touch-controls [data-key="${key}"]`).count(), 1);
    }
    assert.deepEqual(runtimeErrors, [], 'touch layout should not emit uncaught JavaScript errors');
  } finally {
    await context.close();
  }
});

test('legacy personal-best data is preserved during local-save migration', async () => {
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  try {
    await page.addInitScript(() => localStorage.setItem('nd-best', '4321'));
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle', timeout: 45000 });
    assert.equal(await page.locator('#best').textContent(), '4321');
    assert.equal(await page.locator('#runSummary').isVisible(), false);
    assert.deepEqual(runtimeErrors, []);
  } finally {
    await context.close();
  }
});

test('desktop and mobile canvases remain within the viewport without horizontal overflow', async () => {
  for (const viewport of [
    { width: 1440, height: 900, isMobile: false },
    { width: 768, height: 1024, isMobile: false },
    { width: 390, height: 844, isMobile: true }
  ]) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      isMobile: viewport.isMobile,
      hasTouch: viewport.isMobile
    });
    const page = await context.newPage();
    const runtimeErrors = [];
    page.on('pageerror', error => runtimeErrors.push(error.message));
    try {
      await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle', timeout: 45000 });
      const layout = await page.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        canvasWidth: document.querySelector('#game canvas')?.getBoundingClientRect().width ?? 0,
        canvasHeight: document.querySelector('#game canvas')?.getBoundingClientRect().height ?? 0,
        viewportHeight: document.documentElement.clientHeight
      }));
      assert.ok(layout.canvasWidth > 0 && layout.canvasHeight > 0, 'canvas should have visible dimensions');
      assert.ok(layout.canvasWidth <= layout.viewportWidth + 1, 'canvas should not exceed viewport width');
      assert.ok(layout.scrollWidth <= layout.viewportWidth + 1, 'page should not overflow horizontally');
      assert.ok(layout.canvasHeight <= layout.viewportHeight + 1, 'canvas should not exceed viewport height');
      assert.deepEqual(runtimeErrors, [], 'layout validation should not produce browser errors');
    } finally {
      await context.close();
    }
  }
});
