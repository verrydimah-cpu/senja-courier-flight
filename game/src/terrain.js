// terrain.js — dusk archipelago renderer: sky, sea, island meshes, strips,
// palms, harbour houses, lamps, boats and the glowing wind rings.
// A small hand-rolled perspective projector; no library, no external assets.

import { ISLANDS, RUNWAYS, terrainHeight, seededRandom } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const FOCAL = 615;

// Chase camera sitting behind and above the courier plane.
export function createCamera(plane, time) {
  const heading = plane.heading;
  const back = 31;
  const camPitch = -0.055 + plane.pitch * 0.38;
  const shakeX = plane.shake > 0 ? Math.sin(time * 47) * plane.shake * 0.35 : 0;
  const shakeY = plane.shake > 0 ? Math.cos(time * 53) * plane.shake * 0.28 : 0;
  const cx = plane.x - Math.sin(heading) * back + shakeX;
  const cz = plane.z - Math.cos(heading) * back;
  const cy = plane.y + 9.5 - plane.pitch * 6 + shakeY;

  const fx = Math.sin(heading) * Math.cos(camPitch);
  const fy = Math.sin(camPitch);
  const fz = Math.cos(heading) * Math.cos(camPitch);
  const rx = Math.cos(heading);
  const rz = -Math.sin(heading);
  // up = forward x right (right-handed: east x north = up)
  const ux = rz * fy;
  const uy = rx * fz - rz * fx;
  const uz = -rx * fy;

  return {
    x: cx, y: cy, z: cz, heading,
    project(px, py, pz) {
      const dx = px - cx;
      const dy = py - cy;
      const dz = pz - cz;
      const depth = dx * fx + dy * fy + dz * fz;
      if (depth < 2) return null;
      const side = dx * rx + dz * rz;
      const up = dx * ux + dy * uy + dz * uz;
      return {
        x: VIEW_W / 2 + (side / depth) * FOCAL,
        y: VIEW_H / 2 - (up / depth) * FOCAL,
        depth,
        scale: FOCAL / depth,
      };
    },
  };
}

function parseColor(colour) {
  if (colour.startsWith('#')) {
    return [parseInt(colour.slice(1, 3), 16), parseInt(colour.slice(3, 5), 16), parseInt(colour.slice(5, 7), 16)];
  }
  return colour.match(/\d+/g).slice(0, 3).map(Number);
}

