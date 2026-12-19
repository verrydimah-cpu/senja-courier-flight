// world.js — the Senja archipelago: islands, terrain height, runways, props.
// Deterministic: the same seed always grows the same palms and harbour lights,
// so screenshots and smoke tests see the identical world every run.

export const SEA_LEVEL = 0;

// Islands of the evening post route. x east, z north, metres from home field.
export const ISLANDS = [
  { name: 'Pulau Senja', x: 0, z: 0, r: 780, h: 185, seed: 11, town: 26 },
  { name: 'Pulau Kecil', x: 2350, z: 3300, r: 540, h: 122, seed: 23, town: 12 },
  { name: 'Batu Layar', x: -2900, z: 2900, r: 620, h: 288, seed: 37, town: 6 },
  { name: 'Pulau Lampu', x: 1500, z: 6400, r: 700, h: 158, seed: 41, town: 20 },
  { name: 'Karang Jauh', x: -1700, z: 7200, r: 480, h: 226, seed: 53, town: 4 },
  { name: 'Pulau Tidur', x: 4300, z: 900, r: 560, h: 112, seed: 67, town: 10 },
  { name: 'Bukit Ombak', x: -4400, z: -600, r: 660, h: 254, seed: 71, town: 8 },
  { name: 'Pulau Kecil Selatan', x: 900, z: -3300, r: 430, h: 88, seed: 83, town: 6 },
];

// Airstrips: short island strips, some of them very short indeed.
export const RUNWAYS = [
  { id: 'senja', name: 'Senja Field', island: 'Pulau Senja', x: -60, z: -140, heading: 0.12, length: 560, width: 36, elev: 48 },
  { id: 'kecil', name: 'Kecil Strip', island: 'Pulau Kecil', x: 2350, z: 3220, heading: -0.35, length: 420, width: 34, elev: 38 },
  { id: 'lampu', name: 'Lampu Field', island: 'Pulau Lampu', x: 1500, z: 6280, heading: 0.5, length: 470, width: 34, elev: 44 },
  { id: 'tidur', name: 'Tidur Strip', island: 'Pulau Tidur', x: 4300, z: 860, heading: 1.1, length: 350, width: 32, elev: 32 },
  { id: 'layar', name: 'Layar Shelf', island: 'Batu Layar', x: -2900, z: 2840, heading: -0.9, length: 380, width: 32, elev: 84 },
];

export function runwayById(id) {
  return RUNWAYS.find((r) => r.id === id);
}

// Small deterministic PRNG (mulberry32) so props never shuffle between runs.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Height of the land at a point, before runway flattening.
// Each island is a smooth dome with ridged noise, a sandy rim near sea level,
// and a flattened shoulder where its town and strip sit.
export function islandHeight(island, x, z) {
  const dx = x - island.x;
  const dz = z - island.z;
  const d = Math.hypot(dx, dz);
  if (d > island.r * 1.25) return SEA_LEVEL;
  const t = d / island.r;                       // 0 centre, 1 shoreline
  const dome = Math.pow(Math.max(0, 1 - t * t), 0.88);
  const ridge =
    Math.sin(dx * 0.004 + island.seed) * Math.cos(dz * 0.0034 - island.seed * 0.7) * 0.16 +
    Math.sin((dx + dz) * 0.0016 + island.seed * 2.1) * 0.10;
  const shoulder = 0.74 + 0.26 * smoothstep(0.15, 0.75, t);
  let h = island.h * dome * shoulder + island.h * ridge * dome;
  if (t > 0.86) h = Math.min(h, (1 - t) * 90);   // beach taper into the sea
  return Math.max(SEA_LEVEL, h);
}

// Distance from a point to a runway rectangle, plus along/across coordinates.
// along: metres from the threshold end along the heading; across: signed offset.
export function runwayFrame(runway, x, z) {
  const dx = x - runway.x;
  const dz = z - runway.z;
  const fx = Math.sin(runway.heading);
  const fz = Math.cos(runway.heading);
  const rx = fz;
  const rz = -fx;
  const along = dx * fx + dz * fz + runway.length / 2;
  const across = dx * rx + dz * rz;
  const overAlong = Math.max(0, -along, along - runway.length);
  const overAcross = Math.max(0, Math.abs(across) - runway.width / 2);
  return { along, across, outside: Math.hypot(overAlong, overAcross) };
}

