// flight-model.js — pure flight physics for Senja Courier.
// No DOM, no rendering: the same functions drive the game and smoke.mjs.
// Units: metres, seconds, radians. Heading 0 = north (+z), clockwise seen from above.

export const STALL_SPEED = 24;        // m/s, below this the wing stops flying
export const MAX_SPEED = 74;          // m/s at full throttle, level
export const CRUISE_SPEED = 46;
export const GRAVITY = 9.81;

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Shortest signed angle from a to b, in (-PI, PI].
export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function headingDegrees(headingRad) {
  const deg = (headingRad * 180) / Math.PI;
  return ((Math.round(deg) % 360) + 360) % 360;
}

export function knots(speedMs) {
  return Math.round(speedMs * 1.94384);
}

export function feet(metres) {
  return Math.round(metres * 3.28084);
}

// A fresh aircraft state, parked or airborne depending on the caller.
export function createAircraft({ x = 0, y = 0, z = 0, heading = 0, speed = 0, throttle = 0, fuel = 100 } = {}) {
  return {
    x, y, z,
    heading,            // rad, 0 = north
    pitch: 0,           // rad, positive = nose up
    roll: 0,            // rad, positive = banked right
    speed,              // m/s along the flight path
    throttle,           // 0..1
    fuel,               // percent of tank
    hull: 100,          // percent, damage from hard arrivals and scrapes
    verticalSpeed: 0,   // m/s, positive climbing
    stalled: false,
    onGround: speed < 1,
    shake: 0,           // 0..1 buffet amount, for rendering and audio
    propPhase: 0,       // propeller rotation, radians
  };
}

// Advance the aircraft one step.
// input: { pitchIn, rollIn, throttleIn } each -1..1 (pitchIn +1 = climb).
// env:   { windX, windZ, gust } wind in m/s, gust 0..1 extra turbulence.
// Returns a list of event strings ('stall-start', 'fuel-empty', ...) for audio/HUD.
export function stepFlight(plane, input, dt, env = { windX: 0, windZ: 0, gust: 0 }) {
  const events = [];
  const wasStalled = plane.stalled;
  const hadFuel = plane.fuel > 0;

  // Throttle lever moves at a human rate; an empty tank means no thrust.
  plane.throttle = clamp(plane.throttle + input.throttleIn * dt * 0.55, 0, 1);
  const thrust = plane.fuel > 0 ? plane.throttle : 0;

  // Fuel burn: idle sip plus a thirsty top end, so full throttle is a decision.
  if (plane.fuel > 0) {
    plane.fuel = Math.max(0, plane.fuel - dt * (0.10 + thrust * thrust * 0.55));
    if (hadFuel && plane.fuel <= 0) events.push('fuel-empty');
  }

  // Control authority grows with airspeed; a parked plane cannot pitch or bank.
  const authority = clamp(plane.speed / 34, 0, 1);
  const targetPitch = input.pitchIn * 0.42 * authority;
  const targetRoll = input.rollIn * 0.95 * authority;
  plane.pitch = lerp(plane.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));
  plane.roll = lerp(plane.roll, targetRoll, 1 - Math.exp(-dt * 3.4));

  // Speed chases what throttle and pitch demand: climbing bleeds, diving gains.
  const levelTarget = 16 + thrust * (MAX_SPEED - 16);
  const pitchEffect = -Math.sin(plane.pitch) * 26;
  const dragTarget = clamp(levelTarget + pitchEffect, 9, 96);
  const spool = plane.onGround ? 0.105 : 0.17;
  plane.speed = lerp(plane.speed, dragTarget, 1 - Math.exp(-dt * spool * 3));
  if (plane.onGround && thrust < 0.05) {
    plane.speed = Math.max(0, plane.speed - dt * 9); // brakes / rolling friction
  }

  // Stall: too slow and airborne, the nose drops and the airframe buffets.
  plane.stalled = !plane.onGround && plane.speed < STALL_SPEED;
  if (plane.stalled && !wasStalled) events.push('stall-start');
  if (!plane.stalled && wasStalled) events.push('stall-end');
  if (plane.stalled) {
    plane.pitch = lerp(plane.pitch, -0.34, 1 - Math.exp(-dt * 1.8));
    plane.shake = Math.min(1, plane.shake + dt * 3);
  } else {
    plane.shake = Math.max(0, plane.shake - dt * 2.5);
  }
  if (env.gust > 0 && !plane.onGround) {
    plane.shake = Math.min(1, plane.shake + env.gust * dt * 0.8);
  }

  // Coordinated turn: bank angle and speed set the turn rate.
  if (!plane.onGround && plane.speed > 6) {
    const turnRate = clamp((Math.tan(plane.roll) * GRAVITY) / Math.max(plane.speed, 14), -0.85, 0.85);
    plane.heading += turnRate * dt;
  } else if (plane.onGround && plane.speed > 3) {
    // Nose-wheel steering while rolling.
    plane.heading += input.rollIn * dt * 0.35 * clamp(plane.speed / 18, 0, 1);
  }

  // Vertical motion: flight-path climb minus stall sink.
  let climb = Math.sin(plane.pitch) * plane.speed;
  if (plane.stalled) climb -= (STALL_SPEED - plane.speed) * 0.55 + 2.5;
  if (plane.onGround) climb = 0;
  plane.verticalSpeed = climb;

  // Position: forward along heading, plus wind drift when airborne.
  const forwardX = Math.sin(plane.heading);
  const forwardZ = Math.cos(plane.heading);
  const groundSpeed = Math.cos(plane.pitch) * plane.speed;
  plane.x += (forwardX * groundSpeed + (plane.onGround ? 0 : env.windX)) * dt;
  plane.z += (forwardZ * groundSpeed + (plane.onGround ? 0 : env.windZ)) * dt;
  plane.y += climb * dt;

  plane.propPhase = (plane.propPhase + dt * (4 + thrust * 46)) % (Math.PI * 2);
  return events;
}

