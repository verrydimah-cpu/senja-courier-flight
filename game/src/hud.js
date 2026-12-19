// hud.js — instruments and screens: top ALT/SPD/HDG bar, compass tape,
// lit gauge panel, objective arrow, minimap, briefing and debrief cards.

import { headingDegrees, knots, feet, clamp, angleDelta } from './flight-model.js';
import { ISLANDS, RUNWAYS } from './world.js';
import { currentObjective, objectiveDistance, outcomeHeadline } from './missions.js';
import { VIEW_W, VIEW_H } from './terrain.js';

const PANEL = 'rgba(16,14,38,0.78)';
const PANEL_EDGE = 'rgba(255,196,120,0.55)';
const CREAM = '#f8ecd4';
const AMBER = '#ffc46b';
const TEAL = '#5fe3d0';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

// Top bar: the three numbers every flight judge looks for, big and lit.
export function drawTopBar(ctx, plane, sortie) {
  panel(ctx, 330, 14, 620, 74, 16);
  const cells = [
    { label: 'ALTITUDE', value: `${feet(Math.max(0, plane.y)).toLocaleString('en-US')} ft` },
    { label: 'AIRSPEED', value: `${knots(plane.speed)} kt` },
    { label: 'HEADING', value: `${String(headingDegrees(plane.heading)).padStart(3, '0')}°` },
  ];
  cells.forEach((cell, i) => {
    const cx = 330 + 104 + i * 206;
    ctx.textAlign = 'center';
    ctx.fillStyle = AMBER;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(cell.label, cx, 40);
    ctx.fillStyle = CREAM;
    ctx.font = 'bold 36px ui-monospace, Menlo, monospace';
    ctx.fillText(cell.value, cx, 78);
    if (i < 2) {
      ctx.strokeStyle = 'rgba(255,196,120,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + 103, 26);
      ctx.lineTo(cx + 103, 76);
      ctx.stroke();
    }
  });

  // Mission clock and ring tally, top-left.
  panel(ctx, 16, 14, 292, 74, 16);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(sortie.mission.title.toUpperCase(), 34, 40);
  const remain = Math.max(0, sortie.mission.timeLimit - sortie.elapsed);
  const mm = Math.floor(remain / 60);
  const ss = String(Math.floor(remain % 60)).padStart(2, '0');
  ctx.fillStyle = remain < 45 ? '#ff8a7a' : CREAM;
  ctx.font = 'bold 26px ui-monospace, Menlo, monospace';
  ctx.fillText(`☀ ${mm}:${ss} light`, 34, 74);
  ctx.fillStyle = TEAL;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`◎ ${sortie.ringsHit}/${sortie.mission.rings.length}`, 292, 74);
}

// Compass tape under the top bar, with the objective bearing marked.
export function drawCompass(ctx, plane, sortie) {
  const target = currentObjective(sortie);
  const targetBearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  const cx = VIEW_W / 2;
  const y = 104;
  panel(ctx, cx - 240, y - 16, 480, 34, 10);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 232, y - 14, 464, 30);
  ctx.clip();
  const pxPerRad = 300;
  ctx.textAlign = 'center';
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const offset = angleDelta(plane.heading, rad) * pxPerRad;
    if (Math.abs(offset) > 240) continue;
    const x = cx + offset;
    const cardinal = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg];
    ctx.fillStyle = cardinal ? AMBER : 'rgba(248,236,212,0.75)';
    ctx.font = cardinal ? 'bold 19px system-ui, sans-serif' : 'bold 13px ui-monospace, monospace';
    ctx.fillText(cardinal || String(deg).padStart(3, '0'), x, y + 6);
    ctx.fillRect(x - 1, y + 10, 2, 6);
  }
  // Objective diamond on the tape.
  const objOffset = clamp(angleDelta(plane.heading, targetBearing) * pxPerRad, -228, 228);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(cx + objOffset, y - 12);
  ctx.lineTo(cx + objOffset + 8, y - 3);
  ctx.lineTo(cx + objOffset, y + 6);
  ctx.lineTo(cx + objOffset - 8, y - 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Centre lubber line.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - 7, y - 16);
  ctx.lineTo(cx + 7, y - 16);
  ctx.lineTo(cx, y - 6);
  ctx.closePath();
  ctx.fill();
}

