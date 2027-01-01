import * as THREE from 'three';
import {
  ENVELOPE_BASE_HALF_SIZE,
  ENVELOPE_HALF_SIZE,
  ENVELOPE_SCALE,
  CORE_HIT_RADIUS,
  obbIntersectsObb,
  sphereIntersectsObb,
  obbRadiusInDirection,
  sweptObbIntersectsObb
} from './collision.mjs';
import { createFlightState, stepFlight } from './flight.mjs';
import { createImpactFeedback, triggerImpactFeedback, tickImpactFeedback } from './impact-feedback.mjs';
import { rand } from './game-utils.mjs';
import {
  createGameplayState,
  tickGameplayState,
  applyDamage,
  awardComboReward,
  measureNearMiss,
  NEAR_MISS_CLEARANCE,
  WALL_SCRAPE_CLEARANCE,
  tickWallScrape
} from './gameplay.mjs';
import {
  createObstacleSystem,
  registerObstacle,
  tickObstacleSystem,
  resolveObstacle,
  getNearestObstacleAhead,
  pruneObstacleSystem,
  clearObstacleSystem
} from './obstacle-system.mjs';
import { ROTATING_GATE_DIMENSIONS, createRotatingGateCollisionBoxes } from './rotating-gate.mjs';
import { LASER_BARRIER_DIMENSIONS, getLaserBarrierState, createLaserBarrierCollisionBox } from './laser-barrier.mjs';
import { ROTATING_TURBINE_DIMENSIONS, createRotatingTurbineCollisionBoxes } from './rotating-turbine.mjs';
import { CLOSING_WALL_DIMENSIONS, getClosingWallState, createClosingWallCollisionBoxes } from './closing-wall.mjs';
import { canSpawnEncounter } from './encounter-spacing.mjs';
import { getProgressionState } from './progression.mjs';
import { getSectorState } from './sectors.mjs';
import { createRunProgressState, advanceRunProgress, recordRunEvent, finishRunProgress, getRunProgressView, RUN_ACHIEVEMENTS } from './run-progress.mjs';
import { getRunSummary } from './run-summary.mjs';
import { getGraphicsProfile, supportsHdrBloom } from './graphics-settings.mjs';
import { loadSaveData, saveFinishedRun } from './local-save.mjs';
import { attachSignalChannelShader, attachTunnelPanelShader } from './procedural-shaders.mjs';
import { attachFresnelRimShader } from './fresnel-shading.mjs';
import { attachUvScrolling } from './uv-scrolling.mjs';

function getBrowserStorage() {
  try { return window.localStorage; } catch { return null; }
}

const saveStorage = getBrowserStorage();
let saveData = loadSaveData(saveStorage);
const root = document.querySelector('#game');
const $ = id => document.getElementById(id);
const LINK_LENGTH = 6000;
const TUNNEL_HALF_WIDTH = 5.18;
const TUNNEL_HALF_HEIGHT = 4.66;
const TUNNEL_EXPONENT = 4;
const FORWARD_SPEED = 14.2;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020711);
scene.fog = new THREE.FogExp2(0x020711, 0.0095);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.08, 520);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;

const graphicsProfile = getGraphicsProfile({
  deviceMemory: navigator.deviceMemory,
  hardwareConcurrency: navigator.hardwareConcurrency,
  devicePixelRatio,
  saveData: navigator.connection?.saveData === true
});
let composer = null;
let bloomPass = null;
const hdrBloomSupported = supportsHdrBloom(renderer.getContext());

if (hdrBloomSupported) {
  try {
    const [
      { EffectComposer },
      { RenderPass },
      { UnrealBloomPass },
      { OutputPass }
    ] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js')
    ]);

    composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(renderer.getPixelRatio(), graphicsProfile.renderScale));
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight),
      graphicsProfile.bloomStrength,
      graphicsProfile.bloomRadius,
      graphicsProfile.bloomThreshold
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  } catch (error) {
    composer?.dispose();
    composer = null;
    bloomPass = null;
    console.warn('HDR bloom unavailable; using direct rendering.', error);
  }
}

renderer.domElement.dataset.graphicsPipeline = composer ? 'aces-hdr-bloom' : 'direct-fallback';
renderer.domElement.dataset.graphicsQuality = graphicsProfile.quality;
renderer.domElement.dataset.hdrFloatTargets = String(hdrBloomSupported);
root.appendChild(renderer.domElement);

const shadowLight = new THREE.DirectionalLight(0x9ccfff, 0.55);
shadowLight.castShadow = true;
shadowLight.shadow.mapSize.set(graphicsProfile.shadowMapSize, graphicsProfile.shadowMapSize);
shadowLight.shadow.camera.left = -graphicsProfile.shadowExtent;
shadowLight.shadow.camera.right = graphicsProfile.shadowExtent;
shadowLight.shadow.camera.top = graphicsProfile.shadowExtent;
shadowLight.shadow.camera.bottom = -graphicsProfile.shadowExtent;
shadowLight.shadow.camera.near = 0.1;
shadowLight.shadow.camera.far = graphicsProfile.shadowDistance;
shadowLight.shadow.bias = -0.00018;
shadowLight.shadow.normalBias = 0.035;
shadowLight.shadow.radius = 2;
shadowLight.shadow.autoUpdate = true;
shadowLight.shadow.camera.updateProjectionMatrix();
scene.add(shadowLight, shadowLight.target);

renderer.domElement.dataset.shadowMapping = 'directional-pcf-soft';
renderer.domElement.dataset.shadowMapEnabled = String(renderer.shadowMap.enabled);
renderer.domElement.dataset.shadowMapType = renderer.shadowMap.type === THREE.PCFSoftShadowMap ? 'pcf-soft' : 'other';
renderer.domElement.dataset.shadowLightEnabled = String(shadowLight.castShadow);
renderer.domElement.dataset.shadowMapSize = String(graphicsProfile.shadowMapSize);
renderer.domElement.dataset.shadowDistance = String(graphicsProfile.shadowDistance);
renderer.domElement.dataset.proceduralEffects = 'signal-channel-pulses,tunnel-panel-energy';
renderer.domElement.dataset.proceduralDetail = String(graphicsProfile.proceduralDetailLevel);
renderer.domElement.dataset.fresnelRimEffects = 'tunnel-panels,envelope,packets,rotating-gates,turbines,closing-walls';
renderer.domElement.dataset.fresnelRimIntensity = String(graphicsProfile.fresnelRimIntensity);
renderer.domElement.dataset.uvScrollEffects = 'tunnel-panels,signal-channels';
renderer.domElement.dataset.uvScrollSpeed = '14';
renderer.domElement.dataset.uvScrollRepeatDistance = '48';

scene.add(new THREE.HemisphereLight(0x8bdfff, 0x100a2a, 1.25));

function updateShadowLight(worldPosition, upWorld, forwardWorld) {
  shadowLight.position.copy(worldPosition)
    .addScaledVector(upWorld, graphicsProfile.shadowLift)
    .addScaledVector(forwardWorld, graphicsProfile.shadowForwardOffset);
  shadowLight.target.position.copy(worldPosition);
  shadowLight.shadow.camera.up.copy(upWorld);
  shadowLight.target.updateMatrixWorld(true);
  shadowLight.updateMatrixWorld(true);
}


const keyLight = new THREE.PointLight(0x36dfff, 42, 100);
const glowLight = new THREE.PointLight(0x9b43ff, 18, 65);
scene.add(keyLight, glowLight);
let lastSectorVisualBucket = '';

const curveAt = z => new THREE.Vector3(
  Math.sin(z * 0.0065) * 4.0 + Math.sin(z * 0.017) * 0.8,
  Math.sin(z * 0.0048) * 2.4 + Math.cos(z * 0.013) * 0.5,
  -z
);
const pathPoints = [];
for (let z = 0; z <= LINK_LENGTH; z += 8) pathPoints.push(curveAt(z));
const path = new THREE.CatmullRomCurve3(pathPoints, false, 'catmullrom', 0.18);
const frameCache = new Map();
const frameAt = z => {
  const cacheable = Math.abs(z / 8 - Math.round(z / 8)) < 1e-8;
  const cacheKey = Math.round(z / 8);
  if (cacheable && frameCache.has(cacheKey)) return frameCache.get(cacheKey);
  const t = path.getTangentAt(Math.min(0.99995, Math.max(0, z / LINK_LENGTH))).normalize();
  const right = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
  if (right.length() < 0.1) right.set(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(right, t).normalize();
  const frame = { p: curveAt(z), t, right, up };
  if (cacheable) frameCache.set(cacheKey, frame);
  return frame;
};
const tunnelRotation = frame => new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(frame.right, frame.up, frame.t.clone().negate())
);

