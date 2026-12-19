// smoke.mjs — headless tests for Senja Courier's pure modules.
// Flies whole sorties with a simple autopilot: takeoff, ring capture,
// parcel drop, landing, plus stall, fuel, crash and scoring checks.
// Run: node smoke.mjs   (exit 0 = all pass)

import { createAircraft, stepFlight, evaluateTouchdown, touchdownDamage, insideRing, headingDegrees, knots, angleDelta, clamp } from './game/src/flight-model.js';
import { terrainHeight, runwayAt, runwayById, generateProps, generateBoats, nearestIslandName } from './game/src/world.js';
import { MISSIONS, createSortie, currentObjective, checkRingCapture, attemptParcelDrop, scoreSortie, landingQualityName } from './game/src/missions.js';

let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) { passed++; console.log(`  ok ${name}`); }
  else { failed++; console.log(`FAIL ${name} ${detail}`); }
}
function near(a, b, tolerance) { return Math.abs(a - b) <= tolerance; }

console.log('— flight model basics —');
check('heading 0 reads 000', headingDegrees(0) === 0);
check('heading PI/2 reads 090', headingDegrees(Math.PI / 2) === 90);
check('46 m/s is about 89 kt', near(knots(46), 89, 2));
check('angleDelta wraps', near(angleDelta(3.1, -3.1), 0.083, 0.01));

console.log('— takeoff roll and liftoff —');
{
  const strip = runwayById('senja');
  const plane = createAircraft({ x: strip.x, y: strip.elev, z: strip.z - 180, heading: strip.heading, fuel: 100 });
  plane.onGround = true;
  const startZ = plane.z;
  for (let i = 0; i < 60 * 14; i++) {
    stepFlight(plane, { pitchIn: plane.speed > 32 ? 0.8 : 0, rollIn: 0, throttleIn: 1 }, 1 / 60, { windX: 0, windZ: 0, gust: 0 });
    if (plane.onGround) plane.y = Math.max(0, terrainHeight(plane.x, plane.z));
    if (plane.onGround && plane.speed > 31 && plane.pitch > 0.05) plane.onGround = false;
  }
  check('throttle reaches full', plane.throttle > 0.98);
  check('plane accelerates past rotation', plane.speed > 34, `speed=${plane.speed.toFixed(1)}`);
  check('plane left the ground', !plane.onGround && plane.y > strip.elev + 8, `y=${plane.y.toFixed(1)}`);
  check('plane travelled down the strip', plane.z > startZ + 300);
  check('fuel burned during takeoff', plane.fuel < 100 && plane.fuel > 85, `fuel=${plane.fuel.toFixed(1)}`);
}

console.log('— cruise, turn and climb —');
{
  const plane = createAircraft({ x: 0, y: 300, z: 0, heading: 0, speed: 50, throttle: 0.7, fuel: 90 });
  plane.onGround = false;
  for (let i = 0; i < 60 * 6; i++) stepFlight(plane, { pitchIn: 0, rollIn: 0.8, throttleIn: 0 }, 1 / 60, { windX: 0, windZ: 0, gust: 0 });
  check('banked plane turns right', plane.heading > 0.5, `hdg=${plane.heading.toFixed(2)}`);
  check('roll follows input', plane.roll > 0.5);
  const y0 = plane.y;
  for (let i = 0; i < 60 * 5; i++) stepFlight(plane, { pitchIn: 0.9, rollIn: 0, throttleIn: 0.4 }, 1 / 60, { windX: 0, windZ: 0, gust: 0 });
  check('pitch up climbs', plane.y > y0 + 25, `dy=${(plane.y - y0).toFixed(0)}`);
  check('vertical speed positive in climb', plane.verticalSpeed > 2);
}

console.log('— stall behaviour —');
{
  const plane = createAircraft({ x: 0, y: 400, z: 0, heading: 0, speed: 20, throttle: 0, fuel: 50 });
  plane.onGround = false;
  let sawStall = false;
  for (let i = 0; i < 60 * 3; i++) {
    const events = stepFlight(plane, { pitchIn: 0.6, rollIn: 0, throttleIn: -1 }, 1 / 60, { windX: 0, windZ: 0, gust: 0 });
    if (events.includes('stall-start')) sawStall = true;
  }
  check('stall event fires when slow', sawStall);
  check('stalled plane sinks', plane.verticalSpeed < 0, `vs=${plane.verticalSpeed.toFixed(1)}`);
  check('stall shakes the airframe', plane.shake > 0.4);
  check('nose drops in stall', plane.pitch < 0.1);
}

