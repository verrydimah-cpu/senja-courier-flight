// main.js — Senja Courier game loop and state machine.
// Briefing -> flying the post round -> debrief, across three dusk sorties.
// Rendering lives in terrain/aircraft/hud; physics in flight-model.

import { createAircraft, stepFlight, evaluateTouchdown, touchdownDamage, clamp } from './flight-model.js';
import { terrainHeight, runwayAt, runwayById, generateProps, generateBoats, isOverWater } from './world.js';
import { MISSIONS, missionByIndex, createSortie, checkRingCapture, attemptParcelDrop, landingQualityName, scoreSortie } from './missions.js';
import { createCamera, drawSky, drawSea, drawIslands, drawRunway, drawTrees, drawHouses, drawLampsAndBoats, drawRing, drawDropZone, drawPlaneShadow, RUNWAYS, VIEW_W, VIEW_H } from './terrain.js';
import { drawCourierPlane } from './aircraft.js';
import { drawTopBar, drawCompass, drawObjective, drawInstrumentPanel, drawMinimap, drawToast, drawBriefing, drawDebrief } from './hud.js';
import { PilotInput } from './input.js';
import { CourierAudio } from './audio.js';
import { poseForShot, shotNameFromUrl } from './shots.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const input = new PilotInput(canvas);
const audio = new CourierAudio();
const props = generateProps();
const boats = generateBoats();

const game = {
  screen: 'briefing',          // 'briefing' | 'flying' | 'debrief'
  paused: false,
  missionIndex: 0,
  plane: null,
  sortie: null,
  time: 0,
  toast: '',
  toastTimer: 0,
  particles: [],
  fallingParcel: null,
  bestStars: [0, 0, 0],
  stallWarnTimer: 0,
  fuelWarned: false,
  shotMode: false,
};

// Park the plane at the threshold of a mission's start strip, engine off.
function parkAtStrip(mission) {
  const strip = runwayById(mission.startRunway);
  const back = strip.length / 2 - 46;
  const plane = createAircraft({
    x: strip.x - Math.sin(strip.heading) * back,
    y: strip.elev,
    z: strip.z - Math.cos(strip.heading) * back,
    heading: strip.heading,
    speed: 0,
    throttle: 0,
    fuel: mission.fuel,
  });
  plane.onGround = true;
  return plane;
}

function startMission(index, screen = 'briefing') {
  game.missionIndex = clamp(index, 0, MISSIONS.length - 1);
  const mission = missionByIndex(game.missionIndex);
  game.plane = parkAtStrip(mission);
  game.sortie = createSortie(mission);
  game.screen = screen;
  game.paused = false;
  game.particles = [];
  game.fallingParcel = null;
  game.fuelWarned = false;
  game.toast = '';
  game.toastTimer = 0;
}

function showToast(text, seconds = 2.6) {
  game.toast = text;
  game.toastTimer = seconds;
}

// Particle bursts: ring confetti, landing dust, spray, damage smoke.
function spawnParticles(x, y, z, count, colour, spread, life, gravity = -3) {
  for (let i = 0; i < count; i++) {
    game.particles.push({
      x, y, z,
      vx: (Math.random() - 0.5) * spread,
      vy: Math.random() * spread * 0.5,
      vz: (Math.random() - 0.5) * spread,
      life: life * (0.6 + Math.random() * 0.7),
      age: 0,
      colour,
      gravity,
      size: 2 + Math.random() * 3.4,
    });
  }
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy += p.gravity * dt;
  }
  game.particles = game.particles.filter((p) => p.age < p.life);
}