// The tunnel is a softened rectangular prism rather than a circular tube.
function crossSectionPoint(angle, halfWidth, halfHeight) {
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const power = 2 / TUNNEL_EXPONENT;
  return {
    x: halfWidth * Math.sign(cosine) * Math.pow(Math.abs(cosine), power),
    y: halfHeight * Math.sign(sine) * Math.pow(Math.abs(sine), power)
  };
}
function wallPointAt(z, angle, halfWidth = TUNNEL_HALF_WIDTH, halfHeight = TUNNEL_HALF_HEIGHT) {
  const frame = frameAt(z);
  const point = crossSectionPoint(angle, halfWidth, halfHeight);
  return frame.p.clone().addScaledVector(frame.right, point.x).addScaledVector(frame.up, point.y);
}
function buildTunnelSurface(halfWidth, halfHeight, longitudinalLength = LINK_LENGTH, angularSegments = 80) {
  const positions = [];
  const indices = [];
  const rows = Math.ceil(longitudinalLength / 8);
  for (let row = 0; row <= rows; row += 1) {
    const z = Math.min(LINK_LENGTH, row * 8);
    const frame = frameAt(z);
    for (let segment = 0; segment < angularSegments; segment += 1) {
      const angle = segment * Math.PI * 2 / angularSegments;
      const point = crossSectionPoint(angle, halfWidth, halfHeight);
      const world = frame.p.clone().addScaledVector(frame.right, point.x).addScaledVector(frame.up, point.y);
      positions.push(world.x, world.y, world.z);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let segment = 0; segment < angularSegments; segment += 1) {
      const next = (segment + 1) % angularSegments;
      const a = row * angularSegments + segment;
      const b = (row + 1) * angularSegments + segment;
      const c = (row + 1) * angularSegments + next;
      const d = row * angularSegments + next;
      indices.push(a, b, c, a, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const cable = new THREE.Mesh(
  buildTunnelSurface(5.56, 5.02, LINK_LENGTH, 80),
  new THREE.MeshStandardMaterial({ color: 0x101c30, metalness: 0.72, roughness: 0.4, side: THREE.DoubleSide, emissive: 0x061327, emissiveIntensity: 0.75 })
);
cable.receiveShadow = true;
scene.add(cable);
const innerShell = new THREE.Mesh(
  buildTunnelSurface(5.2, 4.68, LINK_LENGTH, 80),
  new THREE.MeshBasicMaterial({ color: 0x071324, side: THREE.DoubleSide })
);
scene.add(innerShell);

// Modular wall cladding: curved graphite panels, panel seams and embedded light channels.
const tunnelPanelShaderEffects = [];
const signalChannelShaderEffects = [];
const DATA_TEXTURE_REPEAT_METERS = 48;
const DATA_TEXTURE_SCROLL_SPEED = 14;

function createDataStreamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('ND-G08 could not create the procedural data-stream texture');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);

  // A tileable, low-contrast circuit pattern. Its white base preserves the
  // existing material albedo while the moving cyan traces provide data motion.
  for (let lane = 0; lane < 4; lane += 1) {
    const y = 16 + lane * 32;
    context.fillStyle = '#effaff';
    context.fillRect(0, y - 1, canvas.width, 2);

    for (let x = -54; x < canvas.width; x += 64) {
      context.fillStyle = '#dff7fc';
      context.fillRect(x + 8, y - 5, 22, 10);
      context.fillStyle = '#bfeef7';
      context.fillRect(x + 12, y - 2, 13, 4);
      context.fillStyle = '#e7f8fc';
      context.fillRect(x + 36, y - 3, 12, 6);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  texture.needsUpdate = true;
  return texture;
}

const dataStreamTexture = createDataStreamTexture();
const uvScrollEffect = attachUvScrolling(dataStreamTexture, {
  speed: DATA_TEXTURE_SCROLL_SPEED,
  repeatDistance: DATA_TEXTURE_REPEAT_METERS,
  direction: -1
});
const proceduralShaderConfig = {
  detail: graphicsProfile.proceduralDetailLevel,
  channelIntensity: graphicsProfile.proceduralChannelIntensity,
  surfaceIntensity: graphicsProfile.proceduralSurfaceIntensity,
  speed: graphicsProfile.proceduralSpeed
};
const fresnelRimConfig = {
  intensity: graphicsProfile.fresnelRimIntensity,
  power: graphicsProfile.fresnelRimPower
};
let tunnelPanelFresnelEffect = null;

function addFresnelRim(material, tint, intensityScale = 1) {
  attachFresnelRimShader(material, {
    tint: new THREE.Color(tint),
    intensity: fresnelRimConfig.intensity * intensityScale,
    power: fresnelRimConfig.power,
    threshold: 0.18
  });
  return material;
}

function buildWallPanels() {
  const positions = [];
  const colors = [];
  const proceduralUvs = [];
  const textureUvs = [];
  const indices = [];
  const seamPositions = [];
  const angularPanels = 20;
  const longitudinalStep = 22;
  let vertex = 0;
  const palette = [0x10243a, 0x142a42, 0x102039, 0x172a40];

  for (let z0 = 0; z0 < LINK_LENGTH; z0 += longitudinalStep) {
    const z1 = Math.min(LINK_LENGTH, z0 + longitudinalStep);
    const row = Math.floor(z0 / longitudinalStep);
    const frame0 = frameAt(z0);
    const frame1 = frameAt(z1);
    const panelPoint = (frame, angle) => {
      const crossPoint = crossSectionPoint(angle, 5.13, 4.61);
      return frame.p.clone().addScaledVector(frame.right, crossPoint.x).addScaledVector(frame.up, crossPoint.y);
    };
    for (let sector = 0; sector < angularPanels; sector += 1) {
      const a0 = sector * Math.PI * 2 / angularPanels + 0.012;
      const a1 = (sector + 1) * Math.PI * 2 / angularPanels - 0.012;
      const corners = [panelPoint(frame0, a0), panelPoint(frame1, a0), panelPoint(frame1, a1), panelPoint(frame0, a1)];
      for (const point of corners) positions.push(point.x, point.y, point.z);
      proceduralUvs.push(
        z0, sector / angularPanels,
        z1, sector / angularPanels,
        z1, (sector + 1) / angularPanels,
        z0, (sector + 1) / angularPanels
      );
      textureUvs.push(
        z0 / DATA_TEXTURE_REPEAT_METERS, sector,
        z1 / DATA_TEXTURE_REPEAT_METERS, sector,
        z1 / DATA_TEXTURE_REPEAT_METERS, sector + 1,
        z0 / DATA_TEXTURE_REPEAT_METERS, sector + 1
      );
      const baseColor = new THREE.Color(palette[(row + sector * 3) % palette.length]);
      const variation = ((row + sector) % 5 === 0) ? 0.88 : 1;
      for (let i = 0; i < 4; i += 1) colors.push(baseColor.r * variation, baseColor.g * variation, baseColor.b * variation);
      indices.push(vertex, vertex + 1, vertex + 2, vertex, vertex + 2, vertex + 3);
      vertex += 4;

      for (let edge = 0; edge < 4; edge += 1) {
        const a = corners[edge];
        const b = corners[(edge + 1) % 4];
        seamPositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
      if (sector % 5 === 0 && row % 2 === 0) {
        const midpointFrame = frameAt((z0 + z1) / 2);
        const midpointCross = crossSectionPoint((a0 + a1) / 2, 5.13, 4.61);
        const point = midpointFrame.p.clone().addScaledVector(midpointFrame.right, midpointCross.x).addScaledVector(midpointFrame.up, midpointCross.y);
        const inner = point.clone().lerp(frameAt((z0 + z1) / 2).p, 0.12);
        seamPositions.push(point.x, point.y, point.z, inner.x, inner.y, inner.z);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('ndG03Uv', new THREE.Float32BufferAttribute(proceduralUvs, 2));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(textureUvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const wallPanelMaterial = new THREE.MeshStandardMaterial({
    map: dataStreamTexture,
    vertexColors: true, metalness: 0.68, roughness: 0.48, side: THREE.DoubleSide,
    emissive: 0x071421, emissiveIntensity: 0.45
  });
  const wallPanelMesh = new THREE.Mesh(geometry, wallPanelMaterial);
  wallPanelMesh.receiveShadow = true;
  scene.add(wallPanelMesh);
  tunnelPanelShaderEffects.push(attachTunnelPanelShader(wallPanelMaterial, {
    detail: proceduralShaderConfig.detail,
    intensity: proceduralShaderConfig.surfaceIntensity,
    speed: proceduralShaderConfig.speed,
    tint: new THREE.Color(0x36dfff)
  }));
  tunnelPanelFresnelEffect = attachFresnelRimShader(wallPanelMaterial, {
    tint: new THREE.Color(0x36dfff),
    intensity: fresnelRimConfig.intensity * 0.42,
    power: fresnelRimConfig.power,
    threshold: 0.18
  });

  const seamGeometry = new THREE.BufferGeometry();
  seamGeometry.setAttribute('position', new THREE.Float32BufferAttribute(seamPositions, 3));
  scene.add(new THREE.LineSegments(seamGeometry, new THREE.LineBasicMaterial({ color: 0x31506b, transparent: true, opacity: 0.45 })));
}
buildWallPanels();

// Structural arches follow the same rounded-rectangle wall profile.
const ribs = new THREE.Group();
const ribMaterials = [];
scene.add(ribs);
for (let z = 12; z < LINK_LENGTH; z += 24) {
  const points = [];
  const frame = frameAt(z);
  for (let segment = 0; segment < 80; segment += 1) {
    const crossPoint = crossSectionPoint(segment * Math.PI * 2 / 80, 5.055, 4.53);
    points.push(frame.p.clone().addScaledVector(frame.right, crossPoint.x).addScaledVector(frame.up, crossPoint.y));
  }
  const emphasized = Math.floor(z / 24) % 4 === 0;
  const ribMaterial = new THREE.LineBasicMaterial({ color: emphasized ? 0x2aaecb : 0x263f5c, transparent: true, opacity: emphasized ? 0.82 : 0.58 });
  ribMaterials.push(ribMaterial);
  const ring = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(points),
    ribMaterial
  );
  // Points are already in world space; the group transform is intentionally left at identity.
  ribs.add(ring);
}

// Eight circuit channels follow the softened rectangular cross-section.
const traceColors = [0x39eaff, 0x2d8cff, 0x8a68ff, 0xff4bd8, 0x39eaff, 0x5affc2, 0x9b78ff, 0x2d8cff];
const traceMaterials = [];
for (let i = 0; i < 8; i += 1) {
  const angle = i * Math.PI / 4 + 0.18;
  const points = [];
  for (let z = 0; z <= LINK_LENGTH; z += 8) points.push(wallPointAt(z, angle, 5.0, 4.48));
  const trace = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.12);
  const traceMaterial = new THREE.MeshBasicMaterial({ map: dataStreamTexture, color: traceColors[i], toneMapped: false });
  traceMaterials.push(traceMaterial);
  signalChannelShaderEffects.push(attachSignalChannelShader(traceMaterial, {
    detail: proceduralShaderConfig.detail,
    intensity: proceduralShaderConfig.channelIntensity,
    speed: proceduralShaderConfig.speed
  }));
  const traceGeometry = new THREE.TubeGeometry(trace, 4200, 0.026, 6, false);
  const traceUv = traceGeometry.getAttribute('uv');
  for (let uvIndex = 0; uvIndex < traceUv.count; uvIndex += 1) {
    traceUv.setX(
      uvIndex,
      traceUv.getX(uvIndex) * (LINK_LENGTH / DATA_TEXTURE_REPEAT_METERS) + i / 8
    );
  }
  traceUv.needsUpdate = true;
  scene.add(new THREE.Mesh(traceGeometry, traceMaterial));
}

// Wall-mounted signal lamps create depth cues and emphasize the side walls.
const wallLamps = new THREE.Group();
const wallLampMaterials = [];
scene.add(wallLamps);
for (let z = 60; z < LINK_LENGTH; z += 96) {
  const frame = frameAt(z);
  for (const angle of [Math.PI * 0.17, Math.PI * 0.83]) {
    const lampMaterial = new THREE.MeshBasicMaterial({ color: (Math.floor(z / 96) % 2) ? 0x3beaff : 0xff4bd8, toneMapped: false });
    wallLampMaterials.push({ material: lampMaterial, alternate: Math.floor(z / 96) % 2 === 0 });
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.52, 0.12),
      lampMaterial
    );
    const crossPoint = crossSectionPoint(angle, 4.94, 4.43);
    lamp.position.copy(frame.p).addScaledVector(frame.right, crossPoint.x).addScaledVector(frame.up, crossPoint.y);
    lamp.quaternion.copy(tunnelRotation(frame));
    wallLamps.add(lamp);
  }
}

// Precomputed support planes make the rounded rectangular wall a true collision boundary.
const WALL_NORMALS = Array.from({ length: 64 }, (_, index) => {
  const angle = index * Math.PI * 2 / 64;
  return { x: Math.cos(angle), y: Math.sin(angle), z: 0 };
});
const wallBoundarySamples = Array.from({ length: 160 }, (_, index) =>
  crossSectionPoint(index * Math.PI * 2 / 160, 5.08, 4.56)
);
const WALL_SUPPORT = WALL_NORMALS.map(normal => Math.max(...wallBoundarySamples.map(point => point.x * normal.x + point.y * normal.y)));

const mat = (color, emissive = color) => addFresnelRim(new THREE.MeshStandardMaterial({
  color, emissive, emissiveIntensity: 1.25, metalness: 0.42, roughness: 0.3
}), emissive, 0.82);

function makeRoundedRectangle(width, height, radius) {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

function addLine(group, points, color, opacity = 1, width = 1) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(p[0], p[1], p[2] ?? 0)));
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, linewidth: width }));
  group.add(line);
  return line;
}