// The runway whose paved surface contains the point, or null.
export function runwayAt(x, z) {
  for (const runway of RUNWAYS) {
    const frame = runwayFrame(runway, x, z);
    if (frame.outside === 0) return runway;
  }
  return null;
}

// Full terrain height: island domes, flattened hard at each airstrip so a
// landing roll is honest, with a graded apron blending back to the hillside.
export function terrainHeight(x, z) {
  let h = SEA_LEVEL;
  for (const island of ISLANDS) {
    const ih = islandHeight(island, x, z);
    if (ih > h) h = ih;
  }
  for (const runway of RUNWAYS) {
    const frame = runwayFrame(runway, x, z);
    if (frame.outside < 150) {
      const blend = smoothstep(0, 150, frame.outside);
      h = runway.elev * (1 - blend) + h * blend;
      if (frame.outside === 0) return runway.elev;
    }
  }
  return h;
}

export function isOverWater(x, z) {
  return terrainHeight(x, z) <= 0.4;
}

export function nearestIslandName(x, z) {
  let best = null;
  let bestDist = Infinity;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, z - island.z) - island.r;
    if (d < bestDist) { bestDist = d; best = island; }
  }
  return best ? best.name : 'open sea';
}

// Palms, harbour houses and lamps, grown once from island seeds.
// Kept off the strips and out of the surf; heights sampled from the terrain.
export function generateProps() {
  const trees = [];
  const houses = [];
  const lamps = [];
  for (const island of ISLANDS) {
    const rand = seededRandom(island.seed * 7919);
    const treeTarget = Math.round(island.r * 0.34);
    let placed = 0;
    let guard = 0;
    while (placed < treeTarget && guard++ < treeTarget * 14) {
      const angle = rand() * Math.PI * 2;
      const dist = Math.sqrt(rand()) * island.r * 0.94;
      const x = island.x + Math.cos(angle) * dist;
      const z = island.z + Math.sin(angle) * dist;
      const h = terrainHeight(x, z);
      if (h < 2.5 || h > island.h * 0.92) continue;
      if (runwayAt(x, z)) continue;
      trees.push({ x, z, y: h, scale: 0.75 + rand() * 0.8, lean: (rand() - 0.5) * 0.35, tone: rand() });
      placed++;
    }
    for (let i = 0; i < island.town; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = island.r * (0.42 + rand() * 0.4);
      const x = island.x + Math.cos(angle) * dist;
      const z = island.z + Math.sin(angle) * dist;
      const h = terrainHeight(x, z);
      if (h < 3 || runwayAt(x, z)) continue;
      houses.push({
        x, z, y: h, w: 14 + rand() * 16, d: 12 + rand() * 12,
        height: 7 + rand() * 9, rot: rand() * Math.PI, warm: rand(),
      });
      lamps.push({ x: x + 9, z: z + 6, y: h + 5, phase: rand() * Math.PI * 2 });
    }
  }
  // Strip edge lights: a dotted line of amber lamps down both sides.
  for (const runway of RUNWAYS) {
    const fx = Math.sin(runway.heading);
    const fz = Math.cos(runway.heading);
    const rx = fz;
    const rz = -fx;
    const steps = Math.floor(runway.length / 55);
    for (let i = 0; i <= steps; i++) {
      const along = -runway.length / 2 + (i / steps) * runway.length;
      for (const side of [-1, 1]) {
        lamps.push({
          x: runway.x + fx * along + rx * side * (runway.width / 2 + 4),
          z: runway.z + fz * along + rz * side * (runway.width / 2 + 4),
          y: runway.elev + 1.2,
          phase: i * 0.4,
          strip: true,
        });
      }
    }
  }
  return { trees, houses, lamps };
}

// Moored boats with riding lights, scattered in the channels for scale.
export function generateBoats() {
  const rand = seededRandom(4242);
  const boats = [];
  let guard = 0;
  while (boats.length < 26 && guard++ < 600) {
    const x = -5200 + rand() * 10400;
    const z = -4200 + rand() * 12400;
    if (!isOverWater(x, z)) continue;
    boats.push({ x, z, rot: rand() * Math.PI * 2, scale: 0.8 + rand() * 1.5, phase: rand() * 9 });
  }
  return boats;
}