function drawParticles(cam) {
  for (const p of game.particles) {
    const s = cam.project(p.x, p.y, p.z);
    if (!s) continue;
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life) * 0.85;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1.2, p.size * s.scale * 2.2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The parcel tumbling toward the harbour after a drop.
function updateFallingParcel(dt) {
  const parcel = game.fallingParcel;
  if (!parcel) return;
  parcel.vy -= 9.81 * dt;
  parcel.x += parcel.vx * dt;
  parcel.y += parcel.vy * dt;
  parcel.z += parcel.vz * dt;
  parcel.spin += dt * 5;
  const ground = Math.max(0, terrainHeight(parcel.x, parcel.z));
  if (parcel.y <= ground + 1) {
    spawnParticles(parcel.x, ground + 3, parcel.z, 16, '#ffd166', 9, 0.9);
    audio.parcelLanded(game.sortie.parcelScore > 200);
    game.fallingParcel = null;
  }
}

function drawFallingParcel(cam) {
  const parcel = game.fallingParcel;
  if (!parcel) return;
  const s = cam.project(parcel.x, parcel.y, parcel.z);
  if (!s) return;
  const size = Math.max(5, 26 * s.scale);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(parcel.spin);
  ctx.fillStyle = '#b07a45';
  ctx.fillRect(-size / 2, -size / 2, size, size * 0.8);
  ctx.strokeStyle = '#6e4525';
  ctx.lineWidth = 2;
  ctx.strokeRect(-size / 2, -size / 2, size, size * 0.8);
  ctx.restore();
  // Little parachute canopy above the crate.
  ctx.fillStyle = 'rgba(246,234,210,0.92)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - size * 0.95, size * 0.85, size * 0.34, 0, Math.PI, Math.PI * 2);
  ctx.fill();
}

function finishSortie(outcome, message) {
  const { sortie, plane } = game;
  if (sortie.finished) return;
  sortie.finished = true;
  sortie.outcome = outcome;
  sortie.message = message;
  scoreSortie(sortie, plane);
  if (outcome === 'delivered') {
    game.bestStars[game.missionIndex] = Math.max(game.bestStars[game.missionIndex], sortie.stars);
    audio.missionFanfare(sortie.stars);
  }
  game.screen = 'debrief';
}

// Ground contact logic: liftoff, touchdown verdicts, mission completion.
function handleGroundContact(dt) {
  const { plane, sortie } = game;
  const ground = Math.max(0, terrainHeight(plane.x, plane.z));
  const strip = runwayAt(plane.x, plane.z);

  if (plane.onGround) {
    plane.y = ground;
    plane.verticalSpeed = 0;
    if (plane.speed > 31 && plane.pitch > 0.05) {
      plane.onGround = false;
      showToast('Airborne — the post round begins!');
    }
    // Rolled to a stop on the destination with the round complete?
    if (plane.speed < 3 && strip && strip.id === sortie.mission.landRunway) {
      const ringsDone = sortie.ringIndex >= sortie.mission.rings.length;
      const parcelDone = !sortie.mission.dropZone || sortie.parcelDropped;
      if (ringsDone && parcelDone && sortie.elapsed > 20) {
        finishSortie('delivered', '');
      }
    }
    return;
  }

  if (plane.y > ground + 0.6) return;
  if (plane.verticalSpeed > 1.5) return; // climbing away after rotation, not a touchdown

  const verdict = evaluateTouchdown(plane, ground, strip);
  const sink = -plane.verticalSpeed;
  if (verdict === 'crash' || verdict === 'water' || verdict === 'terrain') {
    plane.hull = Math.max(0, plane.hull - touchdownDamage(verdict, plane));
    plane.y = ground;
    plane.speed = 0;
    plane.onGround = true;
    spawnParticles(plane.x, ground + 4, plane.z, 46, verdict === 'water' ? '#bfe6f2' : '#f2762e', 16, 1.4);
    audio.crashBurst();
    finishSortie(verdict === 'water' ? 'ditched' : 'crashed',
      verdict === 'water' ? 'Too fast for the water — she nosed over.' : 'The strip was not where the wheels arrived.');
    return;
  }

  // A survivable arrival: settle onto the surface and roll out.
  const damage = touchdownDamage(verdict, plane);
  if (damage > 0) {
    plane.hull = Math.max(0, plane.hull - damage);
    showToast(`Hard landing! Hull ${Math.round(plane.hull)}%`);
    audio.touchdownThud(true);
  } else if (strip) {
    sortie.landingQuality = landingQualityName(sink, verdict);
    if (strip.id === sortie.mission.landRunway && sortie.ringIndex >= sortie.mission.rings.length) {
      showToast(`${sortie.landingQuality === 'greased' ? 'Greased it on' : 'Touchdown'} at ${strip.name} — roll to a stop.`);
    } else if (strip.id !== sortie.mission.landRunway) {
      showToast(`Down at ${strip.name} — wrong strip for this post. Take off again.`);
    }
    audio.touchdownThud(false);
  }
  spawnParticles(plane.x, ground + 2, plane.z, 20, '#e9d8b8', 8, 0.8);
  plane.y = ground;
  plane.onGround = true;
  plane.pitch = Math.max(0, plane.pitch * 0.3);
  void dt;
}

function updateFlying(dt) {
  const { plane, sortie } = game;
  const mission = sortie.mission;
  sortie.elapsed += dt;

  const controls = input.flightControls();
  const gustAmount = mission.gust * (0.5 + 0.5 * Math.sin(game.time * 1.7));
  const env = {
    windX: mission.wind.x + Math.sin(game.time * 0.9) * mission.gust * 3,
    windZ: mission.wind.z + Math.cos(game.time * 1.3) * mission.gust * 3,
    gust: gustAmount,
  };
  const events = stepFlight(plane, controls, dt, env);
  for (const event of events) {
    if (event === 'stall-start') { showToast('STALL — nose down, add power!'); audio.stallWarning(); }
    if (event === 'fuel-empty') { showToast('Tank dry — glide for a strip!'); audio.fuelWarning(); }
  }
  if (plane.fuel < 22 && plane.fuel > 0 && !game.fuelWarned) {
    game.fuelWarned = true;
    showToast('Fuel low — the light and the tank are both going.');
    audio.fuelWarning();
  }

  handleGroundContact(dt);
  if (game.screen !== 'flying') return;

  // Wind rings, in order.
  if (checkRingCapture(plane, sortie)) {
    const ring = mission.rings[sortie.ringIndex - 1];
    spawnParticles(ring.x, ring.y, ring.z, 34, '#ffd166', 13, 1.1, -1.5);
    audio.ringChime(sortie.ringsHit);
    showToast(sortie.ringIndex >= mission.rings.length
      ? 'Last ring threaded! +250'
      : `Ring ${sortie.ringIndex} threaded! +250`);
  }

  // Parcel drop.
  if (input.consumePress(' ') && mission.dropZone && !sortie.parcelDropped && !plane.onGround) {
    const result = attemptParcelDrop(plane, sortie);
    if (result) {
      game.fallingParcel = {
        x: plane.x, y: plane.y - 4, z: plane.z,
        vx: Math.sin(plane.heading) * plane.speed * 0.55,
        vy: -2,
        vz: Math.cos(plane.heading) * plane.speed * 0.55,
        spin: 0,
      };
      audio.parcelDrop();
      showToast(result.verdict);
    }
  }

  // Ambient particles: spray low over water, smoke when hurt, exhaust puffs.
  if (!plane.onGround && plane.y < 26 && isOverWater(plane.x, plane.z) && plane.speed > 30) {
    spawnParticles(plane.x, 2, plane.z, 2, '#cfeef8', 7, 0.7, -6);
  }
  if (plane.hull < 55 && !plane.onGround && Math.random() < 0.5) {
    spawnParticles(plane.x, plane.y + 2, plane.z, 1, 'rgba(70,64,84,0.9)', 2.5, 1.3, 2);
  }
  if (plane.throttle > 0.65 && Math.random() < 0.35) {
    spawnParticles(plane.x - Math.sin(plane.heading) * 8, plane.y - 1, plane.z - Math.cos(plane.heading) * 8, 1, 'rgba(240,230,215,0.8)', 2, 0.6, 1);
  }

  // Sortie endings that are not a landing.
  if (sortie.elapsed > mission.timeLimit) {
    finishSortie('time', 'The lamps came on and the round was called off.');
  } else if (plane.fuel <= 0 && plane.onGround && plane.speed < 3 && !sortie.finished) {
    finishSortie('out-of-fuel', 'She rolled to a stop with the tank dry.');
  } else if (plane.hull <= 0) {
    finishSortie('crashed', 'The airframe gave up.');
  }
}

function render() {
  const { plane, sortie } = game;
  const mission = sortie.mission;
  const cam = createCamera(plane, game.time);

  drawSky(ctx, cam, mission.dusk, game.time);
  drawSea(ctx, cam, plane, mission.dusk, game.time);
  drawIslands(ctx, cam, plane, mission.dusk);
  for (const runway of RUNWAYS) {
    drawRunway(ctx, cam, runway, game.time, runway.id === mission.landRunway);
  }
  drawTrees(ctx, cam, props.trees, plane);
  drawHouses(ctx, cam, props.houses, plane, mission.dusk);
  drawLampsAndBoats(ctx, cam, props.lamps, boats, plane, game.time);

  if (mission.dropZone && !sortie.parcelDropped && sortie.ringIndex >= mission.rings.length) {
    drawDropZone(ctx, cam, mission.dropZone, game.time);
  }
  // Rings far to near so the next gate glows on top.
  const ringOrder = mission.rings
    .map((ring, i) => ({ ring, i, dist: Math.hypot(ring.x - plane.x, ring.z - plane.z) }))
    .sort((a, b) => b.dist - a.dist);
  for (const { ring, i } of ringOrder) {
    if (i < sortie.ringIndex) continue; // threaded rings fade from the route
    const state = i < sortie.ringIndex ? 'done' : i === sortie.ringIndex ? 'next' : 'future';
    drawRing(ctx, cam, ring, state, game.time);
  }

  drawPlaneShadow(ctx, cam, plane);
  drawFallingParcel(cam);
  drawParticles(cam);
  drawCourierPlane(ctx, plane, game.time);

  // Vignette to seat the scene.
  const vignette = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vignette.addColorStop(0, 'rgba(10,6,30,0)');
  vignette.addColorStop(1, 'rgba(10,6,30,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (game.screen === 'briefing') {
    drawTopBar(ctx, plane, sortie);
    drawInstrumentPanel(ctx, plane, sortie, game.time);
    drawBriefing(ctx, mission, game.missionIndex, MISSIONS.length, game.bestStars);
  } else if (game.screen === 'flying') {
    drawTopBar(ctx, plane, sortie);
    drawCompass(ctx, plane, sortie);
    drawObjective(ctx, plane, sortie, game.time);
    drawMinimap(ctx, plane, sortie);
    drawInstrumentPanel(ctx, plane, sortie, game.time);
    drawToast(ctx, game.toast, game.toastTimer);
    if (game.paused) {
      ctx.fillStyle = 'rgba(12,9,34,0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#f8ecd4';
      ctx.font = 'bold 44px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused — the light waits for no one', VIEW_W / 2, VIEW_H / 2);
      ctx.font = '21px system-ui, sans-serif';
      ctx.fillText('P to resume · M mute · R restart sortie', VIEW_W / 2, VIEW_H / 2 + 44);
    }
  } else if (game.screen === 'debrief') {
    drawTopBar(ctx, plane, sortie);
    drawInstrumentPanel(ctx, plane, sortie, game.time);
    drawDebrief(ctx, sortie, plane, game.missionIndex < MISSIONS.length - 1);
  }
}