// The player's envelope is a complete 3D craft, not an avatar moving through lanes.
function buildEnvelope() {
  const craft = new THREE.Group();
  const width = ENVELOPE_BASE_HALF_SIZE.x * 2;
  const height = ENVELOPE_BASE_HALF_SIZE.y * 2;
  const depth = ENVELOPE_BASE_HALF_SIZE.z * 2;
  const bodyGeometry = new THREE.ExtrudeGeometry(makeRoundedRectangle(width, height, 0.15), {
    depth, bevelEnabled: true, bevelSegments: 3, steps: 1,    bevelSize: 0.045, bevelThickness: 0.035, curveSegments: 10
  });
  bodyGeometry.translate(0, 0, -depth / 2);
  const body = new THREE.Mesh(bodyGeometry, addFresnelRim(new THREE.MeshStandardMaterial({
    color: 0x123653, emissive: 0x06243e, emissiveIntensity: 1.05,
    metalness: 0.76, roughness: 0.26
  }), 0x45eaff, 0.9));
  body.castShadow = true;
  body.receiveShadow = true;
  craft.add(body);

  const face = new THREE.Mesh(
    new THREE.ShapeGeometry(makeRoundedRectangle(width * 0.93, height * 0.91, 0.12)),
    addFresnelRim(new THREE.MeshStandardMaterial({ color: 0x0a263e, emissive: 0x062b46, emissiveIntensity: 0.8, metalness: 0.54, roughness: 0.3, side: THREE.DoubleSide }), 0x35cfff, 0.58)
  );
  face.position.z = depth / 2 + 0.043;
  face.castShadow = true;
  face.receiveShadow = true;
  craft.add(face);

  const flapShape = new THREE.Shape();
  flapShape.moveTo(-width * 0.43, height * 0.37);
  flapShape.lineTo(width * 0.43, height * 0.37);
  flapShape.lineTo(0, -height * 0.12);
  flapShape.closePath();
  const flap = new THREE.Mesh(
    new THREE.ShapeGeometry(flapShape),
    addFresnelRim(new THREE.MeshStandardMaterial({ color: 0x174866, emissive: 0x0a3d5a, emissiveIntensity: 1.15, metalness: 0.48, roughness: 0.3, side: THREE.DoubleSide }), 0x5cecff, 0.66)
  );
  flap.position.z = depth / 2 + 0.052;
  flap.castShadow = true;
  flap.receiveShadow = true;
  craft.add(flap);

  const faceZ = depth / 2 + 0.06;
  const seamColor = 0x5cecff;
  addLine(craft, [
    [-width * 0.43, height * 0.37, faceZ], [0, -height * 0.12, faceZ], [width * 0.43, height * 0.37, faceZ]
  ], seamColor, 0.94);
  addLine(craft, [
    [-width * 0.43, -height * 0.36, faceZ], [0, -height * 0.02, faceZ], [width * 0.43, -height * 0.36, faceZ]
  ], 0x397eae, 0.78);

  const seal = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.032, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x8effff, toneMapped: false })
  );
  seal.position.set(0, -0.04, faceZ + 0.018);
  craft.add(seal);
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.105, 1),
    new THREE.MeshBasicMaterial({ color: 0xb9ffff, wireframe: true, toneMapped: false })
  );
  core.position.copy(seal.position);
  craft.add(core);

  // A luminous inset identifies the packet as a vehicle carrying a live signal.
  const window = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.23),
    new THREE.MeshBasicMaterial({ color: 0x164d68, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  );
  window.position.set(0, height * 0.24, faceZ + 0.012);
  craft.add(window);
  addLine(craft, [
    [-0.24, height * 0.24, faceZ + 0.024], [0.24, height * 0.24, faceZ + 0.024]
  ], 0x72f7ff, 0.95);

  // Edge pips and short side vents give the craft readable orientation while rolling.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const pip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: sx === sy ? 0x4fffe1 : 0xff4bd8, toneMapped: false }));
      pip.position.set(sx * (width * 0.43), sy * (height * 0.38), faceZ + 0.015);
      craft.add(pip);
    }
    for (let i = 0; i < 3; i += 1) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.018), new THREE.MeshBasicMaterial({ color: 0x42cfe9, toneMapped: false }));
      vent.position.set(sx * (width * 0.32), -0.43 + i * 0.1, faceZ + 0.012);
      craft.add(vent);
    }
  }

  const trailMaterial = new THREE.MeshBasicMaterial({ color: 0x3beaff, transparent: true, opacity: 0.72, toneMapped: false });
  for (const sx of [-0.55, 0.55]) {
    const trail = new THREE.Mesh(new THREE.ConeGeometry(0.105, 1.25, 10, 1, true), trailMaterial);
    trail.rotation.x = Math.PI / 2;
    trail.position.set(sx, -0.03, 0.82);
    craft.add(trail);
  }
  const collider = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(width, height, depth)),
    new THREE.LineBasicMaterial({ color: 0x88ffb7, transparent: true, opacity: 0.96, depthTest: false })
  );
  collider.visible = false;
  collider.renderOrder = 30;
  collider.scale.setScalar(ENVELOPE_SCALE);
  scene.add(collider);
  craft.userData.collider = collider;
  craft.scale.setScalar(ENVELOPE_SCALE);

  const light = new THREE.PointLight(0x35eaff, 13, 24);
  light.position.set(0, 0, 0.65);
  craft.add(light);
  return craft;
}

const playerCraft = buildEnvelope();
scene.add(playerCraft);
const player = {
  x: 0, y: 0, z: 8,
  flight: createFlightState(),
  localQuaternion: new THREE.Quaternion(),
  worldQuaternion: new THREE.Quaternion(),
  forwardLocal: new THREE.Vector3(0, 0, -1),
  collider: null
};
player.collider = {
  halfSize: ENVELOPE_HALF_SIZE,
  axes: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
};

const initialPlayerFrame = frameAt(player.z);
const initialWorldQuaternion = tunnelRotation(initialPlayerFrame).multiply(player.localQuaternion);
const initialForwardWorld = new THREE.Vector3(0, 0, -1).applyQuaternion(initialWorldQuaternion).normalize();
const initialUpWorld = new THREE.Vector3(0, 1, 0).applyQuaternion(initialWorldQuaternion).normalize();
updateShadowLight(initialPlayerFrame.p, initialUpWorld, initialForwardWorld);

const obstacleSystem = createObstacleSystem();
const objects = obstacleSystem.active;
let cores = [];
let score = 0;
let best = saveData.bestScore;
let running = false;
let last = 0;
let elapsed = 0;
let lastTierIndex = 0;
let spawn = 0;
let gateSpawn = 0;
let laserSpawn = 0;
let turbineSpawn = 0;
let closingWallSpawn = 0;
let coreSpawn = 0;
let hitboxDebug = false;
let hitboxBeforeFirstPerson = false;
let viewMode = 'third';
let wallClearance = 99;
let gameplayState = createGameplayState();
let impactFeedback = createImpactFeedback();
let runProgressState = createRunProgressState();
let paused = false;
let eventUntil = 0;
const activeKeys = new Set();

$('best').textContent = String(best).padStart(4, '0');
$('pauseToggle').disabled = true;