function mixColor(a, b, t) {
  const pa = parseColor(a);
  const pb = parseColor(b);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// Sky gradient, low sun with halo, early stars and drifting dusk clouds.
export function drawSky(ctx, cam, dusk, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.72);
  grad.addColorStop(0, mixColor('#3a2a72', '#191233', dusk));
  grad.addColorStop(0.42, mixColor('#8a4370', '#4a2560', dusk));
  grad.addColorStop(0.75, mixColor('#e86a4e', '#b04a5e', dusk));
  grad.addColorStop(1, mixColor('#ffc98a', '#e88a63', dusk));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Stars fade in as the light goes.
  if (dusk > 0.3) {
    const rand = seededRandom(99);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 130; i++) {
      const sx = rand() * VIEW_W;
      const sy = rand() * VIEW_H * 0.42;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.3 + i));
      ctx.globalAlpha = (dusk - 0.3) * 1.1 * tw;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  // The sun hangs over the western channel; project its fixed world direction.
  const sunDir = { x: -0.52, y: 0.10 - dusk * 0.055, z: 0.85 };
  const sun = cam.project(cam.x + sunDir.x * 9000, cam.y + sunDir.y * 9000, cam.z + sunDir.z * 9000);
  if (sun && sun.x > -260 && sun.x < VIEW_W + 260) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 8, sun.x, sun.y, 300);
    halo.addColorStop(0, 'rgba(255,214,150,0.85)');
    halo.addColorStop(0.25, 'rgba(255,150,90,0.38)');
    halo.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - 300, sun.y - 300, 600, 600);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 44, 0, Math.PI * 2);
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Flat-bottomed dusk clouds, billboarded puffs in warm shadow colours.
  const rand = seededRandom(7);
  for (let i = 0; i < 22; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 5200 + rand() * 3800;
    const wx = Math.cos(angle) * dist + 400;
    const wz = Math.sin(angle) * dist + 2600;
    const wy = 620 + rand() * 420;
    const p = cam.project(wx, wy, wz);
    if (!p || p.x < -320 || p.x > VIEW_W + 320 || p.y < -80 || p.y > VIEW_H * 0.62) continue;
    const w = (240 + rand() * 320) * p.scale * 0.85;
    const h = w * 0.20;
    ctx.fillStyle = mixColor('#5a3568', '#33204e', dusk);
    ctx.globalAlpha = 0.58;
    for (const [ox, oy, s] of [[0, 0, 1], [-0.34, 0.16, 0.66], [0.36, 0.14, 0.72], [0.05, -0.22, 0.58]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * h, (w / 2) * s, (h / 2) * s + 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,160,105,0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + h * 0.34, w * 0.46, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// Sea surface: gradient to the horizon, sun glitter lane, wave speckle grid.
export function drawSea(ctx, cam, plane, dusk, time) {
  const horizon = cam.project(cam.x + Math.sin(cam.heading) * 9000, 0, cam.z + Math.cos(cam.heading) * 9000);
  const horizonY = horizon ? Math.min(VIEW_H, Math.max(0, horizon.y)) : VIEW_H * 0.55;
  const grad = ctx.createLinearGradient(0, horizonY, 0, VIEW_H);
  grad.addColorStop(0, mixColor('#a86a72', '#6a4a63', dusk));
  grad.addColorStop(0.14, mixColor('#4a6a96', '#33477a', dusk));
  grad.addColorStop(1, mixColor('#1d3a63', '#14264a', dusk));
  ctx.fillStyle = grad;
  ctx.fillRect(0, horizonY, VIEW_W, VIEW_H - horizonY);

  // Wave dashes on a world grid snapped around the plane; cheap and lively.
  const step = 230;
  const baseX = Math.floor(plane.x / step) * step;
  const baseZ = Math.floor(plane.z / step) * step;
  ctx.lineCap = 'round';
  for (let gx = -9; gx <= 9; gx++) {
    for (let gz = -3; gz <= 12; gz++) {
      const wx = baseX + gx * step + ((gx * 37 + gz * 91) % 90);
      const wz = baseZ + gz * step + ((gx * 53 + gz * 29) % 90);
      if (terrainHeight(wx, wz) > 0.4) continue;
      const p = cam.project(wx, 0, wz);
      if (!p || p.x < -40 || p.x > VIEW_W + 40 || p.y < horizonY - 4 || p.y > VIEW_H + 10) continue;
      const len = Math.min(46, 26 * p.scale);
      const shimmer = 0.5 + 0.5 * Math.sin(time * 2.2 + gx * 1.7 + gz * 2.3);
      ctx.strokeStyle = `rgba(255,190,140,${0.10 + shimmer * 0.20})`;
      ctx.lineWidth = Math.max(1, 2.2 * p.scale);
      ctx.beginPath();
      ctx.moveTo(p.x - len / 2, p.y);
      ctx.lineTo(p.x + len / 2, p.y);
      ctx.stroke();
    }
  }
}

// Island meshes are static: build each fan once, reuse every frame.
const islandMeshCache = new Map();
function islandMesh(island) {
  if (islandMeshCache.has(island.name)) return islandMeshCache.get(island.name);
  const rings = [0, 0.22, 0.42, 0.60, 0.76, 0.88, 0.97, 1.06, 1.18];
  const segments = 30;
  const vertices = [];
  for (let ri = 0; ri < rings.length; ri++) {
    const row = [];
    for (let si = 0; si < segments; si++) {
      const angle = (si / segments) * Math.PI * 2;
      const wobble = 1 + Math.sin(angle * 3 + island.seed) * 0.07 + Math.cos(angle * 5 - island.seed) * 0.05;
      const dist = rings[ri] * island.r * wobble;
      const x = island.x + Math.cos(angle) * dist;
      const z = island.z + Math.sin(angle) * dist;
      const y = rings[ri] > 1 ? -2.5 : Math.max(0, terrainHeight(x, z));
      row.push({ x, y, z });
    }
    vertices.push(row);
  }
  const faces = [];
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let si = 0; si < segments; si++) {
      const a = vertices[ri][si];
      const b = vertices[ri][(si + 1) % segments];
      const c = vertices[ri + 1][(si + 1) % segments];
      const d = vertices[ri + 1][si];
      faces.push({ pts: [a, b, c, d], ring: rings[ri], cx: (a.x + c.x) / 2, cz: (a.z + c.z) / 2, cy: (a.y + c.y) / 2 });
    }
  }
  islandMeshCache.set(island.name, faces);
  return faces;
}

function landColor(height, ringT, sunFacing, dusk, facet = 0, islandH = 160) {
  const frac = height / islandH;
  let base;
  if (ringT >= 1.0) base = '#2e7d8c';             // shallow reef shelf
  else if (ringT > 0.88 && height < 9) base = '#e9b57f'; // sand rim only
  else if (frac < 0.24) base = '#5d9153';         // shore grass
  else if (frac < 0.55) base = '#3c7350';         // forest
  else if (frac < 0.82) base = '#2f5c42';         // high forest
  else base = '#6e5a68';                          // bare rock
  // Sun-facing slopes warm up, away slopes fall into violet shade; a small
  // per-facet variation breaks the mesh into readable relief.
  const lit = sunFacing >= 0
    ? mixColor(base, '#ffb37a', sunFacing * 0.22)
    : mixColor(base, '#33275e', -sunFacing * 0.38);
  const faceted = facet > 0 ? mixColor(lit, '#ffffff', facet) : mixColor(lit, '#14102e', -facet);
  return mixColor(faceted, '#2a2350', dusk * 0.28);
}

// Draw every island mesh, faces painter-sorted far to near.
export function drawIslands(ctx, cam, plane, dusk) {
  const drawList = [];
  for (const island of ISLANDS) {
    const dist = Math.hypot(plane.x - island.x, plane.z - island.z);
    if (dist > 10500) continue;
    for (const face of islandMesh(island)) {
      const projected = [];
      let depthSum = 0;
      let visible = true;
      for (const pt of face.pts) {
        const p = cam.project(pt.x, pt.y, pt.z);
        if (!p) { visible = false; break; }
        projected.push(p);
        depthSum += p.depth;
      }
      if (!visible) continue;
      const depth = depthSum / 4;
      if (depth > 11000) continue;
      const minX = Math.min(...projected.map((p) => p.x));
      const maxX = Math.max(...projected.map((p) => p.x));
      if (maxX < -60 || minX > VIEW_W + 60) continue;
      // Cheap sun-facing estimate from face centre relative to island centre.
      const sunFacing = Math.max(-1, Math.min(1, ((face.cx - island.x) * -0.52 + (face.cz - island.z) * 0.85) / island.r));
      const facet = (Math.sin(face.cx * 0.021 + face.cz * 0.017 + island.seed) * 0.5) * 0.09;
      drawList.push({ projected, depth, color: landColor(face.cy, face.ring, sunFacing, dusk, facet, island.h) });
    }
  }
  drawList.sort((a, b) => b.depth - a.depth);
  for (const face of drawList) {
    ctx.fillStyle = face.color;
    ctx.beginPath();
    ctx.moveTo(face.projected[0].x, face.projected[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(face.projected[i].x, face.projected[i].y);
    ctx.closePath();
    ctx.fill();
  }
}

// One airstrip: dark tarmac, threshold bars, centreline, edge lamps, PAPI.
export function drawRunway(ctx, cam, runway, time, isTarget) {
  const fx = Math.sin(runway.heading);
  const fz = Math.cos(runway.heading);
  const rx = fz;
  const rz = -fx;
  const corner = (along, across) => cam.project(
    runway.x + fx * along + rx * across,
    runway.elev + 0.35,
    runway.z + fz * along + rz * across,
  );
  const hl = runway.length / 2;
  const hw = runway.width / 2;
  const quad = [corner(-hl, -hw), corner(-hl, hw), corner(hl, hw), corner(hl, -hw)];
  if (quad.some((p) => !p)) return;
  const depth = quad.reduce((s, p) => s + p.depth, 0) / 4;
  if (depth > 9000) return;

  // Apron glow so the strip reads from miles out at dusk.
  ctx.fillStyle = isTarget ? 'rgba(255,190,90,0.20)' : 'rgba(255,170,110,0.10)';
  const apron = [corner(-hl - 26, -hw - 20), corner(-hl - 26, hw + 20), corner(hl + 26, hw + 20), corner(hl + 26, -hw - 20)];
  if (apron.every(Boolean)) {
    ctx.beginPath();
    ctx.moveTo(apron[0].x, apron[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(apron[i].x, apron[i].y);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#33313e';
  ctx.beginPath();
  ctx.moveTo(quad[0].x, quad[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(quad[i].x, quad[i].y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,170,0.8)';
  ctx.lineWidth = Math.max(1, 130 * quad[0].scale * 0.02);
  ctx.stroke();

  // Threshold piano keys at both ends.
  ctx.fillStyle = '#f4ead2';
  for (const end of [-hl + 14, hl - 14]) {
    for (let k = -2; k <= 2; k++) {
      const a = corner(end - 11, k * (runway.width / 6) - 2.2);
      const b = corner(end + 11, k * (runway.width / 6) + 2.2);
      if (!a || !b) continue;
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(2, Math.abs(b.x - a.x)), Math.max(2, Math.abs(b.y - a.y)));
    }
  }
  // Centreline dashes.
  for (let along = -hl + 60; along < hl - 40; along += 52) {
    const a = corner(along, 0);
    const b = corner(along + 26, 0);
    if (!a || !b) continue;
    ctx.strokeStyle = 'rgba(250,240,210,0.9)';
    ctx.lineWidth = Math.max(1.5, 3.4 * a.scale);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // Edge lamps, amber and steady; target strip pulses gently.
  const pulse = isTarget ? 0.75 + 0.25 * Math.sin(time * 4) : 1;
  for (let along = -hl; along <= hl; along += 55) {
    for (const side of [-1, 1]) {
      const p = corner(along, side * (hw + 4));
      if (!p) continue;
      const r = Math.max(1.6, 3.2 * p.scale);
      ctx.fillStyle = `rgba(255,190,90,${0.85 * pulse})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y - r, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Palms and pines: trunk plus frond star, sized by perspective.
export function drawTrees(ctx, cam, trees, plane) {
  for (const tree of trees) {
    const dist = Math.hypot(tree.x - plane.x, tree.z - plane.z);
    if (dist > 3000) continue;
    const base = cam.project(tree.x, tree.y, tree.z);
    if (!base || base.x < -30 || base.x > VIEW_W + 30 || base.y < -40 || base.y > VIEW_H + 20) continue;
    const h = 15 * tree.scale * base.scale;
    if (h < 3) continue;
    const topX = base.x + tree.lean * h;
    const topY = base.y - h;
    ctx.strokeStyle = '#4a3626';
    ctx.lineWidth = Math.max(1, 1.8 * base.scale);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(base.x + tree.lean * h * 0.4, base.y - h * 0.6, topX, topY);
    ctx.stroke();
    ctx.strokeStyle = tree.tone > 0.5 ? '#2e6b45' : '#3a7d4c';
    ctx.lineWidth = Math.max(1, 2.0 * base.scale);
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2 + tree.lean * 4;
      const fx = topX + Math.cos(ang) * h * 0.52;
      const fy = topY + Math.sin(ang) * h * 0.16 + h * 0.20;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX + Math.cos(ang) * h * 0.34, topY - h * 0.16, fx, fy);
      ctx.stroke();
    }
  }
}

// Harbour houses with lit windows — the town lights that say "people live here".
export function drawHouses(ctx, cam, houses, plane, dusk) {
  const sorted = houses
    .map((house) => ({ house, dist: Math.hypot(house.x - plane.x, house.z - plane.z) }))
    .filter((entry) => entry.dist < 3400)
    .sort((a, b) => b.dist - a.dist);
  for (const { house } of sorted) {
    const base = cam.project(house.x, house.y, house.z);
    if (!base || base.x < -60 || base.x > VIEW_W + 60 || base.y > VIEW_H + 30) continue;
    const w = house.w * base.scale;
    const h = house.height * base.scale;
    if (w < 3) continue;
    ctx.fillStyle = house.warm > 0.5 ? '#8a6a58' : '#77657a';
    ctx.fillRect(base.x - w / 2, base.y - h, w, h);
    ctx.fillStyle = '#4c3049';
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.62, base.y - h);
    ctx.lineTo(base.x, base.y - h - w * 0.34);
    ctx.lineTo(base.x + w * 0.62, base.y - h);
    ctx.closePath();
    ctx.fill();
    // Windows glow harder as dusk deepens.
    ctx.fillStyle = `rgba(255,205,110,${0.55 + dusk * 0.45})`;
    const cols = Math.max(1, Math.floor(w / 9));
    for (let i = 0; i < cols; i++) {
      const wx = base.x - w / 2 + (i + 0.5) * (w / cols) - 1.6;
      ctx.fillRect(wx, base.y - h * 0.62, 3.2, 4.2);
      if (h > 16) ctx.fillRect(wx, base.y - h * 0.30, 3.2, 4.2);
    }
  }
}

// Lamp glows and boat riding lights: small warm dots with halos.
export function drawLampsAndBoats(ctx, cam, lamps, boats, plane, time) {
  for (const boat of boats) {
    const dist = Math.hypot(boat.x - plane.x, boat.z - plane.z);
    if (dist > 5200) continue;
    const p = cam.project(boat.x, 1.5, boat.z);
    if (!p || p.x < -40 || p.x > VIEW_W + 40 || p.y > VIEW_H + 10) continue;
    const w = 26 * boat.scale * p.scale;
    if (w > 4) {
      ctx.fillStyle = '#2c2a3e';
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y);
      ctx.lineTo(p.x + w / 2, p.y);
      ctx.lineTo(p.x + w * 0.34, p.y + w * 0.16);
      ctx.lineTo(p.x - w * 0.34, p.y + w * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,230,210,0.75)';
      ctx.lineWidth = Math.max(1, p.scale);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - w * 0.85);
      ctx.stroke();
    }
    const blink = 0.55 + 0.45 * Math.sin(time * 2 + boat.phase);
    ctx.fillStyle = `rgba(255,220,150,${blink})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - Math.max(3, w * 0.85), Math.max(1.6, 2.6 * p.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const lamp of lamps) {
    if (lamp.strip) continue; // strip lamps are drawn with the runway
    const dist = Math.hypot(lamp.x - plane.x, lamp.z - plane.z);
    if (dist > 3600) continue;
    const p = cam.project(lamp.x, lamp.y, lamp.z);
    if (!p || p.x < -20 || p.x > VIEW_W + 20 || p.y > VIEW_H + 10) continue;
    const r = Math.max(1.4, 2.4 * p.scale);
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 5);
    halo.addColorStop(0, 'rgba(255,205,120,0.75)');
    halo.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(p.x - r * 5, p.y - r * 5, r * 10, r * 10);
    ctx.fillStyle = '#ffe2a8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// A wind ring: glowing hoop facing the pilot, gold when it is the next gate.
export function drawRing(ctx, cam, ring, state, time) {
  const centre = cam.project(ring.x, ring.y, ring.z);
  if (!centre) return null;
  const radiusPx = ring.r * centre.scale;
  if (radiusPx < 3) {
    // Far away: a beacon dot so the route still reads.
    ctx.fillStyle = state === 'next' ? '#ffd166' : 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, 4, 0, Math.PI * 2);
    ctx.fill();
    return centre;
  }
  const pulse = state === 'next' ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
  const r = radiusPx * pulse;
  const colour = state === 'next' ? '#ffd166' : state === 'done' ? '#7be0a3' : '#cfe6ff';
  const alpha = state === 'future' ? 0.5 : 0.95;

  ctx.globalAlpha = alpha * 0.16;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(3, r * 0.055);
  ctx.shadowColor = colour;
  ctx.shadowBlur = state === 'next' ? 26 : 10;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Lantern beads around the hoop.
  const beads = 12;
  for (let i = 0; i < beads; i++) {
    const ang = (i / beads) * Math.PI * 2 + time * (state === 'next' ? 0.7 : 0.15);
    const bx = centre.x + Math.cos(ang) * r;
    const by = centre.y + Math.sin(ang) * r;
    ctx.fillStyle = i % 2 ? '#fff3cf' : colour;
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(2, r * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return centre;
}

// Parcel drop zone: painted harbour cross with a light pillar.
export function drawDropZone(ctx, cam, zone, time) {
  const centre = cam.project(zone.x, 2, zone.z);
  if (!centre) return;
  const r = zone.r * centre.scale;
  if (r > 6) {
    ctx.strokeStyle = 'rgba(255,209,102,0.95)';
    ctx.lineWidth = Math.max(2.5, r * 0.05);
    ctx.beginPath();
    ctx.ellipse(centre.x, centre.y, r, r * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(centre.x - r * 0.7, centre.y);
    ctx.lineTo(centre.x + r * 0.7, centre.y);
    ctx.moveTo(centre.x, centre.y - r * 0.24);
    ctx.lineTo(centre.x, centre.y + r * 0.24);
    ctx.stroke();
  }
  const top = cam.project(zone.x, zone.maxHeight, zone.z);
  if (top) {
    const grad = ctx.createLinearGradient(0, top.y, 0, centre.y);
    grad.addColorStop(0, 'rgba(255,209,102,0)');
    grad.addColorStop(1, `rgba(255,209,102,${0.30 + 0.12 * Math.sin(time * 3)})`);
    ctx.fillStyle = grad;
    const w = Math.max(6, r * 0.5);
    ctx.fillRect(centre.x - w / 2, top.y, w, centre.y - top.y);
  }
}

// Soft blob shadow of the plane on land or water, for height judgement.
export function drawPlaneShadow(ctx, cam, plane) {
  const groundY = Math.max(0, terrainHeight(plane.x, plane.z));
  const p = cam.project(plane.x, groundY + 0.4, plane.z);
  if (!p) return;
  const heightAbove = Math.max(0, plane.y - groundY);
  const size = Math.min(120, Math.max(6, 30 * p.scale * (1 + heightAbove / 260)));
  ctx.fillStyle = `rgba(10,8,30,${Math.max(0.08, 0.42 - heightAbove / 700)})`;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, size, size * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
}

export { RUNWAYS };