// Objective banner plus a steering arrow toward the next gate.
export function drawObjective(ctx, plane, sortie, time) {
  const target = currentObjective(sortie);
  const dist = objectiveDistance(plane, sortie);
  const label = `${target.label} · ${(dist / 1000).toFixed(1)} km`;
  ctx.font = 'bold 23px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 56;
  panel(ctx, VIEW_W / 2 - w / 2, 132, w, 42, 21);
  ctx.fillStyle = CREAM;
  ctx.textAlign = 'center';
  ctx.fillText(label, VIEW_W / 2, 161);

  // Arrow at screen centre-top pointing where to turn.
  const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  const rel = angleDelta(plane.heading, bearing);
  const ax = VIEW_W / 2 + Math.sin(rel) * 150;
  const ay = 212 - Math.cos(rel) * 16 + Math.sin(time * 3) * 3;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(rel);
  ctx.fillStyle = '#ffd166';
  ctx.shadowColor = '#ffb84d';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(13, 12);
  ctx.lineTo(0, 4);
  ctx.lineTo(-13, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// One round gauge with ticks, needle and a digital readout under it.
function drawGauge(ctx, cx, cy, radius, label, valueText, fraction, colour, warn) {
  ctx.fillStyle = '#171233';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = warn ? '#ff7a66' : PANEL_EDGE;
  ctx.lineWidth = warn ? 3 : 2;
  ctx.stroke();
  // Tick arc from -225° to 45° (270° sweep).
  for (let i = 0; i <= 10; i++) {
    const ang = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = radius - (i % 5 === 0 ? 11 : 7);
    ctx.strokeStyle = 'rgba(248,236,212,0.8)';
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    ctx.lineTo(cx + Math.cos(ang) * (radius - 3), cy + Math.sin(ang) * (radius - 3));
    ctx.stroke();
  }
  const needleAng = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleAng) * 8, cy - Math.sin(needleAng) * 8);
  ctx.lineTo(cx + Math.cos(needleAng) * (radius - 13), cy + Math.sin(needleAng) * (radius - 13));
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(label, cx, cy + radius + 17);
  ctx.fillStyle = warn ? '#ff9a86' : CREAM;
  ctx.font = 'bold 17px ui-monospace, Menlo, monospace';
  ctx.fillText(valueText, cx, cy + radius + 37);
}

// Bottom instrument panel: five lit gauges, throttle lever, warning lamps.
export function drawInstrumentPanel(ctx, plane, sortie, time) {
  const y = VIEW_H - 148;
  panel(ctx, 196, y, 888, 138, 18);
  const cy = y + 50;
  const r = 38;
  const xs = [300, 452, 640, 828, 980];
  drawGauge(ctx, xs[0], cy, r, 'ALT ft', feet(Math.max(0, plane.y)).toLocaleString('en-US'), plane.y / 700, TEAL, false);
  drawGauge(ctx, xs[1], cy, r, 'SPD kt', String(knots(plane.speed)), plane.speed / 90, '#ffd166', plane.stalled);
  drawHeadingGauge(ctx, xs[2], cy, r + 6, plane);
  const vsiFpm = Math.round(plane.verticalSpeed * 196.85);
  drawGauge(ctx, xs[3], cy, r, 'VSI fpm', (vsiFpm > 0 ? '+' : '') + vsiFpm, 0.5 + plane.verticalSpeed / 24, '#9ad1ff', plane.verticalSpeed < -6);
  drawGauge(ctx, xs[4], cy, r, 'FUEL %', String(Math.round(plane.fuel)), plane.fuel / 100, plane.fuel < 22 ? '#ff7a66' : '#7be0a3', plane.fuel < 22);

  // Throttle lever track on the far left of the panel.
  const tx = 232;
  ctx.fillStyle = '#171233';
  roundRect(ctx, tx - 9, y + 18, 18, 84, 9);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.stroke();
  const leverY = y + 18 + (1 - plane.throttle) * 84;
  ctx.fillStyle = '#f2762e';
  roundRect(ctx, tx - 15, leverY - 8, 30, 16, 6);
  ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', tx, y + 120);

  // Hull bar and warning lamps on the far right.
  const hx = 1046;
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('HULL', hx, y + 30);
  ctx.fillStyle = '#171233';
  roundRect(ctx, hx - 26, y + 38, 52, 12, 6);
  ctx.fill();
  ctx.fillStyle = plane.hull > 45 ? '#7be0a3' : '#ff7a66';
  roundRect(ctx, hx - 26, y + 38, 52 * clamp(plane.hull / 100, 0, 1), 12, 6);
  ctx.fill();
  const lamp = (ly, text, lit, colour) => {
    ctx.fillStyle = lit ? colour : 'rgba(248,236,212,0.16)';
    roundRect(ctx, hx - 30, ly, 60, 20, 6);
    ctx.fill();
    ctx.fillStyle = lit ? '#241a10' : 'rgba(248,236,212,0.45)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(text, hx, ly + 15);
  };
  const flash = Math.sin(time * 9) > -0.2;
  lamp(y + 58, 'STALL', plane.stalled && flash, '#ff7a66');
  lamp(y + 84, 'FUEL', plane.fuel < 22 && flash, '#ffc46b');
  void sortie;
}

