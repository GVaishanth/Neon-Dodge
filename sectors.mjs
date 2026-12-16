export const SECTOR_LENGTH = 1200;
export const SECTOR_TRANSITION_DISTANCE = 180;

export const SECTORS = Object.freeze([
  Object.freeze({
    id: 'origin-node',
    label: 'ORIGIN NODE',
    startDistance: 0,
    colors: Object.freeze({
      background: 0x020711, fog: 0x020711, primary: 0x36dfff, secondary: 0x9b43ff,
      rib: 0x263f5c, ribAccent: 0x2aaecb, lampPrimary: 0x3beaff, lampSecondary: 0xff4bd8,
      traces: Object.freeze([0x39eaff, 0x2d8cff, 0x8a68ff, 0xff4bd8, 0x39eaff, 0x5affc2, 0x9b78ff, 0x2d8cff])
    })
  }),
  Object.freeze({
    id: 'routing-grid',
    label: 'ROUTING GRID',
    startDistance: 1200,
    colors: Object.freeze({
      background: 0x08051b, fog: 0x100a2a, primary: 0x9b72ff, secondary: 0x277dff,
      rib: 0x3a3268, ribAccent: 0x8065d8, lampPrimary: 0x9b72ff, lampSecondary: 0x37cfff,
      traces: Object.freeze([0x9b72ff, 0x477cff, 0x43dfff, 0xd16cff, 0x8b62ff, 0x48e8d5, 0x668cff, 0xb17cff])
    })
  }),
  Object.freeze({
    id: 'traffic-exchange',
    label: 'TRAFFIC EXCHANGE',
    startDistance: 2400,
    colors: Object.freeze({
      background: 0x160907, fog: 0x24100b, primary: 0xffa34d, secondary: 0xff4d63,
      rib: 0x68402b, ribAccent: 0xff9b45, lampPrimary: 0xffb14d, lampSecondary: 0xff526c,
      traces: Object.freeze([0xffa34d, 0xff6845, 0xffd05a, 0xff526c, 0xff8c3d, 0xffc16b, 0xff6c55, 0xffdf75])
    })
  }),
  Object.freeze({
    id: 'overdrive-array',
    label: 'OVERDRIVE ARRAY',
    startDistance: 3600,
    colors: Object.freeze({
      background: 0x16051a, fog: 0x260b2c, primary: 0xff4bd8, secondary: 0xff873d,
      rib: 0x63305e, ribAccent: 0xe94bc1, lampPrimary: 0xff58d8, lampSecondary: 0xffa04a,
      traces: Object.freeze([0xff58d8, 0xff8b48, 0xe74dff, 0xff496d, 0xff77c8, 0xffc15a, 0xc15aff, 0xff7955])
    })
  }),
  Object.freeze({
    id: 'core-nexus',
    label: 'CORE NEXUS',
    startDistance: 4800,
    colors: Object.freeze({
      background: 0x031610, fog: 0x08251c, primary: 0x5affc2, secondary: 0xffd36b,
      rib: 0x245746, ribAccent: 0x58dca5, lampPrimary: 0x5affc2, lampSecondary: 0xffd36b,
      traces: Object.freeze([0x5affc2, 0x39dfff, 0xffd36b, 0x66e6a2, 0x2fbf9d, 0xe8fff1, 0xffc45e, 0x56cfff])
    })
  })
]);

const clamp01 = value => Math.max(0, Math.min(1, value));
const smoothstep = value => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const blendHex = (from, to, amount) => {
  const t = clamp01(amount);
  const channel = shift => Math.round(((from >> shift) & 255) + (((to >> shift) & 255) - ((from >> shift) & 255)) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
};

export function getSectorState(distance) {
  if (!Number.isFinite(distance) || distance < 0) {
    throw new RangeError('Sector distance must be a finite, non-negative number');
  }

  const boundedDistance = Math.min(distance, SECTOR_LENGTH * SECTORS.length);
  const sectorIndex = Math.min(SECTORS.length - 1, Math.floor(boundedDistance / SECTOR_LENGTH));
  const sector = SECTORS[sectorIndex];
  const previous = SECTORS[Math.max(0, sectorIndex - 1)];
  const withinSector = boundedDistance - sector.startDistance;
  const transitionProgress = sectorIndex === 0
    ? 1
    : smoothstep(withinSector / SECTOR_TRANSITION_DISTANCE);
  const sectorProgress = clamp01(withinSector / SECTOR_LENGTH);
  const colors = {};

  for (const key of ['background', 'fog', 'primary', 'secondary', 'rib', 'ribAccent', 'lampPrimary', 'lampSecondary']) {
    colors[key] = blendHex(previous.colors[key], sector.colors[key], transitionProgress);
  }
  colors.traces = sector.colors.traces.map((color, index) =>
    blendHex(previous.colors.traces[index], color, transitionProgress)
  );

  return {
    distance: boundedDistance,
    sector,
    sectorIndex,
    sectorProgress,
    transitionProgress,
    colors
  };
}
