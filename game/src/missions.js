// missions.js — the evening post round: three sorties, objectives, scoring.
// Pure data and rules (no DOM), so smoke.mjs can fly whole missions headless.

import { runwayById } from './world.js';
import { insideRing, distance2D } from './flight-model.js';

// Each mission: take off, thread the wind rings in order, maybe drop a parcel,
// then land on the named strip before the light (and the fuel) runs out.
export const MISSIONS = [
  {
    id: 'first-post',
    title: 'Mission 1 · First Post',
    brief: 'Letters for Pulau Kecil. Thread 4 wind rings over the channel, then land on Kecil Strip.',
    cargo: 'a sack of letters',
    startRunway: 'senja',
    landRunway: 'kecil',
    fuel: 100,
    timeLimit: 300,
    wind: { x: 1.5, z: -0.5 },
    gust: 0,
    dusk: 0.35,
    rings: [
      { x: 520, y: 265, z: 900, r: 85 },
      { x: 1150, y: 315, z: 1750, r: 85 },
      { x: 1800, y: 285, z: 2500, r: 80 },
      { x: 2280, y: 230, z: 3050, r: 75 },
    ],
    dropZone: null,
    parScore: 1650,
  },
  {
    id: 'medicine-drop',
    title: 'Mission 2 · Medicine Drop',
    brief: 'Clinic supplies for Pulau Tidur. 3 rings, drop the parcel low over the harbour cross, land on the short Tidur Strip. Crosswind from the east.',
    cargo: 'a crate of medicine',
    startRunway: 'kecil',
    landRunway: 'tidur',
    fuel: 88,
    timeLimit: 300,
    wind: { x: -5.5, z: 1.0 },
    gust: 0.25,
    dusk: 0.55,
    rings: [
      { x: 3200, y: 295, z: 2750, r: 78 },
      { x: 3950, y: 255, z: 2050, r: 72 },
      { x: 4350, y: 215, z: 1400, r: 68 },
    ],
    dropZone: { x: 4150, z: 1080, r: 130, maxHeight: 190 },
    parScore: 1750,
  },
  {
    id: 'night-rescue',
    title: 'Mission 3 · Lantern Rescue',
    brief: 'A fishing crew waits on Karang Jauh. Follow 5 lantern rings through gusty dusk, pick up the signal flare drop, and bring her home to Lampu Field on fumes.',
    cargo: 'a rescue flare kit',
    startRunway: 'tidur',
    landRunway: 'lampu',
    fuel: 78,
    timeLimit: 360,
    wind: { x: 3.5, z: -3.0 },
    gust: 0.65,
    dusk: 0.85,
    rings: [
      { x: 3300, y: 340, z: 2200, r: 74 },
      { x: 2100, y: 395, z: 3600, r: 70 },
      { x: 500, y: 425, z: 5000, r: 66 },
      { x: -900, y: 365, z: 6300, r: 62 },
      { x: 200, y: 300, z: 6450, r: 62 },
    ],
    dropZone: { x: -1500, z: 7000, r: 150, maxHeight: 230 },
    parScore: 2100,
  },
];

export function missionByIndex(index) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, index))];
}

// Runtime state for one attempt at a mission.
export function createSortie(mission) {
  return {
    mission,
    ringIndex: 0,
    ringsHit: 0,
    parcelDropped: false,
    parcelScore: 0,
    elapsed: 0,
    finished: false,
    outcome: null,        // 'delivered' | 'crashed' | 'ditched' | 'out-of-fuel' | 'time'
    landingQuality: null, // 'greased' | 'firm' | 'hard'
    score: 0,
    stars: 0,
    message: '',
    messageTimer: 0,
  };
}

// The current objective as a point to fly to, for the HUD arrow and minimap.
export function currentObjective(sortie) {
  const { mission } = sortie;
  if (sortie.ringIndex < mission.rings.length) {
    const ring = mission.rings[sortie.ringIndex];
    return { kind: 'ring', x: ring.x, y: ring.y, z: ring.z, label: `Wind ring ${sortie.ringIndex + 1}/${mission.rings.length}` };
  }
  if (mission.dropZone && !sortie.parcelDropped) {
    return { kind: 'drop', x: mission.dropZone.x, y: mission.dropZone.maxHeight - 30, z: mission.dropZone.z, label: 'Drop the parcel (Space, low)' };
  }
  const strip = runwayById(mission.landRunway);
  return { kind: 'land', x: strip.x, y: strip.elev, z: strip.z, label: `Land at ${strip.name}` };
}

export function objectiveDistance(plane, sortie) {
  const target = currentObjective(sortie);
  return distance2D(plane.x, plane.z, target.x, target.z);
}

// Check ring capture for this frame. Returns true when a ring was threaded.
export function checkRingCapture(plane, sortie) {
  const ring = sortie.mission.rings[sortie.ringIndex];
  if (!ring) return false;
  if (insideRing(plane, ring)) {
    sortie.ringIndex += 1;
    sortie.ringsHit += 1;
    return true;
  }
  return false;
}

// Attempt a parcel drop. Accuracy is judged on distance to the harbour cross
// and height above it: low and centred earns the full bonus.
export function attemptParcelDrop(plane, sortie) {
  const zone = sortie.mission.dropZone;
  if (!zone || sortie.parcelDropped) return null;
  const dist = distance2D(plane.x, plane.z, zone.x, zone.z);
  const height = plane.y;
  sortie.parcelDropped = true;
  if (dist > zone.r * 2.2 || height > zone.maxHeight + 160) {
    sortie.parcelScore = 0;
    return { score: 0, verdict: 'The parcel splashed wide of the harbour.' };
  }
  const centre = Math.max(0, 1 - dist / (zone.r * 1.6));
  const low = Math.max(0, 1 - Math.max(0, height - 60) / 220);
  sortie.parcelScore = Math.round(150 + 350 * centre * (0.45 + 0.55 * low));
  return {
    score: sortie.parcelScore,
    verdict: sortie.parcelScore > 380 ? 'Parcel right on the harbour cross!' : 'Parcel away — close enough for the boat crew.',
  };
}

export function landingQualityName(sinkRate, verdict) {
  if (verdict === 'hard-landing') return 'hard';
  if (sinkRate < 1.6) return 'greased';
  if (sinkRate < 3.2) return 'firm';
  return 'hard';
}

// Final score for a delivered sortie: rings, parcel, landing, fuel and time.
export function scoreSortie(sortie, plane) {
  const mission = sortie.mission;
  let score = sortie.ringsHit * 250 + sortie.parcelScore;
  if (sortie.outcome === 'delivered') {
    score += sortie.landingQuality === 'greased' ? 500 : sortie.landingQuality === 'firm' ? 350 : 180;
    score += Math.round(plane.fuel * 4);
    score += Math.max(0, Math.round((mission.timeLimit - sortie.elapsed) * 1.2));
    score += Math.round(plane.hull * 1.5);
  }
  sortie.score = score;
  sortie.stars = score >= mission.parScore ? 3 : score >= mission.parScore * 0.72 ? 2 : score > 0 ? 1 : 0;
  return score;
}

export function outcomeHeadline(sortie) {
  switch (sortie.outcome) {
    case 'delivered': return 'Post delivered!';
    case 'crashed': return 'That arrival bent the aeroplane.';
    case 'ditched': return 'Down in the channel.';
    case 'out-of-fuel': return 'The tank ran dry over the water.';
    case 'time': return 'Night fell before the round was done.';
    default: return 'Sortie over.';
  }
}