// Decide what touching the surface means. groundHeight is terrain height under
// the plane; runway is the runway record under it, or null.
// Returns 'airborne' | 'rolling' | 'landed' | 'hard-landing' | 'crash' | 'water' | 'terrain'.
export function evaluateTouchdown(plane, groundHeight, runway) {
  const clearance = plane.y - groundHeight;
  if (clearance > 0.6) return 'airborne';

  const sink = -plane.verticalSpeed;
  const bank = Math.abs(plane.roll);

  if (!runway) {
    // A slow, flat arrival on grass, sand or calm water is a rough field
    // landing the airframe can survive; fast or steep is not.
    const gentle = sink < 3.5 && plane.speed < 38 && bank < 0.78;
    if (groundHeight <= 0.4) return gentle && plane.speed < 32 ? 'hard-landing' : 'water';
    return gentle ? 'hard-landing' : 'terrain';
  }

  // On a strip: alignment with the runway heading matters as much as sink rate.
  const align = Math.abs(angleDelta(plane.heading, runway.heading));
  const alignBack = Math.abs(angleDelta(plane.heading, runway.heading + Math.PI));
  const offAxis = Math.min(align, alignBack);

  if (sink > 7.5 || bank > 0.55 || offAxis > 0.85) return 'crash';
  if (plane.speed > 58) return 'crash';            // far too fast for a short strip
  if (sink > 4.2 || bank > 0.32 || offAxis > 0.45) return 'hard-landing';
  if (plane.speed > 12) return 'rolling';
  return 'landed';
}

// Hull damage for a touchdown verdict; 0 for a clean arrival.
export function touchdownDamage(verdict, plane) {
  switch (verdict) {
    case 'crash': return 100;
    case 'water': return 85;
    case 'terrain': return 90;
    case 'hard-landing': return Math.round(12 + Math.max(0, -plane.verticalSpeed - 4) * 6);
    default: return 0;
  }
}

// True when the plane is inside a wind ring (sphere test, generous on purpose:
// threading a glowing ring at dusk should feel achievable, not pixel-perfect).
export function insideRing(plane, ring) {
  const dx = plane.x - ring.x;
  const dy = plane.y - ring.y;
  const dz = plane.z - ring.z;
  return dx * dx + dy * dy + dz * dz < ring.r * ring.r;
}

export function distance2D(ax, az, bx, bz) {
  return Math.hypot(bx - ax, bz - az);
}

// Bearing from one point to another, radians with 0 = north.
export function bearingTo(ax, az, bx, bz) {
  return Math.atan2(bx - ax, bz - az);
}