function makePacket(z) {
  const labels = ['PING', 'SYNC', 'HTTP', '0101', 'VOICE', 'STREAM', 'PACKET', 'DNS'];
  const label = labels[Math.floor(Math.random() * labels.length)];
  const fast = Math.random() < 0.43;
  const w = rand(1.35, 2.3);
  const h = rand(0.8, 1.4);
  const d = rand(0.55, 1.1);
  const group = new THREE.Group();
  const packetMaterial = mat(fast ? 0x65264d : 0x164b66, fast ? 0xff278e : 0x21dfff);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), packetMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const edge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
    new THREE.LineBasicMaterial({ color: fast ? 0xff66ca : 0x5cf6ff })
  );
  group.add(edge);
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 512;
  faceCanvas.height = 256;
  const context = faceCanvas.getContext('2d');
  context.fillStyle = '#07162b';
  context.fillRect(0, 0, 512, 256);
  context.strokeStyle = fast ? '#ff61c8' : '#67f5ff';
  context.lineWidth = 10;
  context.strokeRect(8, 8, 496, 240);
 context.textAlign = 'center';
  context.fillStyle = context.strokeStyle;
  context.font = 'bold 42px monospace';
  context.fillText(label, 256, 112);
  context.fillStyle = '#d4f6ff';
  context.font = 'bold 22px monospace';
  context.fillText('INCOMING DATA // ' + (fast ? 'HIGH PRIORITY' : 'STREAM'), 256, 164);
  const texture = new THREE.CanvasTexture(faceCanvas);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.92, h * 0.88),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
  );
  face.position.z = d / 2 + 0.008;
  group.add(face);

  const collider = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)),
    new THREE.LineBasicMaterial({ color: fast ? 0xff3f91 : 0xffb45e, transparent: true, opacity: 0.98, depthTest: false })
  );
  collider.visible = hitboxDebug;
  collider.renderOrder = 29;
  group.add(collider);

  const packet = {
    group, z, x: rand(-2.95, 2.95), y: rand(-2.8, 2.8), w, h, d,
    fast, speed: fast ? rand(19, 27) : rand(7, 11),
    angle: rand(-0.32, 0.32), angleSpeed: rand(-0.65, 0.65), collider,
    nearMissChecked: false, collided: false
  };
  registerObstacle(obstacleSystem, packet, 'packet');
  scene.add(group);
  placeObject(packet);
}

function makeRotatingGate(z) {
  const dimensions = ROTATING_GATE_DIMENSIONS;
  const group = new THREE.Group();
  const rotor = new THREE.Group();
  const collider = new THREE.Group();
  const cyan = addFresnelRim(new THREE.MeshStandardMaterial({ color: 0x173c59, emissive: 0x1bdbff, emissiveIntensity: 1.5, metalness: 0.68, roughness: 0.26 }), 0x42eaff, 0.92);
  const pink = addFresnelRim(new THREE.MeshStandardMaterial({ color: 0x54254f, emissive: 0xff4bd8, emissiveIntensity: 1.4, metalness: 0.58, roughness: 0.3 }), 0xff64df, 0.82);
  const sideWidth = (dimensions.outerWidth - dimensions.openingWidth) / 2;
  const railHeight = (dimensions.outerHeight - dimensions.openingHeight) / 2;
  const bars = [
    { x: 0, y: dimensions.openingHeight / 2 + railHeight / 2, w: dimensions.outerWidth, h: railHeight, material: cyan },
    { x: 0, y: -dimensions.openingHeight / 2 - railHeight / 2, w: dimensions.outerWidth, h: railHeight, material: cyan },
    { x: dimensions.openingWidth / 2 + sideWidth / 2, y: 0, w: sideWidth, h: dimensions.openingHeight, material: pink },
    { x: -dimensions.openingWidth / 2 - sideWidth / 2, y: 0, w: sideWidth, h: dimensions.openingHeight, material: pink }
  ];
  for (const bar of bars) {
    const geometry = new THREE.BoxGeometry(bar.w, bar.h, dimensions.depth);
    const mesh = new THREE.Mesh(geometry, bar.material);
    mesh.position.set(bar.x, bar.y, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    rotor.add(mesh);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x9dfaff }));
    edge.position.copy(mesh.position);
    rotor.add(edge);
    const hitbox = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: 0x88ffb7, transparent: true, opacity: 0.96, depthTest: false }));
    hitbox.position.copy(mesh.position);
    collider.add(hitbox);
  }
  const gate = {
    group, rotor, collider,
    x: rand(-0.55, 0.55), y: rand(-0.45, 0.45), z,
    angle: rand(-0.48, 0.48),
    angleSpeed: rand(0.12, 0.22) * (Math.random() < 0.5 ? -1 : 1),
    passed: false
  };
  rotor.rotation.z = gate.angle;
  collider.visible = hitboxDebug;
  const frame = frameAt(Math.min(LINK_LENGTH - 8, z));
  group.position.copy(frame.p).addScaledVector(frame.right, gate.x).addScaledVector(frame.up, gate.y);
  group.quaternion.copy(tunnelRotation(frame));
  registerObstacle(obstacleSystem, gate, 'rotating-gate');
  scene.add(group);
}

function makeLaserBarrier(z) {
  const group = new THREE.Group();
  const beamGeometry = new THREE.BoxGeometry(LASER_BARRIER_DIMENSIONS.width, LASER_BARRIER_DIMENSIONS.thickness, LASER_BARRIER_DIMENSIONS.depth);
  const beam = new THREE.Mesh(beamGeometry, new THREE.MeshBasicMaterial({ color: 0xff3d75, transparent: true, opacity: 0.96, toneMapped: false }));
  group.add(beam);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(LASER_BARRIER_DIMENSIONS.width, 0.34, 0.2), new THREE.MeshBasicMaterial({ color: 0xff245f, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }));
  group.add(glow);
  const collider = new THREE.LineSegments(new THREE.EdgesGeometry(beamGeometry), new THREE.LineBasicMaterial({ color: 0x88ffb7, transparent: true, opacity: 0.96, depthTest: false }));
  collider.visible = hitboxDebug;
  collider.renderOrder = 30;
  group.add(collider);
  const barrier = { group, beam, glow, collider, x: rand(-0.25, 0.25), y: 0, z, phaseOffset: rand(0, LASER_BARRIER_DIMENSIONS.period), passed: false };
  const initial = getLaserBarrierState(0, barrier.phaseOffset);
  beam.position.y = initial.beamY;
  glow.position.y = initial.beamY;
  collider.position.y = initial.beamY;
  const frame = frameAt(Math.min(LINK_LENGTH - 8, z));
  group.position.copy(frame.p).addScaledVector(frame.right, barrier.x).addScaledVector(frame.up, barrier.y);
  group.quaternion.copy(tunnelRotation(frame));
  registerObstacle(obstacleSystem, barrier, 'laser-barrier');
  scene.add(group);
}

function makeRotatingTurbine(z) {
  const dimensions = ROTATING_TURBINE_DIMENSIONS;
  const group = new THREE.Group();
  const rotor = new THREE.Group();
  const collider = new THREE.Group();
  const bladeGeometry = new THREE.BoxGeometry(dimensions.bladeLength, dimensions.bladeWidth, dimensions.depth);
  const bladeMaterial = addFresnelRim(new THREE.MeshStandardMaterial({
    color: 0x16465e, emissive: 0x28dfff, emissiveIntensity: 1.8,
    metalness: 0.72, roughness: 0.24
  }), 0x42eaff, 0.92);
  const bladeEdgeMaterial = new THREE.LineBasicMaterial({ color: 0x9af8ff });
  const hitboxMaterial = new THREE.LineBasicMaterial({
    color: 0x88ffb7, transparent: true, opacity: 0.96, depthTest: false
  });
  const bladeCenter = dimensions.hubRadius + dimensions.bladeLength / 2;
  for (let index = 0; index < 3; index += 1) {
    const angle = index * Math.PI * 2 / 3;
    const blade = new THREE.Mesh(bladeGeometry, bladeMaterial);
    blade.castShadow = true;
    blade.receiveShadow = true;
    blade.position.x = bladeCenter;
    blade.rotation.z = angle;
    rotor.add(blade);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(bladeGeometry), bladeEdgeMaterial);
    edge.position.copy(blade.position);
    edge.rotation.z = angle;
    rotor.add(edge);
    const hitbox = new THREE.LineSegments(new THREE.EdgesGeometry(bladeGeometry), hitboxMaterial);
    hitbox.position.copy(blade.position);
    hitbox.rotation.z = angle;
    collider.add(hitbox);
  }
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(dimensions.hubRadius, dimensions.hubRadius, dimensions.depth, 20),
    addFresnelRim(new THREE.MeshStandardMaterial({ color: 0x54254f, emissive: 0xff4bd8, emissiveIntensity: 1.55, metalness: 0.7, roughness: 0.25 }), 0xff64df, 0.82)
  );
  hub.rotation.x = Math.PI / 2;
  hub.castShadow = true;
  hub.receiveShadow = true;
  rotor.add(hub);
  const hubRing = new THREE.Mesh(
    new THREE.TorusGeometry(dimensions.hubRadius * 0.72, 0.045, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xff7bdf, toneMapped: false })
  );
  rotor.add(hubRing);
  const hubHitbox = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(dimensions.hubRadius * 2, dimensions.hubRadius * 2, dimensions.depth)),
    hitboxMaterial
  );
  collider.add(hubHitbox);
  const turbine = {
    group, rotor, collider,
    x: rand(-0.35, 0.35), y: rand(-0.3, 0.3), z,
    angle: rand(-Math.PI, Math.PI),
    angleSpeed: rand(0.42, 0.68) * (Math.random() < 0.5 ? -1 : 1),
    passed: false
  };
  rotor.rotation.z = turbine.angle;
  collider.visible = hitboxDebug;
  const frame = frameAt(Math.min(LINK_LENGTH - 8, z));
  group.position.copy(frame.p).addScaledVector(frame.right, turbine.x).addScaledVector(frame.up, turbine.y);
  group.quaternion.copy(tunnelRotation(frame));
  registerObstacle(obstacleSystem, turbine, 'rotating-turbine');
  scene.add(group);
}