function handleScreenKeys() {
  if (input.consumePress('m')) {
    audio.muted = !audio.muted;
    showToast(audio.muted ? 'Sound off' : 'Sound on');
  }
  if (game.screen === 'briefing') {
    if (input.consumePress('arrowleft')) { startMission(game.missionIndex - 1); audio.uiClick(); }
    if (input.consumePress('arrowright')) { startMission(game.missionIndex + 1); audio.uiClick(); }
    if (input.consumePress('enter')) {
      audio.ensureStarted();
      game.screen = 'flying';
      showToast('Shift for throttle — roll, rotate at 60 kt!');
      audio.uiClick();
    }
  } else if (game.screen === 'flying') {
    if (input.consumePress('p')) game.paused = !game.paused;
    if (input.consumePress('r')) startMission(game.missionIndex, 'flying');
    if (input.consumePress('escape')) startMission(game.missionIndex, 'briefing');
  } else if (game.screen === 'debrief') {
    if (input.consumePress('enter')) {
      const next = game.sortie.outcome === 'delivered' && game.missionIndex < MISSIONS.length - 1
        ? game.missionIndex + 1
        : game.missionIndex;
      startMission(next, 'briefing');
    }
    if (input.consumePress('r')) startMission(game.missionIndex, 'flying');
    if (input.consumePress('escape')) startMission(game.missionIndex, 'briefing');
  }
}