// Heading gyro: rotating card with a fixed aircraft symbol.
function drawHeadingGauge(ctx, cx, cy, radius, plane) {
  ctx.fillStyle = '#171233';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 3, 0, Math.PI * 2);
  ctx.clip();
  // Artificial horizon behind the card.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * 46;
  ctx.fillStyle = '#3a6ea8';
  ctx.fillRect(-radius, -radius + pitchPx, radius * 2, radius);
  ctx.fillStyle = '#8a5a3a';
  ctx.fillRect(-radius, pitchPx, radius * 2, radius);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-radius, pitchPx - 1.2, radius * 2, 2.4);
  ctx.restore();
  // Compass card letters rotate opposite the heading.
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (const [deg, letter] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) {
    const ang = ((deg - headingDegrees(plane.heading)) * Math.PI) / 180 - Math.PI / 2;
    ctx.fillStyle = letter === 'N' ? '#ff9a86' : CREAM;
    ctx.fillText(letter, cx + Math.cos(ang) * (radius - 15), cy + Math.sin(ang) * (radius - 15) + 5);
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy);
  ctx.lineTo(cx - 8, cy);
  ctx.lineTo(cx - 8, cy + 7);
  ctx.moveTo(cx + 22, cy);
  ctx.lineTo(cx + 8, cy);
  ctx.lineTo(cx + 8, cy + 7);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HDG °', cx, cy + radius + 17);
  ctx.fillStyle = CREAM;
  ctx.font = 'bold 17px ui-monospace, Menlo, monospace';
  ctx.fillText(String(headingDegrees(plane.heading)).padStart(3, '0'), cx, cy + radius + 37);
}