function makeClosingWall(z) {
  const dimensions = CLOSING_WALL_DIMENSIONS;
  const group = new THREE.Group();
  const collider = new THREE.Group();
  const panelGeometry = new THREE.BoxGeometry(dimensions.width, dimensions.panelHeight, dimensions.depth);
  const panelMaterial = addFresnelRim(new THREE.MeshStandardMaterial({
    color: 0x243b59, emissive: 0x087d9c, emissiveIntensity: 1.15,
    metalness: 0.76, roughness: 0.28
  }), 0x35dfff, 0.9);
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x67efff });
  const hitboxMaterial = new THREE.LineBasicMaterial({
    color: 0x88ffb7, transparent: true, opacity: 0.96, depthTest: false
  });
  const panels = [];
  const panelEdges = [];
  for (let index = 0; index < 2; index += 1) {
    const panel = new THREE.Mesh(panelGeometry, panelMaterial);
    panel.castShadow = true;
    panel.receiveShadow = true;
    panel.position.y = index === 0 ? 1 : -1;
    group.add(panel);
    panels.push(panel);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(panelGeometry), edgeMaterial);
    edge.position.copy(panel.position);
    group.add(edge);
    panelEdges.push(edge);
    const hitbox = new THREE.LineSegments(new THREE.EdgesGeometry(panelGeometry), hitboxMaterial);
    hitbox.position.copy(panel.position);
    collider.add(hitbox);
  }
  group.add(collider);
  const wall = {
    group, collider, panels, panelEdges, z,
    x: 0, y: 0, openHeight: CLOSING_WALL_DIMENSIONS.maxOpeningHeight,
    phaseOffset: rand(0, dimensions.cycleDuration),
    passed: false
  };
  const initial = getClosingWallState(0, wall.phaseOffset);
  const panelOffset = initial.openHeight / 2 + dimensions.panelHeight / 2;
  panels[0].position.y = panelOffset;
  panels[1].position.y = -panelOffset;
  collider.children[0].position.y = panelOffset;
  collider.children[1].position.y = -panelOffset;
  collider.visible = hitboxDebug;
  const frame = frameAt(Math.min(LINK_LENGTH - 8, z));
  group.position.copy(frame.p).addScaledVector(frame.right, wall.x).addScaledVector(frame.up, wall.y);
  group.quaternion.copy(tunnelRotation(frame));
  registerObstacle(obstacleSystem, wall, 'closing-wall');
  scene.add(group);
}

function makeCore(z) {
  const group = new THREE.Group();
  const crystal = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.32, 1),
    new THREE.MeshBasicMaterial({ color: 0x9bfff0, wireframe: true, toneMapped: false })
  );
  group.add(crystal);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.035, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x5cf6ff, toneMapped: false })
  );
  group.add(halo);
  const collider = new THREE.Mesh(
    new THREE.SphereGeometry(CORE_HIT_RADIUS, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe36e, wireframe: true, transparent: true, opacity: 0.9, depthTest: false })
  );
  collider.visible = hitboxDebug;
  collider.renderOrder = 30;
  group.add(collider);
  const core = { group, z, x: rand(-2.9, 2.9), y: rand(-2.65, 2.65), collider, taken: false };
  cores.push(core);
  scene.add(group);
  placeObject(core);
}

function placeObject(object) {
  const frame = frameAt(Math.min(LINK_LENGTH - 8, object.z));
  object.group.position.copy(frame.p)
    .addScaledVector(frame.right, object.x)
    .addScaledVector(frame.up, object.y);
  object.group.quaternion.copy(tunnelRotation(frame));
  if (object.angle) object.group.rotateZ(object.angle);
}

function disposeGroup(group) {
  group.traverse(child => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (material.map) material.map.dispose();
        material.dispose();
      }
    }
  });
}
function clearObjects() {
  for (const object of [...objects, ...cores]) {
    scene.remove(object.group);
    disposeGroup(object.group);
  }
  clearObstacleSystem(obstacleSystem);
  cores = [];
}

function setHitboxDebug(enabled = !hitboxDebug) {
  // First-person is deliberately collision-transparent: its envelope outline is always visible.
  hitboxDebug = viewMode === 'first' ? true : enabled;
  playerCraft.userData.collider.visible = viewMode === 'first' || hitboxDebug;
  for (const object of objects) object.collider.visible = hitboxDebug;
  for (const core of cores) core.collider.visible = hitboxDebug && !core.taken;
  const button = $('debugToggle');
  button.textContent = viewMode === 'first' ? 'HITBOXES: ON · AUTO' : 'HITBOXES: ' + (hitboxDebug ? 'ON' : 'OFF');
  button.setAttribute('aria-pressed', String(hitboxDebug));
  button.disabled = viewMode === 'first';
  button.title = viewMode === 'first' ? 'Hitboxes stay on in first-person view' : 'Toggle collision outlines';
}

function setViewMode(mode) {
  if (mode !== 'first' && mode !== 'third') return;
  if (mode === viewMode) return;

  if (mode === 'first') {
    hitboxBeforeFirstPerson = hitboxDebug;
    viewMode = 'first';
    camera.fov = 82;
    setHitboxDebug(true);
  } else {
    viewMode = 'third';
    camera.fov = 70;
    setHitboxDebug(hitboxBeforeFirstPerson);
  }

  camera.updateProjectionMatrix();
  playerCraft.visible = viewMode !== 'first';
  playerCraft.userData.collider.visible = viewMode === 'first' || hitboxDebug;
  $('cameraMode').textContent = viewMode === 'first' ? 'FIRST PERSON · HITBOX ON' : 'THIRD PERSON';
  document.querySelectorAll('[data-view]').forEach(button => {
    const active = button.dataset.view === viewMode;
    button.setAttribute('aria-pressed', String(active));
  });
}

function resetFlight() {
  player.x = 0;
  player.y = 0;
  player.z = 8;
  player.flight = createFlightState();
  player.localQuaternion.identity();
  activeKeys.clear();
}

function start() {
  clearObjects();
  lastProceduralRenderTimestamp = performance.now();
  score = 0;
  elapsed = 0;
  spawn = 0.65;
  gateSpawn = 7.5;
  laserSpawn = 10.5;
  turbineSpawn = 15.5;
  closingWallSpawn = 21.0;
  coreSpawn = 2.5;
  gameplayState = createGameplayState();
  impactFeedback = createImpactFeedback();
  $('impactFlash').style.opacity = '0';
  runProgressState = createRunProgressState();
  eventUntil = 0;
  paused = false;
  resetFlight();
  lastTierIndex = getProgressionState(player.z).tierIndex;
  lastSectorVisualBucket = '';
  applySectorVisuals(player.z);
  running = true;
  $('overlay').hidden = true;
  $('kicker').textContent = 'ETHERNET BACKBONE // ENVELOPE FLIGHT';
  $('start').textContent = 'ENTER THE CABLE';
  $('restartRun').hidden = true;
  $('runSummary').hidden = true;
  $('pauseToggle').disabled = false;
  $('pauseToggle').textContent = 'PAUSE';
  $('localSave').textContent = 'BEST SAVED ON THIS DEVICE';
  announceEvent('LINK ESTABLISHED', 'cyan', 1.8);
  updateGameplayHud();
  last = performance.now();
  requestAnimationFrame(loop);
}

function resumeRun() {
  if (!paused || running) return;
  lastProceduralRenderTimestamp = performance.now();
  paused = false;
  running = true;
  $('overlay').hidden = true;
  $('pauseToggle').disabled = false;
  $('pauseToggle').textContent = 'PAUSE';
  last = performance.now();
  requestAnimationFrame(loop);
}

function pauseRun() {
  if (!running) return;
  running = false;
  paused = true;
  activeKeys.clear();
  $('kicker').textContent = 'LINK PAUSED';
  $('desc').textContent = `Run frozen at ${Math.floor(score)} data points. Envelope integrity: ${Math.round(gameplayState.integrity)}%. Resume to continue the same run, or restart from the beginning.`;
  $('start').textContent = 'RESUME RUN';
  $('restartRun').hidden = false;
  $('pauseToggle').disabled = true;
  $('overlay').hidden = false;
}

$('start').addEventListener('click', () => {
  if (paused) resumeRun();
  else start();
});
$('restartRun').addEventListener('click', start);
$('pauseToggle').addEventListener('click', pauseRun);

function applySectorVisuals(distance) {
  const state = getSectorState(distance);
  const bucket = `${state.sectorIndex}:${Math.floor(state.transitionProgress * 100)}`;
  if (bucket === lastSectorVisualBucket) return state;
  lastSectorVisualBucket = bucket;
  scene.background.setHex(state.colors.background);
  scene.fog.color.setHex(state.colors.fog);
  keyLight.color.setHex(state.colors.primary);
  glowLight.color.setHex(state.colors.secondary);
  traceMaterials.forEach((material, index) => material.color.setHex(state.colors.traces[index]));
  tunnelPanelShaderEffects.forEach(effect => effect.setTint(state.colors.primary));
  tunnelPanelFresnelEffect?.setTint(state.colors.primary);
  ribMaterials.forEach((material, index) => material.color.setHex(index % 4 === 0 ? state.colors.ribAccent : state.colors.rib));
  wallLampMaterials.forEach(({ material, alternate }) => material.color.setHex(alternate ? state.colors.lampSecondary : state.colors.lampPrimary));
  $('sectorName').textContent = state.sector.label;
  return state;
}

function announceEvent(message, tone = 'cyan', duration = 1.45) {
  const toast = $('eventToast');
  toast.textContent = message;
  toast.dataset.tone = tone;
  toast.classList.add('visible');
  eventUntil = elapsed + duration;
}

function updateRunHud() {
  const objective = getRunProgressView(runProgressState);
  $('runObjective').textContent = objective.label;
  $('runObjectiveBar').style.width = (objective.progress * 100).toFixed(1) + '%';
  $('runObjectiveProgress').textContent = objective.count + ' / ' + objective.target + ' ' + objective.unit;
}