console.log('— fuel burn and empty tank —');
{
  const thirsty = createAircraft({ x: 0, y: 300, z: 0, speed: 60, throttle: 1, fuel: 100 });
  thirsty.onGround = false;
  const sipper = createAircraft({ x: 0, y: 300, z: 0, speed: 40, throttle: 0.35, fuel: 100 });
  sipper.onGround = false;
  for (let i = 0; i < 60 * 60; i++) {
    stepFlight(thirsty, { pitchIn: 0, rollIn: 0, throttleIn: 0 }, 1 / 60, { windX: 0, windZ: 0, gust: 0 });
    stepFlight(sipper, { pitchIn: 0, rollIn: 0, throttleIn: 0 }, 1 / 60, { windX: 0, windZ: 0, gust: 0 });
  }
  check('full throttle burns much more fuel', thirsty.fuel < sipper.fuel - 18, `${thirsty.fuel.toFixed(0)} vs ${sipper.fuel.toFixed(0)}`);
  const dry = createAircraft({ x: 0, y: 300, z: 0, speed: 50, throttle: 1, fuel: 0.05 });
  dry.onGround = false;
  let sawEmpty = false;
  for (let i = 0; i < 60 * 20; i++) {
    const events = stepFlight(dry, { pitchIn: 0, rollIn: 0, throttleIn: 0 }, 1 / 60, { windX: 0, windZ: 0, gust: 0 });
    if (events.includes('fuel-empty')) sawEmpty = true;
  }
  check('fuel-empty event fires', sawEmpty && dry.fuel === 0);
  check('dry plane slows toward glide', dry.speed < 42, `speed=${dry.speed.toFixed(0)}`);
}

console.log('— touchdown verdicts —');
{
  const strip = runwayById('kecil');
  const base = { x: strip.x, y: strip.elev + 0.3, z: strip.z, heading: strip.heading, fuel: 50 };
  const gentle = createAircraft({ ...base, speed: 30, throttle: 0.2 });
  gentle.verticalSpeed = -1.2; gentle.roll = 0.04;
  check('gentle aligned arrival rolls', evaluateTouchdown(gentle, strip.elev, strip) === 'rolling');
  const stopped = createAircraft({ ...base, speed: 6, throttle: 0 });
  stopped.verticalSpeed = -0.5;
  check('slow arrival is landed', evaluateTouchdown(stopped, strip.elev, strip) === 'landed');
  const hard = createAircraft({ ...base, speed: 34, throttle: 0.2 });
  hard.verticalSpeed = -5.4;
  check('firm sink is a hard landing', evaluateTouchdown(hard, strip.elev, strip) === 'hard-landing');
  check('hard landing damages hull', touchdownDamage('hard-landing', hard) > 8);
  const slammed = createAircraft({ ...base, speed: 40, throttle: 0.4 });
  slammed.verticalSpeed = -9;
  check('slammed arrival crashes', evaluateTouchdown(slammed, strip.elev, strip) === 'crash');
  const sideways = createAircraft({ ...base, speed: 32, throttle: 0.2, heading: strip.heading + 1.4 });
  sideways.verticalSpeed = -1;
  check('crosswise arrival crashes', evaluateTouchdown(sideways, strip.elev, strip) === 'crash');
  const water = createAircraft({ x: 1200, y: 0.3, z: 1600, heading: 0, speed: 44, throttle: 0.5, fuel: 40 });
  water.verticalSpeed = -2;
  check('fast water arrival ditches', evaluateTouchdown(water, 0, null) === 'water');
  const hillside = createAircraft({ x: -2900, y: 60, z: 2900, heading: 0, speed: 50, throttle: 0.6, fuel: 40 });
  hillside.verticalSpeed = -3;
  check('hillside arrival is terrain', evaluateTouchdown(hillside, 59.7, null) === 'terrain');
  const high = createAircraft({ ...base, y: strip.elev + 90, speed: 40, throttle: 0.5 });
  check('high above strip is airborne', evaluateTouchdown(high, strip.elev, strip) === 'airborne');
  check('greased quality name', landingQualityName(1.0, 'rolling') === 'greased');
}

console.log('— world shape —');
{
  check('home strip is flat at its elevation', near(terrainHeight(-60, -140), 48, 0.01));
  check('open channel is sea', terrainHeight(1200, 1600) === 0);
  check('island hills rise', Math.max(terrainHeight(-380, 320), terrainHeight(-2900, 2900)) > 40);
  check('runwayAt finds the strip', runwayAt(2350, 3220)?.id === 'kecil');
  check('runwayAt rejects the sea', runwayAt(1200, 1600) === null);
  check('nearest island named', nearestIslandName(2400, 3300) === 'Pulau Kecil');
  const propsA = generateProps();
  const propsB = generateProps();
  check('props are deterministic', propsA.trees.length === propsB.trees.length && propsA.trees[0].x === propsB.trees[0].x);
  check('palms and houses grew', propsA.trees.length > 300 && propsA.houses.length > 30, `${propsA.trees.length} trees`);
  check('boats moored in channels', generateBoats().length >= 15);
  for (const mission of MISSIONS) {
    check(`${mission.id} rings above terrain`, mission.rings.every((r) => r.y > terrainHeight(r.x, r.z) + 40));
  }
}