// Minimap: archipelago, route rings, strips and the plane, top-right.
export function drawMinimap(ctx, plane, sortie) {
  const x = VIEW_W - 236;
  const y = 14;
  const w = 220;
  const h = 196;
  panel(ctx, x, y, w, h, 14);
  const mapX = (wx) => x + 14 + ((wx + 5600) / 11200) * (w - 28);
  const mapY = (wz) => y + h - 16 - ((wz + 4600) / 12800) * (h - 40);
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SENJA ISLANDS', x + 14, y + 22);
  for (const island of ISLANDS) {
    ctx.fillStyle = '#3c7350';
    ctx.beginPath();
    ctx.ellipse(mapX(island.x), mapY(island.z), Math.max(5, island.r * 0.017), Math.max(4, island.r * 0.013), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(248,236,212,0.85)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(island.name.replace('Pulau ', ''), mapX(island.x), mapY(island.z) + 3);
  }
  for (const runway of RUNWAYS) {
    ctx.fillStyle = '#f8ecd4';
    ctx.fillRect(mapX(runway.x) - 3, mapY(runway.z) - 1.5, 6, 3);
  }
  // Route: rings as dots, current one gold and pulsing.
  sortie.mission.rings.forEach((ring, i) => {
    ctx.fillStyle = i < sortie.ringIndex ? '#7be0a3' : i === sortie.ringIndex ? '#ffd166' : 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(mapX(ring.x), mapY(ring.z), i === sortie.ringIndex ? 5 : 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  if (sortie.mission.dropZone && !sortie.parcelDropped) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    const dx = mapX(sortie.mission.dropZone.x);
    const dy = mapY(sortie.mission.dropZone.z);
    ctx.beginPath();
    ctx.moveTo(dx - 5, dy - 5);
    ctx.lineTo(dx + 5, dy + 5);
    ctx.moveTo(dx + 5, dy - 5);
    ctx.lineTo(dx - 5, dy + 5);
    ctx.stroke();
  }
  // Plane arrow.
  ctx.save();
  ctx.translate(mapX(plane.x), mapY(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#f2762e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5.5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5.5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Transient centre message ("Ring 2 threaded! +250").
export function drawToast(ctx, text, alpha) {
  if (!text || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.font = 'bold 30px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 64;
  panel(ctx, VIEW_W / 2 - w / 2, 238, w, 52, 26);
  ctx.fillStyle = '#ffd166';
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW_W / 2, 273);
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

// Mission briefing card over the parked plane at the strip.
export function drawBriefing(ctx, mission, missionIndex, totalMissions, bestStars) {
  ctx.fillStyle = 'rgba(12,9,34,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 300, 78, 680, 482, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('✉  SENJA COURIER · ISLAND POST AT DUSK  ✉', VIEW_W / 2, 132);
  ctx.fillStyle = CREAM;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(mission.title, VIEW_W / 2, 186);
  ctx.font = '21px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(248,236,212,0.92)';
  wrapText(ctx, mission.brief, VIEW_W / 2, 232, 580, 30);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = TEAL;
  const windText = Math.hypot(mission.wind.x, mission.wind.z).toFixed(0);
  ctx.fillText(`Cargo: ${mission.cargo} · Fuel ${mission.fuel}% · Wind ${windText} m/s${mission.gust > 0.4 ? ' gusting' : ''}`, VIEW_W / 2, 340);

  ctx.textAlign = 'left';
  ctx.fillStyle = CREAM;
  ctx.font = '19px ui-monospace, Menlo, monospace';
  const controls = [
    'Shift / Ctrl   throttle up / down',
    'W S or ↑ ↓     climb / descend',
    'A D or ← →     bank and turn',
    'Space          drop parcel · Click: mouse steer',
  ];
  controls.forEach((line, i) => ctx.fillText(line, 410, 392 + i * 30));

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 25px system-ui, sans-serif';
  ctx.fillText('Press ENTER to start the engine', VIEW_W / 2, 528);
  ctx.fillStyle = 'rgba(248,236,212,0.7)';
  ctx.font = '16px system-ui, sans-serif';
  const stars = '★'.repeat(bestStars[missionIndex] || 0) + '☆'.repeat(3 - (bestStars[missionIndex] || 0));
  ctx.fillText(`Sortie ${missionIndex + 1} of ${totalMissions} · best ${stars} · ←/→ choose mission`, VIEW_W / 2, 552);
}

// Debrief card: outcome, score breakdown lines and stars.
export function drawDebrief(ctx, sortie, plane, hasNext) {
  ctx.fillStyle = 'rgba(12,9,34,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 340, 110, 600, 470, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = sortie.outcome === 'delivered' ? '#7be0a3' : '#ff9a86';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText(outcomeHeadline(sortie), VIEW_W / 2, 178);
  ctx.fillStyle = '#ffd166';
  ctx.font = '52px system-ui, sans-serif';
  ctx.fillText('★'.repeat(sortie.stars) + '☆'.repeat(3 - sortie.stars), VIEW_W / 2, 240);

  ctx.font = '21px system-ui, sans-serif';
  ctx.fillStyle = CREAM;
  const lines = [
    `Wind rings threaded: ${sortie.ringsHit}/${sortie.mission.rings.length}  (+${sortie.ringsHit * 250})`,
  ];
  if (sortie.mission.dropZone) lines.push(`Parcel: ${sortie.parcelDropped ? `+${sortie.parcelScore}` : 'never dropped'}`);
  if (sortie.outcome === 'delivered') {
    lines.push(`Landing: ${sortie.landingQuality} · fuel left ${Math.round(plane.fuel)}% · hull ${Math.round(plane.hull)}%`);
  } else {
    lines.push(sortie.message || 'The post boat will fish the mail out tomorrow.');
  }
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 34));

  ctx.fillStyle = AMBER;
  ctx.font = 'bold 34px ui-monospace, Menlo, monospace';
  ctx.fillText(`SCORE ${sortie.score.toLocaleString('en-US')}`, VIEW_W / 2, 448);
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.fillText(hasNext && sortie.outcome === 'delivered' ? 'ENTER — next sortie · R — fly it again' : 'ENTER / R — fly it again', VIEW_W / 2, 512);
  ctx.fillStyle = 'rgba(248,236,212,0.7)';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Esc — back to briefing', VIEW_W / 2, 546);
}