function announceRunUnlocks(unlocked) {
  if (!unlocked.length) return;
  const first = unlocked[0];
  const suffix = unlocked.length > 1 ? ' +' + (unlocked.length - 1) : '';
  announceEvent('ACHIEVEMENT · ' + first.title + suffix, 'gold', 2.6);
}

function updateGameplayHud() {
  updateRunHud();
  const integrity = Math.round(gameplayState.integrity);
  $('integrity').textContent = integrity + '%';
  $('integrityBar').style.width = integrity + '%';
  $('integrityReadout').classList.toggle('danger', integrity <= 35);
  $('integrityReadout').classList.toggle('critical', integrity <= 15);
  const scrapePercent = Math.round(gameplayState.wallScrapePercent);
  $('scrape').textContent = scrapePercent + '%';
  $('scrapeBar').style.width = scrapePercent + '%';
  $('scrapeBar').setAttribute('aria-valuenow', String(scrapePercent));
  $('scrapeReadout').classList.toggle('active', scrapePercent > 0);
  $('scrapeReadout').classList.toggle('warning', scrapePercent >= 35);
  $('scrapeReadout').classList.toggle('critical', scrapePercent >= 75);
  $('combo').textContent = '×' + gameplayState.multiplier.toFixed(gameplayState.multiplier % 1 ? 1 : 0);
  $('comboCount').textContent = gameplayState.combo + ' CHAIN';
  $('comboReadout').classList.toggle('active', gameplayState.combo > 0);
  if (eventUntil <= elapsed) $('eventToast').classList.remove('visible');
}

function updateTrafficWarning() {
  const nearest = getNearestObstacleAhead(obstacleSystem, player.z, 82);
  const nearestDistance = nearest ? nearest.z - player.z : Infinity;
  const warning = $('trafficWarning');
  if (!nearest || nearestDistance > 82) {
    warning.hidden = true;
    return;
  }
  const dx = nearest.x - player.x;
  const dy = nearest.y - player.y;
  const direction = Math.abs(dx) >= Math.abs(dy)
    ? (dx < 0 ? 'LEFT' : 'RIGHT')
    : (dy < 0 ? 'BELOW' : 'ABOVE');
  if (nearest.type === 'rotating-gate') {
    warning.textContent = 'ROTATING DATA GATE · ' + direction + ' · ' + Math.round(nearestDistance) + 'm';
  } else if (nearest.type === 'laser-barrier') {
    const laser = getLaserBarrierState(nearest.age, nearest.phaseOffset);
    const escape = nearest.y + laser.beamY < player.y ? 'ABOVE' : 'BELOW';
    warning.textContent = (laser.active ? 'LASER ACTIVE · MOVE ' + escape : 'LASER OFF · SAFE WINDOW') + ' · ' + Math.round(nearestDistance) + 'm';
  } else if (nearest.type === 'rotating-turbine') {
    const gap = Math.round((((nearest.angle + Math.PI / 3) % (Math.PI * 2)) * 180 / Math.PI + 360) % 360);
    warning.textContent = 'ROTATING TURBINE · OPEN SECTOR ' + gap + '° · ' + Math.round(nearestDistance) + 'm';
  } else if (nearest.type === 'closing-wall') {
    const wall = getClosingWallState(nearest.age, nearest.phaseOffset);
    const phaseLabel = wall.status === 'warning' ? 'CLOSING SOON' :
      wall.status === 'closing' ? 'CLOSING' :
      wall.status === 'closed' ? 'NARROW OPENING' :
      wall.status === 'opening' ? 'OPENING' : 'OPEN';
    warning.textContent = 'CLOSING WALL · ' + phaseLabel + ' · ' + wall.openHeight.toFixed(1) + 'm GAP · ' + Math.round(nearestDistance) + 'm';
  } else {
    warning.textContent = 'INCOMING DATA · ' + direction + ' · ' + Math.round(nearestDistance) + 'm';
  }
  warning.classList.toggle('urgent', nearestDistance < 34);
  warning.hidden = false;
}
function renderRunSummary(summary = getRunSummary(runProgressState, score)) {
  const values = [
    ['DISTANCE', (summary.distance / 1000).toFixed(2) + ' KM'],
    ['DATA SCORE', String(summary.score)],
    ['FINAL INTEGRITY', summary.integrity + '%'],
    ['DATA CORES', String(summary.cores)],
    ['NEAR MISSES', String(summary.nearMisses)],
    ['HAZARDS CLEARED', String(summary.encounters)],
    ['CHECKPOINTS', summary.checkpoints + ' / 5'],
    ['ACHIEVEMENTS', summary.achievementsEarned + ' / ' + summary.achievementsTotal]
  ];
  const grid = $('summaryGrid');
  grid.replaceChildren();
  for (const [label, value] of values) {
    const item = document.createElement('div');
    item.className = 'summary-stat';
    const caption = document.createElement('small');
    caption.textContent = label;
    const result = document.createElement('b');
    result.textContent = value;
    item.append(caption, result);
    grid.append(item);
  }
  const list = $('achievementList');
  list.replaceChildren();
  for (const achievement of summary.achievements) {
    const item = document.createElement('li');
    item.className = achievement.unlocked ? 'earned' : 'locked';
    const title = document.createElement('b');
    title.textContent = achievement.title;
    const description = document.createElement('span');
    description.textContent = achievement.description;
    const status = document.createElement('small');
    status.textContent = achievement.unlocked ? 'UNLOCKED' : 'LOCKED';
    item.append(title, description, status);
    list.append(item);
  }
  const careerValues = [
    ['TOTAL RUNS', String(saveData.totalRuns)],
    ['COMPLETED LINKS', String(saveData.completedRuns)],
    ['CAREER BEST', String(saveData.bestScore)],
    ['FARTHEST LINK', (saveData.bestDistance / 1000).toFixed(2) + ' KM'],
    ['TOTAL DISTANCE', (saveData.totalDistance / 1000).toFixed(2) + ' KM'],
    ['CAREER CORES', String(saveData.totalCores)],
    ['CAREER NEAR MISSES', String(saveData.totalNearMisses)],
    ['CAREER ACHIEVEMENTS', saveData.unlockedAchievements.length + ' / ' + RUN_ACHIEVEMENTS.length]
  ];
  const careerGrid = $('careerGrid');
  careerGrid.replaceChildren();
  for (const [label, value] of careerValues) {
    const item = document.createElement('div');
    item.className = 'summary-stat';
    const caption = document.createElement('small');
    caption.textContent = label;
    const result = document.createElement('b');
    result.textContent = value;
    item.append(caption, result);
    careerGrid.append(item);
  }
  $('runSummary').hidden = false;
}

function finish(reason, detail) {
  running = false;
  paused = false;
  activeKeys.clear();
  $('pauseToggle').disabled = true;
  $('pauseToggle').textContent = 'PAUSE';
  $('restartRun').hidden = true;
  const completionUnlocks = finishRunProgress(runProgressState, reason === 'complete');
  announceRunUnlocks(completionUnlocks);
  const runSummary = getRunSummary(runProgressState, score);
  const saveResult = saveFinishedRun(saveStorage, runSummary);
  saveData = saveResult.data;
  best = saveData.bestScore;
  $('best').textContent = String(best).padStart(4, '0');
  $('kicker').textContent = reason === 'complete' ? 'DESTINATION REACHED' : 'ENVELOPE DESTROYED';
  $('desc').textContent = `${detail} Your best run is ${best}.`;
  renderRunSummary(runSummary);
  $('localSave').textContent = saveResult.persisted
    ? (reason === 'complete' ? 'LINK COMPLETE · CAREER SAVED' : 'CAREER DATA SAVED LOCALLY')
    : 'LOCAL STORAGE UNAVAILABLE · SESSION ONLY';
  $('start').textContent = 'START NEW RUN';
  $('overlay').hidden = false;
}

function readFlightInput() {
  return {
    // Nose-down is a forward pitch; reversing the key raises the nose.
    pitch: (activeKeys.has('s') ? 1 : 0) - (activeKeys.has('w') ? 1 : 0),
    // A and D yaw the heading; roll remains an independent Q/E control.
    yaw: (activeKeys.has('a') ? 1 : 0) - (activeKeys.has('d') ? 1 : 0),
    roll: (activeKeys.has('e') ? 1 : 0) - (activeKeys.has('q') ? 1 : 0)
  };
}

const controlledKeys = new Set(['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (key === 'p' || key === 'escape') {
    event.preventDefault();
    if (running) pauseRun();
    else if (paused) resumeRun();
    return;
  }
  if (key === 'h') {
    event.preventDefault();
    setHitboxDebug();
    return;
  }
  if (key === 'v') {
    event.preventDefault();
    setViewMode(viewMode === 'third' ? 'first' : 'third');
    return;
  }
  if (!controlledKeys.has(key)) return;
  event.preventDefault();
  if (key.startsWith('arrow')) {
    const mapped = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' }[key];
    activeKeys.add(mapped);
  } else activeKeys.add(key);
});
addEventListener('keyup', event => {
  const key = event.key.toLowerCase();
  if (key.startsWith('arrow')) {
    const mapped = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' }[key];
    activeKeys.delete(mapped);
  } else activeKeys.delete(key);
});
addEventListener('blur', () => activeKeys.clear());
$('debugToggle').addEventListener('click', () => setHitboxDebug());
document.querySelectorAll('[data-view]').forEach(button => {
  const activate = event => {
    event.preventDefault();
    event.stopPropagation();
    setViewMode(button.dataset.view);
  };
  button.addEventListener('pointerup', activate);
  button.addEventListener('click', activate);
});
document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-view]');
  if (!button) return;
  event.preventDefault();
  setViewMode(button.dataset.view);
}, true);

document.querySelectorAll('[data-key]').forEach(button => {
  const key = button.dataset.key;
  const press = event => {
    event.preventDefault();
    activeKeys.add(key);
    button.classList.add('pressed');
    button.setPointerCapture?.(event.pointerId);
  };
  const release = event => {
    event.preventDefault();
    activeKeys.delete(key);
    button.classList.remove('pressed');
  };
  button.addEventListener('pointerdown', press);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
});