let lastTimestamp = 0;
function frame(timestamp) {
  const dt = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000 || 0.016));
  lastTimestamp = timestamp;
  if (input.anyInput) audio.ensureStarted();
  handleScreenKeys();
  if (!game.paused) {
    game.time += dt;
    if (game.toastTimer > 0) game.toastTimer -= dt;
    if (game.screen === 'flying') updateFlying(dt);
    updateParticles(dt);
    updateFallingParcel(dt);
  }
  audio.update(game.plane, game.screen === 'flying' && !game.paused);
  render();
  input.clearPresses();
  requestAnimationFrame(frame);
}

// Screenshot mode: compose the pose, render a few stable frames, flag ready.
function applyShotPose(name) {
  const pose = poseForShot(name);
  if (!pose) return false;
  game.shotMode = true;
  startMission(pose.missionIndex, pose.screen);
  game.time = pose.time;
  if (pose.plane) {
    Object.assign(game.plane, pose.plane);
    game.plane.onGround = false;
    game.plane.verticalSpeed = Math.sin(pose.plane.pitch) * pose.plane.speed;
    game.plane.propPhase = 0.8;
  } else {
    game.plane.throttle = 0.12;
    game.plane.propPhase = 0.8;
  }
  game.sortie.ringIndex = pose.ringIndex;
  game.sortie.ringsHit = pose.ringIndex;
  game.sortie.elapsed = 96;
  if (pose.toast) showToast(pose.toast, 99);
  render();
  requestAnimationFrame(() => {
    render();
    window.__shotReady = true;
  });
  return true;
}

startMission(0, 'briefing');
const shot = shotNameFromUrl(window.location.search);
if (!shot || !applyShotPose(shot)) {
  requestAnimationFrame(frame);
}