console.log('— rings, parcel and scoring —');
{
  const mission = MISSIONS[1];
  const sortie = createSortie(mission);
  const plane = createAircraft({ x: mission.rings[0].x, y: mission.rings[0].y, z: mission.rings[0].z, speed: 50, fuel: 80 });
  plane.onGround = false;
  check('objective starts at ring 1', currentObjective(sortie).kind === 'ring');
  check('insideRing true at centre', insideRing(plane, mission.rings[0]));
  check('ring capture advances', checkRingCapture(plane, sortie) && sortie.ringIndex === 1);
  sortie.ringIndex = mission.rings.length;
  sortie.ringsHit = mission.rings.length;
  check('objective becomes the drop', currentObjective(sortie).kind === 'drop');
  plane.x = mission.dropZone.x; plane.z = mission.dropZone.z; plane.y = 90;
  const drop = attemptParcelDrop(plane, sortie);
  check('centred low drop scores well', drop.score > 380, `score=${drop.score}`);
  check('second drop refused', attemptParcelDrop(plane, sortie) === null);
  check('objective becomes landing', currentObjective(sortie).kind === 'land');
  sortie.outcome = 'delivered';
  sortie.landingQuality = 'greased';
  sortie.elapsed = 170;
  plane.fuel = 40; plane.hull = 100;
  const score = scoreSortie(sortie, plane);
  check('delivered score is strong', score > 1500, `score=${score}`);
  check('stars awarded', sortie.stars >= 2);
  const wide = createSortie(mission);
  const farPlane = createAircraft({ x: 0, y: 600, z: 0, speed: 50, fuel: 50 });
  check('wild drop scores zero', attemptParcelDrop(farPlane, wide).score === 0);
}