function createPlayerBox() {
  const quaternion = player.localQuaternion;
  const axes = [
    new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion),
    new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion),
    new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion)
  ];
  return {
    center: { x: player.x, y: player.y, z: player.z },
    halfSize: ENVELOPE_HALF_SIZE,
    axes: axes.map(axis => ({ x: axis.x, y: axis.y, z: axis.z }))
  };
}

function createObstacleBox(object) {
  const cos = Math.cos(object.angle || 0);
  const sin = Math.sin(object.angle || 0);
  return {
    center: { x: object.x, y: object.y, z: object.z },
    halfSize: { x: object.w / 2, y: object.h / 2, z: object.d / 2 },
    axes: [
      { x: cos, y: sin, z: 0 },
      { x: -sin, y: cos, z: 0 },
      { x: 0, y: 0, z: 1 }
    ]
  };
}

function update(dt) {
  const feedback = tickImpactFeedback(impactFeedback, dt);
  $('impactFlash').style.opacity = String(feedback.intensity);
  $('impactFlash').dataset.severity = feedback.severity;
  elapsed += dt;
  tickGameplayState(gameplayState, dt);
  tickObstacleSystem(obstacleSystem, dt, object => {
    if (object.type !== 'laser-barrier') object.angle += object.angleSpeed * dt;
    if (object.rotor) object.rotor.rotation.z = object.angle;
    if (object.type === 'rotating-turbine' && object.collider) object.collider.rotation.z = object.angle;
    if (object.type === 'laser-barrier') {
      const laser = getLaserBarrierState(object.age, object.phaseOffset);
      object.active = laser.active;
      object.beam.position.y = laser.beamY;
      object.glow.position.y = laser.beamY;
      object.collider.position.y = laser.beamY;
      object.beam.material.color.setHex(laser.active ? 0xff3d75 : 0x4b7186);
      object.glow.visible = laser.active;
    }
    if (object.type === 'closing-wall') {
      const wall = getClosingWallState(object.age, object.phaseOffset);
      object.openHeight = wall.openHeight;
      const panelOffset = wall.openHeight / 2 + CLOSING_WALL_DIMENSIONS.panelHeight / 2;
      object.panels[0].position.y = panelOffset;
      object.panels[1].position.y = -panelOffset;
      object.panelEdges[0].position.y = panelOffset;
      object.panelEdges[1].position.y = -panelOffset;
      object.collider.children[0].position.y = panelOffset;
      object.collider.children[1].position.y = -panelOffset;
      const tint = wall.status === 'closed' || wall.status === 'closing' ? 0xff4bd8 : 0x24dfff;
      object.panels.forEach(panel => panel.material.emissive.setHex(tint));
    }
  });
  const previousPlayerBox = createPlayerBox();
  const previousPlayerZ = player.z;
  const progressionAtFrameStart = getProgressionState(player.z);
  const travel = (FORWARD_SPEED + Math.min(7, elapsed * 0.055)) * progressionAtFrameStart.speedMultiplier;
  stepFlight(player.flight, readFlightInput(), dt);
  player.localQuaternion.setFromEuler(new THREE.Euler(
    player.flight.pitch, player.flight.yaw, player.flight.roll, 'YXZ'
  ));

  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(player.localQuaternion).normalize();
  player.x += forward.x * travel * dt;
  player.y += forward.y * travel * dt;
  player.z += Math.max(0.55, -forward.z) * travel * dt;
  score += dt * (12 + Math.floor(elapsed / 22) * 2);
  const progression = getProgressionState(player.z);
  const sector = applySectorVisuals(player.z);
  if (progression.tierIndex > lastTierIndex) lastTierIndex = progression.tierIndex;

  spawn -= dt;
  if (spawn <= 0) {
    makePacket(player.z + rand(112, 164));
    spawn = Math.max(0.36, rand(1.05, 1.65) / progression.spawnRateMultiplier);
  }
  gateSpawn -= dt;
  if (gateSpawn <= 0) {
    const gateZ = player.z + rand(128, 146);
    const hasNearbyEncounter = !canSpawnEncounter(obstacleSystem, gateZ, 'rotating-gate').allowed;
    if (!hasNearbyEncounter) makeRotatingGate(gateZ);
    gateSpawn = (hasNearbyEncounter ? 3.5 : rand(14, 18)) / progression.spawnRateMultiplier;
  }
  laserSpawn -= dt;
  if (laserSpawn <= 0) {
    const laserZ = player.z + rand(124, 148);
    const hasNearbyEncounter = !canSpawnEncounter(obstacleSystem, laserZ, 'laser-barrier').allowed;
    if (!hasNearbyEncounter) makeLaserBarrier(laserZ);
    laserSpawn = (hasNearbyEncounter ? 4.0 : rand(15, 19)) / progression.spawnRateMultiplier;
  }
  turbineSpawn -= dt;
  if (turbineSpawn <= 0) {
    const turbineZ = player.z + rand(132, 154);
    const hasNearbyEncounter = !canSpawnEncounter(obstacleSystem, turbineZ, 'rotating-turbine').allowed;
    if (!hasNearbyEncounter) makeRotatingTurbine(turbineZ);
    turbineSpawn = (hasNearbyEncounter ? 4.5 : rand(19, 24)) / progression.spawnRateMultiplier;
  }
  closingWallSpawn -= dt;
  if (closingWallSpawn <= 0) {
    const wallZ = player.z + rand(136, 158);
    const hasNearbyEncounter = !canSpawnEncounter(obstacleSystem, wallZ, 'closing-wall').allowed;
    if (!hasNearbyEncounter) makeClosingWall(wallZ);
    closingWallSpawn = (hasNearbyEncounter ? 5.0 : rand(23, 29)) / progression.spawnRateMultiplier;
  }
  coreSpawn -= dt;
  if (coreSpawn <= 0) {
    makeCore(player.z + rand(72, 104));
    coreSpawn = rand(3.2, 5.2);
  }

  let playerBox = createPlayerBox();
  wallClearance = Infinity;
  let contactNormal = { x: 1, y: 0 };
  for (let index = 0; index < WALL_NORMALS.length; index += 1) {
    const normal = WALL_NORMALS[index];
    const centerProjection = player.x * normal.x + player.y * normal.y;
    const envelopeExtent = obbRadiusInDirection(playerBox, normal);
    const clearance = WALL_SUPPORT[index] - centerProjection - envelopeExtent;
    if (clearance < wallClearance) {
      wallClearance = clearance;
      contactNormal = normal;
    }
  }
  if (wallClearance <= 0) {
    const penetration = -wallClearance;
    player.x -= contactNormal.x * (penetration + 0.08);
    player.y -= contactNormal.y * (penetration + 0.08);
    wallClearance = 0.08;
    playerBox = createPlayerBox();
  }

  const scrape = tickWallScrape(
    gameplayState,
    dt,
    wallClearance <= WALL_SCRAPE_CLEARANCE
  );
  if (scrape.started) announceEvent('WALL SCRAPING · CLEAR THE WALL', 'danger', 1.8);
  if (scrape.destroyed) {
    finish('destroyed', 'Sustained wall scraping depleted the envelope integrity.');
    return;
  }

  const sweepDistance = Math.abs(player.z - previousPlayerZ);
  for (const object of objects) {
    if (object.status !== 'active') continue;
    const objectFrame = frameAt(Math.min(LINK_LENGTH - 8, object.z));
    object.group.position.copy(objectFrame.p)
      .addScaledVector(objectFrame.right, object.x)
      .addScaledVector(objectFrame.up, object.y);
    object.group.quaternion.copy(tunnelRotation(objectFrame));
    if (!object.rotor) object.group.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), object.angle));

    const relativeZ = object.z - player.z;
    const collision = object.type === 'rotating-gate'
      ? Math.abs(relativeZ) < 0.7 + sweepDistance && createRotatingGateCollisionBoxes(object).some(bar => sweptObbIntersectsObb(previousPlayerBox, playerBox, bar))
      : object.type === 'laser-barrier'
        ? Boolean(object.active) && Math.abs(relativeZ) < 0.7 + sweepDistance && sweptObbIntersectsObb(previousPlayerBox, playerBox, createLaserBarrierCollisionBox(object, getLaserBarrierState(object.age, object.phaseOffset)))
        : object.type === 'rotating-turbine'
          ? Math.abs(relativeZ) < 0.7 + sweepDistance && createRotatingTurbineCollisionBoxes(object).some(blade => sweptObbIntersectsObb(previousPlayerBox, playerBox, blade))
          : object.type === 'closing-wall'
            ? Math.abs(relativeZ) < 0.7 + sweepDistance && createClosingWallCollisionBoxes(object, { openHeight: object.openHeight }).some(panel => sweptObbIntersectsObb(previousPlayerBox, playerBox, panel))
            : Math.abs(relativeZ) < 5.5 + sweepDistance && sweptObbIntersectsObb(previousPlayerBox, playerBox, createObstacleBox(object));
    if (collision) {
      resolveObstacle(obstacleSystem, object.id, 'collided');
      const damage = object.type === 'rotating-gate' ? 28 : object.type === 'laser-barrier' ? 24 : object.type === 'rotating-turbine' ? 30 : object.type === 'closing-wall' ? 26 : (object.fast ? 38 : 32);
      const impact = applyDamage(gameplayState, damage);
      const impactLabel = object.type === 'rotating-gate' ? 'GATE IMPACT' : object.type === 'laser-barrier' ? 'LASER STRIKE' : object.type === 'rotating-turbine' ? 'TURBINE STRIKE' : object.type === 'closing-wall' ? 'WALL COLLISION' : 'DATA IMPACT';
      if (impact.applied > 0) {
        triggerImpactFeedback(impactFeedback, impact.applied);
        announceEvent(impactLabel + ' · −' + impact.applied + '%', 'danger');
      }
      if (impact.destroyed) {
        const detail = object.type === 'rotating-gate' ? 'The rotating data gate shattered the envelope.' : object.type === 'laser-barrier' ? 'An active laser barrier burned through the envelope.' : object.type === 'rotating-turbine' ? 'A rotating turbine blade shattered the envelope.' : object.type === 'closing-wall' ? 'A closing tunnel wall crushed the envelope.' : 'An incoming data packet shattered the envelope.';
        finish('destroyed', detail);
        return;
      }
      continue;
    }

    if (object.type === 'rotating-gate') {
      if (!object.passed && relativeZ < -0.7) {
        object.passed = true;
        resolveObstacle(obstacleSystem, object.id, 'cleared');
        const unlocked = recordRunEvent(runProgressState, { type: 'encounter-clear' });
        const reward = awardComboReward(gameplayState, 110, 'gate-clear');
        score += reward.points;
        announceEvent('GATE CLEARED +' + reward.points + ' · ×' + reward.multiplier.toFixed(1), 'gold');
        announceRunUnlocks(unlocked);
      }
      continue;
    }

    if (object.type === 'laser-barrier') {
      if (!object.passed && relativeZ < -0.7) {
        object.passed = true;
        resolveObstacle(obstacleSystem, object.id, 'cleared');
        const unlocked = recordRunEvent(runProgressState, { type: 'encounter-clear' });
        const reward = awardComboReward(gameplayState, 90, 'laser-clear');
        score += reward.points;
        announceEvent('LASER CLEARED +' + reward.points + ' · ×' + reward.multiplier.toFixed(1), 'gold');
        announceRunUnlocks(unlocked);
      }
      continue;
    }

    if (object.type === 'rotating-turbine') {
      if (!object.passed && relativeZ < -0.7) {
        object.passed = true;
        resolveObstacle(obstacleSystem, object.id, 'cleared');
        const unlocked = recordRunEvent(runProgressState, { type: 'encounter-clear' });
        const reward = awardComboReward(gameplayState, 125, 'turbine-clear');        score += reward.points;
        announceEvent('TURBINE CLEARED +' + reward.points + ' · ×' + reward.multiplier.toFixed(1), 'gold');
        announceRunUnlocks(unlocked);
      }
      continue;
    }

    if (object.type === 'closing-wall') {
      if (!object.passed && relativeZ < -0.7) {
        object.passed = true;
        resolveObstacle(obstacleSystem, object.id, 'cleared');
        const unlocked = recordRunEvent(runProgressState, { type: 'encounter-clear' });
        const reward = awardComboReward(gameplayState, 135, 'closing-wall-clear');
        score += reward.points;
        announceEvent('WALL CLEARED +' + reward.points + ' · ×' + reward.multiplier.toFixed(1), 'gold');
        announceRunUnlocks(unlocked);
      }
      continue;
    }

    if (!object.nearMissChecked && relativeZ <= 0) {
      object.nearMissChecked = true;
      if (relativeZ >= -4) {
        const cos = Math.abs(Math.cos(object.angle));
        const sin = Math.abs(Math.sin(object.angle));
        const clearance = measureNearMiss({
          dx: object.x - player.x,
          dy: object.y - player.y,
          playerHalfWidth: obbRadiusInDirection(playerBox, { x: 1, y: 0, z: 0 }),
          playerHalfHeight: obbRadiusInDirection(playerBox, { x: 0, y: 1, z: 0 }),
          obstacleHalfWidth: (cos * object.w + sin * object.h) / 2,
          obstacleHalfHeight: (sin * object.w + cos * object.h) / 2
        });
        if (clearance > 0 && clearance <= NEAR_MISS_CLEARANCE) {
          const unlocked = recordRunEvent(runProgressState, { type: 'near-miss' });
          const reward = awardComboReward(gameplayState, 60, 'near-miss');
          score += reward.points;
          announceEvent(`NEAR MISS +${reward.points} · ×${reward.multiplier.toFixed(1)}`, 'cyan');
          announceRunUnlocks(unlocked);
        }
      }
    }
  }

  for (const core of cores) {
    core.group.rotation.x += dt * 1.15;
    core.group.rotation.y += dt * 1.6;
    if (!core.taken && Math.abs(core.z - player.z) < 4 && sphereIntersectsObb(
      { x: core.x, y: core.y, z: core.z }, CORE_HIT_RADIUS, playerBox
    )) {
      core.taken = true;
      const unlocked = recordRunEvent(runProgressState, { type: 'core' });
      const reward = awardComboReward(gameplayState, 150, 'core');
      score += reward.points;
      core.group.visible = false;
      announceEvent(`CORE +${reward.points} · ×${reward.multiplier.toFixed(1)}`, 'gold');
      announceRunUnlocks(unlocked);
    }
  }

  const removedObstacles = pruneObstacleSystem(
    obstacleSystem,
    object => object.z < player.z - 14
  );
  for (const object of removedObstacles) {
    scene.remove(object.group);
    disposeGroup(object.group);
  }
  cores = cores.filter(core => {
    if (core.taken || core.z < player.z - 12) {
      scene.remove(core.group);
      disposeGroup(core.group);
      return false;
    }
    return true;
  });

  const progressUpdate = advanceRunProgress(runProgressState, player.z, gameplayState.integrity);
  const notices = [];
  if (progressUpdate.newMilestones.length) {
    const milestone = progressUpdate.newMilestones[progressUpdate.newMilestones.length - 1];
    notices.push(milestone.label + ' · ' + (milestone.distance / 1000).toFixed(1) + ' KM');
  }
  if (progression.tierIndex > lastTierIndex) {
    notices.push('SECTOR SHIFT · ' + sector.sector.label);
    lastTierIndex = progression.tierIndex;
  }
  if (progressUpdate.newlyUnlocked.length) {
    notices.push('ACHIEVEMENT · ' + progressUpdate.newlyUnlocked[0].title);
  }
  if (notices.length) announceEvent(notices.join(' // '), 'gold', 3);

  const frame = frameAt(player.z);
  const worldPosition = frame.p.clone()
    .addScaledVector(frame.right, player.x)
    .addScaledVector(frame.up, player.y);
  player.worldQuaternion.copy(tunnelRotation(frame)).multiply(player.localQuaternion);
  playerCraft.position.copy(worldPosition);
  playerCraft.quaternion.copy(player.worldQuaternion);
  playerCraft.userData.collider.position.copy(worldPosition);
  playerCraft.userData.collider.quaternion.copy(player.worldQuaternion);
  playerCraft.userData.collider.visible = viewMode === 'first' || hitboxDebug;

  const forwardWorld = new THREE.Vector3(0, 0, -1).applyQuaternion(player.worldQuaternion).normalize();
  const upWorld = new THREE.Vector3(0, 1, 0).applyQuaternion(player.worldQuaternion).normalize();
  updateShadowLight(worldPosition, upWorld, forwardWorld);
  if (viewMode === 'first') {
    // Sit just inside the rear half of the envelope, looking through its direction of travel.
    camera.position.copy(worldPosition);
    camera.up.copy(upWorld);
    camera.lookAt(worldPosition.clone().addScaledVector(forwardWorld, 22));
  } else {
    camera.position.copy(worldPosition)
      .addScaledVector(forwardWorld, -7.4)
      .addScaledVector(upWorld, 2.35);
    camera.up.copy(upWorld);
    camera.lookAt(worldPosition.clone().addScaledVector(forwardWorld, 2.1));
  }

  const pitchDegrees = Math.round(THREE.MathUtils.radToDeg(player.flight.pitch));
  const yawDegrees = Math.round(THREE.MathUtils.radToDeg(player.flight.yaw));
  const rollDegrees = Math.round(THREE.MathUtils.radToDeg(player.flight.roll));
  $('attitude').textContent = `P ${pitchDegrees}°  H ${yawDegrees}°  R ${rollDegrees}°`;
  $('clearance').textContent = Math.max(0, wallClearance).toFixed(2) + ' m';
  $('clearance').classList.toggle('danger', wallClearance < 0.85);
  $('score').textContent = String(Math.floor(score)).padStart(4, '0');
  $('speed').textContent = (travel / FORWARD_SPEED).toFixed(1) + '×';
  $('progressionTier').textContent = progression.tier.label;
  $('progressionBar').style.width = (progression.tierProgress * 100).toFixed(1) + '%';
  $('distance').textContent = (progression.distance / 1000).toFixed(2) + ' KM';
  updateGameplayHud();
  updateTrafficWarning();

  keyLight.position.copy(worldPosition).addScaledVector(upWorld, 2.5);
  glowLight.position.copy(worldPosition).addScaledVector(forwardWorld, 3.5);
  playerCraft.userData.collider.visible = viewMode === 'first' || hitboxDebug;
  if (player.z >= LINK_LENGTH - 20) {
    finish('complete', 'You navigated the full Ethernet backbone and delivered the packet.');
  }
}

