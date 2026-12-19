// aircraft.js — the courier plane herself, drawn in chase view.
// "Melati", a cream-and-teal island mail plane with an orange cheatline,
// a parcel crate slung under the belly and blinking navigation lights.

const CREAM = '#f6ead2';
const CREAM_SHADE = '#dcc7a2';
const TEAL = '#177e7a';
const TEAL_DARK = '#0f5c5c';
const ORANGE = '#f2762e';
const INK = '#26304a';

// Draw the plane centred near (cx, cy), banking and pitching with the flight
// model. scale 1 = wingspan about 470 px on the 1280x720 canvas.
export function drawCourierPlane(ctx, plane, time, cx = 640, cy = 478, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy + plane.pitch * -46 * scale);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(scale, scale);

  const bob = Math.sin(time * 2.1) * 1.6;
  ctx.translate(0, bob);

  drawWing(ctx, -1, time);
  drawWing(ctx, 1, time);
  drawFuselage(ctx, plane, time);
  drawTail(ctx);
  drawCanopy(ctx, time);
  drawParcelCrate(ctx);
  drawNavLights(ctx, time);

  ctx.restore();
}

// One wing: tapered, slight dihedral, teal tip, aileron hinge line, strut.
function drawWing(ctx, side, time) {
  const rootX = side * 26;
  const tipX = side * 238;
  const rootY = -16;
  const tipY = -44; // dihedral lifts the tips toward the horizon
  const grad = ctx.createLinearGradient(rootX, 0, tipX, 0);
  grad.addColorStop(0, CREAM);
  grad.addColorStop(0.78, CREAM_SHADE);
  grad.addColorStop(1, TEAL);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(rootX, rootY - 26);          // leading edge root
  ctx.lineTo(tipX, tipY - 13);            // leading edge tip
  ctx.quadraticCurveTo(tipX + side * 10, tipY + 2, tipX - side * 4, tipY + 16);
  ctx.lineTo(rootX, rootY + 30);          // trailing edge root
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(38,48,74,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Orange cheatline stripe along the wing.
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(side * 60, rootY + 8);
  ctx.lineTo(side * 196, tipY + 9);
  ctx.stroke();

  // Aileron hinge and rib lines: built, not blobby.
  ctx.strokeStyle = 'rgba(38,48,74,0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(side * 120, -34);
  ctx.lineTo(side * 224, tipY + 12);
  ctx.stroke();
  for (const t of [0.35, 0.55, 0.75]) {
    const x = rootX + (tipX - rootX) * t;
    const yTop = (rootY - 26) + ((tipY - 13) - (rootY - 26)) * t;
    const yBot = (rootY + 30) + ((tipY + 16) - (rootY + 30)) * t;
    ctx.beginPath();
    ctx.moveTo(x, yTop + 3);
    ctx.lineTo(x, yBot - 3);
    ctx.stroke();
  }

  // Lift strut from lower fuselage to mid wing.
  ctx.strokeStyle = TEAL_DARK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(side * 18, 52);
  ctx.lineTo(side * 118, -18);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(side * 18, 50);
  ctx.lineTo(side * 118, -20);
  ctx.stroke();
  void time;
}

// Fuselage from tail (near, low) to engine cowling and prop disc (far, high).
function drawFuselage(ctx, plane, time) {
  const grad = ctx.createLinearGradient(-34, 0, 34, 0);
  grad.addColorStop(0, CREAM_SHADE);
  grad.addColorStop(0.5, CREAM);
  grad.addColorStop(1, CREAM_SHADE);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -128);                       // spinner tip
  ctx.quadraticCurveTo(30, -118, 34, -78);   // cowling right
  ctx.quadraticCurveTo(36, -30, 30, 26);     // cabin right
  ctx.quadraticCurveTo(24, 78, 13, 118);     // taper to tail
  ctx.lineTo(-13, 118);
  ctx.quadraticCurveTo(-24, 78, -30, 26);
  ctx.quadraticCurveTo(-36, -30, -34, -78);
  ctx.quadraticCurveTo(-30, -118, 0, -128);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(38,48,74,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Teal spine stripe running nose to tail.
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.moveTo(-7, -122);
  ctx.lineTo(7, -122);
  ctx.quadraticCurveTo(10, -40, 8, 40);
  ctx.quadraticCurveTo(6, 88, 4, 116);
  ctx.lineTo(-4, 116);
  ctx.quadraticCurveTo(-6, 88, -8, 40);
  ctx.quadraticCurveTo(-10, -40, -7, -122);
  ctx.closePath();
  ctx.fill();

  // Engine cowling face and exhaust stubs.
  ctx.fillStyle = TEAL_DARK;
  ctx.beginPath();
  ctx.ellipse(0, -112, 27, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a3d3d';
  ctx.beginPath();
  ctx.ellipse(0, -114, 19, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  drawPropeller(ctx, plane, time);

  // Registration on the rear fuselage.
  ctx.fillStyle = INK;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PK-SNJ', 0, 96);
}

// Propeller: blurred disc with two ghost blades, speed follows throttle.
function drawPropeller(ctx, plane, time) {
  const spin = plane.throttle;
  ctx.save();
  ctx.translate(0, -118);
  if (spin > 0.04) {
    ctx.fillStyle = `rgba(240,235,220,${0.05 + spin * 0.09})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 86, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255,250,235,${0.14 + spin * 0.26})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 86, 30, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Ghost blades at the current phase.
    for (let i = 0; i < 2; i++) {
      const ang = plane.propPhase + i * Math.PI;
      const bx = Math.cos(ang) * 82;
      const by = Math.sin(ang) * 28;
      ctx.strokeStyle = `rgba(38,48,74,${0.55 - spin * 0.3})`;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-bx * 0.12, -by * 0.12);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.strokeStyle = ORANGE;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(bx * 0.86, by * 0.86);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  } else {
    // Parked: blades at rest, one pointing down-left.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    const rest = 2.25 + Math.sin(time * 0.4) * 0.01;
    ctx.beginPath();
    ctx.moveTo(Math.cos(rest + Math.PI) * 80, Math.sin(rest + Math.PI) * 27);
    ctx.lineTo(Math.cos(rest) * 80, Math.sin(rest) * 27);
    ctx.stroke();
  }
  // Spinner.
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.ellipse(-3, -3, 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Tailplane and fin, closest to the camera, with the orange flash.
function drawTail(ctx) {
  for (const side of [-1, 1]) {
    const grad = ctx.createLinearGradient(0, 0, side * 104, 0);
    grad.addColorStop(0, CREAM);
    grad.addColorStop(1, TEAL);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 10, 104);
    ctx.lineTo(side * 104, 88);
    ctx.quadraticCurveTo(side * 112, 98, side * 104, 110);
    ctx.lineTo(side * 12, 128);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(38,48,74,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Fin rising toward the camera with the post horn mark.
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.moveTo(-6, 128);
  ctx.quadraticCurveTo(-8, 84, 0, 66);
  ctx.quadraticCurveTo(8, 84, 6, 128);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(38,48,74,0.5)';
  ctx.stroke();
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.arc(0, 96, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('S', 0, 100);
}

// Glasshouse canopy with a dusk reflection streak.
function drawCanopy(ctx, time) {
  const grad = ctx.createLinearGradient(-24, -70, 24, 10);
  grad.addColorStop(0, '#bfe6f2');
  grad.addColorStop(0.45, '#4a7fa8');
  grad.addColorStop(1, '#274b73');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -76);
  ctx.quadraticCurveTo(25, -66, 26, -34);
  ctx.quadraticCurveTo(26, -2, 16, 22);
  ctx.lineTo(-16, 22);
  ctx.quadraticCurveTo(-26, -2, -26, -34);
  ctx.quadraticCurveTo(-25, -66, 0, -76);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = TEAL_DARK;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Window frames.
  ctx.strokeStyle = 'rgba(15,60,60,0.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-25, -36);
  ctx.quadraticCurveTo(0, -28, 25, -36);
  ctx.moveTo(0, -75);
  ctx.lineTo(0, 20);
  ctx.stroke();
  // Sun streak sliding on the glass.
  const streak = Math.sin(time * 0.7) * 6;
  ctx.fillStyle = 'rgba(255,190,120,0.55)';
  ctx.beginPath();
  ctx.ellipse(-9 + streak, -48, 6, 20, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(10 - streak, -30, 3.4, 12, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

// The mail crate slung under the belly, stencilled and strapped.
function drawParcelCrate(ctx) {
  ctx.save();
  ctx.translate(0, 58);
  ctx.fillStyle = '#b07a45';
  ctx.fillRect(-19, -12, 38, 26);
  ctx.fillStyle = '#96633a';
  ctx.fillRect(-19, 6, 38, 8);
  ctx.strokeStyle = '#6e4525';
  ctx.lineWidth = 2;
  ctx.strokeRect(-19, -12, 38, 26);
  ctx.beginPath();
  ctx.moveTo(-19, -12);
  ctx.lineTo(19, 14);
  ctx.moveTo(19, -12);
  ctx.lineTo(-19, 14);
  ctx.stroke();
  ctx.fillStyle = '#fff3cf';
  ctx.fillRect(-11, -6, 22, 11);
  ctx.fillStyle = INK;
  ctx.font = 'bold 8px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POST', 0, 3);
  ctx.restore();
}

// Red left, green right, white tail strobe — proper aviation manners.
function drawNavLights(ctx, time) {
  const blink = (Math.sin(time * 4.4) > 0.55) ? 1 : 0.25;
  const lamp = (x, y, colour, strength) => {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, 26);
    halo.addColorStop(0, colour);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = strength;
    ctx.fillStyle = halo;
    ctx.fillRect(x - 26, y - 26, 52, 52);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  };
  lamp(-240, -42, 'rgba(255,70,60,0.9)', 0.85);   // port red
  lamp(240, -42, 'rgba(60,255,140,0.9)', 0.85);   // starboard green
  lamp(0, 130, 'rgba(255,255,255,0.95)', blink);  // tail strobe
  lamp(0, 40, 'rgba(255,60,50,0.9)', blink * 0.8); // belly beacon
}