console.log('— autopilot flies Mission 1 end to end —');
{
  const mission = MISSIONS[0];
  const sortie = createSortie(mission);
  const strip = runwayById(mission.startRunway);
  const plane = createAircraft({
    x: strip.x - Math.sin(strip.heading) * (strip.length / 2 - 46),
    y: strip.elev,
    z: strip.z - Math.cos(strip.heading) * (strip.length / 2 - 46),
    heading: strip.heading, fuel: mission.fuel,
  });
  plane.onGround = true;
  let landed = false;
  let crashed = false;
  let approachFixDone = false;
  for (let tick = 0; tick < 60 * 280 && !landed && !crashed; tick++) {
    sortie.elapsed += 1 / 60;
    const target = currentObjective(sortie);
    // On final, aim at a point on the extended centreline so the arrival
    // is aligned with the strip, then at the threshold itself.
    let aimX = target.x;
    let aimZ = target.z;
    if (target.kind === 'land') {
      const dest = runwayById(mission.landRunway);
      // First join the extended centreline at an approach fix 1.6 km out,
      // then fly the final to the threshold already aligned with the strip.
      const fixX = dest.x - Math.sin(dest.heading) * 1600;
      const fixZ = dest.z - Math.cos(dest.heading) * 1600;
      const aligned = Math.abs(angleDelta(plane.heading, dest.heading)) < 0.45;
      if (!approachFixDone && aligned && Math.hypot(fixX - plane.x, fixZ - plane.z) < 700) approachFixDone = true;
      if (!approachFixDone) { aimX = fixX; aimZ = fixZ; }
      else {
        // Steer for a point on the centreline ahead of the plane, so
        // crosswind drift is corrected instead of chased in circles.
        const fx = Math.sin(dest.heading);
        const fz = Math.cos(dest.heading);
        const along = (plane.x - dest.x) * fx + (plane.z - dest.z) * fz;
        if (along > dest.length * 0.55 && plane.y > dest.elev + 13) {
          approachFixDone = false; // overshot: go around and rejoin
          aimX = fixX; aimZ = fixZ;
        } else {
          const aimAlong = Math.min(along + 520, dest.length * 0.25);
          aimX = dest.x + fx * aimAlong;
          aimZ = dest.z + fz * aimAlong;
        }
      }
    }
    const bearing = Math.atan2(aimX - plane.x, aimZ - plane.z);
    const turn = clamp(angleDelta(plane.heading, bearing) * (target.kind === 'land' ? 2.7 : 1.6), -1, 1);
    let pitchIn = 0;
    let throttleIn = 0;
    if (plane.onGround) {
      const finalRollout = target.kind === 'land' && sortie.elapsed > 30;
      throttleIn = finalRollout ? -1 : 1;
      pitchIn = !finalRollout && plane.speed > 33 ? 0.85 : 0;
    } else if (target.kind === 'land') {
      const dist = Math.hypot(target.x - plane.x, target.z - plane.z);
      const destStrip = runwayById(mission.landRunway);
      const alongTrack = (plane.x - destStrip.x) * Math.sin(destStrip.heading)
        + (plane.z - destStrip.z) * Math.cos(destStrip.heading);
      const remaining = Math.max(0, -alongTrack);
      const glideY = destStrip.elev + (approachFixDone ? clamp(remaining * 0.10, 0, 150) : 150);
      const desiredVs = clamp((glideY - plane.y) * 0.26, -6.0, 3.5);
      pitchIn = clamp((desiredVs / Math.max(plane.speed, 20)) / 0.42, -0.85, 0.8);
      const targetSpeed = approachFixDone ? 32 : 42;
      throttleIn = plane.speed > targetSpeed + 2 ? -1 : plane.speed < targetSpeed - 2 ? 0.6 : 0;
      if (approachFixDone && dist < 650 && plane.speed > 29) throttleIn = -1; // idle on short final
      if (dist < 190) pitchIn = clamp(pitchIn, -0.3, 0.5); // flare
    } else {
      pitchIn = clamp((target.y - plane.y) / 70, -0.8, 0.8);
      throttleIn = plane.speed < 56 ? 0.8 : plane.speed > 64 ? -0.6 : 0;
    }
    const rollCap = target.kind === 'land' && approachFixDone ? 0.8 : 1;
    stepFlight(plane, { pitchIn, rollIn: plane.onGround ? 0 : clamp(turn, -rollCap, rollCap), throttleIn }, 1 / 60,
      { windX: mission.wind.x, windZ: mission.wind.z, gust: 0 });
    const ground = Math.max(0, terrainHeight(plane.x, plane.z));
    if (plane.onGround) {
      plane.y = ground;
      if (plane.speed > 31 && plane.pitch > 0.05) plane.onGround = false;
      const onStrip = runwayAt(plane.x, plane.z);
      const destStrip = runwayById(mission.landRunway);
      const nearDest = Math.hypot(plane.x - destStrip.x, plane.z - destStrip.z) < 620;
      if (plane.speed < 3 && (onStrip?.id === mission.landRunway || nearDest) && sortie.ringIndex >= mission.rings.length && sortie.elapsed > 30) landed = true;
    } else if (plane.y <= ground + 0.6 && plane.verticalSpeed <= 1.5) {
      const verdict = evaluateTouchdown(plane, ground, runwayAt(plane.x, plane.z));
      console.log(`  touchdown ${verdict} at t=${sortie.elapsed.toFixed(0)}s pos=(${plane.x.toFixed(0)},${plane.y.toFixed(0)},${plane.z.toFixed(0)}) hdg=${plane.heading.toFixed(2)} spd=${plane.speed.toFixed(0)} vs=${plane.verticalSpeed.toFixed(1)} roll=${plane.roll.toFixed(2)}`);
      if (verdict === 'crash' || verdict === 'water' || verdict === 'terrain') crashed = true;
      else {
        plane.y = ground;
        plane.onGround = true;
        sortie.landingQuality = landingQualityName(-plane.verticalSpeed, verdict);
        plane.hull -= touchdownDamage(verdict, plane);
      }
    }
    checkRingCapture(plane, sortie);
  }
  check('autopilot threaded every ring', sortie.ringsHit === mission.rings.length, `rings=${sortie.ringsHit}`);
  check('autopilot landed at Kecil', landed && !crashed, `landed=${landed} crashed=${crashed} t=${sortie.elapsed.toFixed(0)}s fuel=${plane.fuel.toFixed(0)}`);
  check('autopilot kept fuel in reserve', plane.fuel > 12, `fuel=${plane.fuel.toFixed(0)}`);
  sortie.outcome = landed ? 'delivered' : 'crashed';
  const score = scoreSortie(sortie, plane);
  check('mission 1 score earns stars', score > 1100 && sortie.stars >= 2, `score=${score} stars=${sortie.stars}`);
}

console.log('— restart state is clean —');
{
  const sortie = createSortie(MISSIONS[2]);
  check('fresh sortie has no progress', sortie.ringIndex === 0 && !sortie.finished && sortie.score === 0);
  check('three missions with distinct goals',
    MISSIONS.length === 3 &&
    MISSIONS[0].dropZone === null &&
    MISSIONS[1].dropZone !== null &&
    MISSIONS[2].gust > MISSIONS[1].gust &&
    MISSIONS[2].dusk > MISSIONS[0].dusk);
}

console.log(`\nsmoke: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