let proceduralShaderTime = 0;
let lastProceduralRenderTimestamp = performance.now();

function renderFrame(timestamp = performance.now()) {
  const renderTimestamp = Number.isFinite(timestamp) ? timestamp : performance.now();
  if (running) {
    const renderDelta = Math.max(0, (renderTimestamp - lastProceduralRenderTimestamp) / 1000);
    proceduralShaderTime += renderDelta;
  }
  lastProceduralRenderTimestamp = renderTimestamp;
  for (const effect of signalChannelShaderEffects) effect.setTime(proceduralShaderTime);
  for (const effect of tunnelPanelShaderEffects) effect.setTime(proceduralShaderTime);
  uvScrollEffect.setTime(proceduralShaderTime);

  if (!composer) {
    renderer.render(scene, camera);
    return;
  }

  try {
    composer.render();
  } catch (error) {
    console.warn('HDR bloom render failed; switching to direct rendering.', error);
    composer.dispose();
    composer = null;
    bloomPass = null;
    renderer.domElement.dataset.graphicsPipeline = 'direct-fallback';
    renderer.render(scene, camera);
  }
}

function loop(now) {
  if (!running) return;
  const dt = Math.min(0.04, (now - last) / 1000 || 0);
  last = now;
  update(dt);
  if (running) {
    renderFrame(now);
    requestAnimationFrame(loop);
  }
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer?.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
renderFrame();