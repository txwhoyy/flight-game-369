// Chase-view renderer: projected island terrain, volcano, runways, target
// rings, clouds and the player's aircraft, all drawn on one 2D canvas.

import { AIRSTRIPS, LIVERIES, TARGET_RINGS } from "./world-data.js";
import { headingVector } from "./flight-model.js";

const SKIES = {
  morning: { top: "#2f7fc4", mid: "#79b7d9", low: "#f7d9a0", sea: "#17617e", seaFar: "#3d93ad", sun: "#fff3c4" },
  sunset: { top: "#35406e", mid: "#c96f4a", low: "#ffd29a", sea: "#274b63", seaFar: "#7a6a72", sun: "#ffe9b0" },
  golden: { top: "#4a86b8", mid: "#a8c8d8", low: "#ffe3ae", sea: "#1b6a7d", seaFar: "#55a3ad", sun: "#fff7cf" },
  noon: { top: "#1f6fb8", mid: "#6fc3e7", low: "#dff4f2", sea: "#0f6f8c", seaFar: "#35a6bd", sun: "#ffffff" },
};

function hash(n) {
  const value = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function makeProjector(width, height, state) {
  const forward = headingVector(state.heading);
  const right = { x: Math.cos(state.heading), z: Math.sin(state.heading) };
  const chase = [175, 92, 330][state.camera % 3];
  const lift = [58, 24, 150][state.camera % 3];
  const camX = state.x - forward.x * chase;
  const camZ = state.z - forward.z * chase;
  const camY = state.altitude + lift;
  const focal = height * 1.02;
  const horizon = height * (0.46 + state.pitch * 0.55);
  const bank = -state.roll * 0.42;
  const cosB = Math.cos(bank);
  const sinB = Math.sin(bank);
  return function project(x, y, z) {
    const dx = x - camX;
    const dz = z - camZ;
    const ahead = dx * forward.x + dz * forward.z;
    if (ahead < 24) return null;
    const side = dx * right.x + dz * right.z;
    const rawX = width / 2 + (side / ahead) * focal;
    const rawY = horizon - ((y - camY) / ahead) * focal;
    const ox = rawX - width / 2;
    const oy = rawY - height / 2;
    return {
      x: width / 2 + ox * cosB - oy * sinB,
      y: height / 2 + ox * sinB + oy * cosB,
      ahead,
      scale: focal / ahead,
    };
  };
}

function polygon(ctx, points, fill) {
  if (points.some((point) => !point)) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSkyAndSea(ctx, width, height, state, sky) {
  const horizon = height * (0.46 + state.pitch * 0.55);
  const skyGradient = ctx.createLinearGradient(0, 0, 0, horizon + 40);
  skyGradient.addColorStop(0, sky.top);
  skyGradient.addColorStop(0.62, sky.mid);
  skyGradient.addColorStop(1, sky.low);
  ctx.fillStyle = skyGradient;
  ctx.fillRect(0, 0, width, height);
  const seaGradient = ctx.createLinearGradient(0, horizon, 0, height);
  seaGradient.addColorStop(0, sky.seaFar);
  seaGradient.addColorStop(0.35, sky.sea);
  seaGradient.addColorStop(1, "#0a3d55");
  ctx.fillStyle = seaGradient;
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  ctx.lineTo(width, horizon - state.roll * 90);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
  // Sun with a soft halo, placed off the nose so the cover shot reads at once.
  const sunX = width * 0.74 - state.roll * 120;
  const sunY = height * 0.17;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
  halo.addColorStop(0, "rgba(255,246,200,.95)");
  halo.addColorStop(0.25, "rgba(255,226,150,.45)");
  halo.addColorStop(1, "rgba(255,226,150,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.fillStyle = sky.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
  ctx.fill();
}

function drawClouds(ctx, width, height, state, project) {
  ctx.save();
  for (let i = 0; i < 42; i += 1) {
    const angle = hash(i + 3) * Math.PI * 2;
    const radius = 1800 + hash(i + 40) * 9000;
    const x = Math.cos(angle) * radius;
    const z = -5200 + Math.sin(angle) * radius;
    const y = 620 + hash(i + 80) * 520;
    const point = project(x, y, z);
    if (!point || point.x < -220 || point.x > width + 220) continue;
    const size = Math.min(150, Math.max(16, point.scale * 260));
    ctx.fillStyle = `rgba(255,255,255,${0.20 + hash(i) * 0.22})`;
    for (const [ox, oy, r] of [[0, 0, 1], [-0.8, 0.16, 0.68], [0.82, 0.14, 0.74], [0.25, -0.3, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(point.x + ox * size, point.y + oy * size * 0.42, size * r, size * r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function terrainColour(strip, heightRatio, shade) {
  if (heightRatio < 0.06) return shade > 0.5 ? "#ecd9a3" : "#dfc98f";
  if (strip.volcano && heightRatio > 0.55) return shade > 0.5 ? "#5a4238" : "#46322c";
  if (heightRatio > 0.78) return shade > 0.5 ? "#8d8578" : "#776f63";
  if (heightRatio > 0.48) return shade > 0.5 ? "#5d8a4e" : "#4c7742";
  return shade > 0.5 ? "#77a856" : "#63934a";
}

function drawIsland(ctx, strip, stripIndex, project, state) {
  const segments = 20;
  const rings = [1, 0.78, 0.55, 0.34, 0.16, 0.001];
  const rows = rings.map((fraction, ringIndex) => {
    const row = [];
    for (let segment = 0; segment < segments; segment += 1) {
      const angle = (segment / segments) * Math.PI * 2;
      const wobble = 0.82 + hash(stripIndex * 97 + segment * 13) * 0.34;
      const radius = strip.radius * fraction * wobble;
      const x = strip.x + Math.cos(angle) * radius;
      const z = strip.z + Math.sin(angle) * radius;
      const profile = Math.pow(1 - fraction, strip.volcano ? 1.25 : 1.7);
      const y = fraction > 0.96 ? 2 : 8 + strip.peak * profile;
      row.push({ point: project(x, y, z), ratio: profile, x, y, z });
    }
    return row;
  });
  // Foam collar where the island meets the lagoon.
  ctx.save();
  ctx.strokeStyle = "rgba(240,255,252,.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  let started = false;
  for (const cell of rows[0]) {
    if (!cell.point) continue;
    if (!started) { ctx.moveTo(cell.point.x, cell.point.y); started = true; }
    else ctx.lineTo(cell.point.x, cell.point.y);
  }
  if (started) { ctx.closePath(); ctx.stroke(); }
  ctx.restore();

  for (let ringIndex = 0; ringIndex < rows.length - 1; ringIndex += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const next = (segment + 1) % segments;
      const a = rows[ringIndex][segment];
      const b = rows[ringIndex][next];
      const c = rows[ringIndex + 1][next];
      const d = rows[ringIndex + 1][segment];
      const shade = hash(stripIndex * 31 + ringIndex * 7 + segment);
      polygon(ctx, [a.point, b.point, c.point], terrainColour(strip, (a.ratio + c.ratio) / 2, shade));
      polygon(ctx, [a.point, c.point, d.point], terrainColour(strip, (a.ratio + d.ratio) / 2, 1 - shade));
    }
  }
  if (strip.volcano) drawVolcanoDetails(ctx, strip, project, state);
  drawHarbour(ctx, strip, stripIndex, project);
}

function drawVolcanoDetails(ctx, strip, project, state) {
  const crater = project(strip.x, strip.peak + 14, strip.z);
  if (!crater) return;
  const size = Math.max(4, crater.scale * 190);
  ctx.fillStyle = "#ff7a2f";
  ctx.beginPath();
  ctx.ellipse(crater.x, crater.y, size, size * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.ellipse(crater.x, crater.y, size * 0.55, size * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  // Lava ribbons running down the cone toward the sea.
  ctx.strokeStyle = "rgba(255,106,42,.55)";
  ctx.lineCap = "round";
  for (const side of [-0.45, 0.05, 0.5]) {
    const foot = project(strip.x + side * strip.radius * 0.8, 30, strip.z + strip.radius * 0.55);
    if (!foot) continue;
    ctx.lineWidth = Math.max(1.2, crater.scale * 13);
    ctx.beginPath();
    ctx.moveTo(crater.x, crater.y);
    ctx.quadraticCurveTo((crater.x + foot.x) / 2 + side * 30, (crater.y + foot.y) / 2, foot.x, foot.y);
    ctx.stroke();
  }
  // Ash plume drifting sideways, a hazard the brief warns about.
  for (let puff = 0; puff < 7; puff += 1) {
    const drift = (state.time * 18 + puff * 90) % 640;
    const point = project(strip.x + drift, strip.peak + 90 + puff * 42, strip.z - puff * 30);
    if (!point) continue;
    const radius = Math.max(6, point.scale * (120 + puff * 55));
    ctx.fillStyle = `rgba(88,78,76,${0.34 - puff * 0.035})`;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radius, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function runwayCorners(strip) {
  const heading = strip.heading * Math.PI / 180;
  const forward = headingVector(heading);
  const right = { x: Math.cos(heading), z: Math.sin(heading) };
  const halfLength = strip.length / 2;
  const halfWidth = 27;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([along, side]) => ({
    x: strip.x + forward.x * along * halfLength + right.x * side * halfWidth,
    z: strip.z + forward.z * along * halfLength + right.z * side * halfWidth,
    y: 30,
  }));
}

function drawRunway(ctx, strip, project, isNext) {
  const corners = runwayCorners(strip).map((corner) => project(corner.x, corner.y, corner.z));
  polygon(ctx, corners, isNext ? "#3c4650" : "#46505a");
  const heading = strip.heading * Math.PI / 180;
  const forward = headingVector(heading);
  const right = { x: Math.cos(heading), z: Math.sin(heading) };
  // Threshold bars and centreline dashes, so a landing strip reads instantly.
  for (let dash = -4; dash <= 4; dash += 1) {
    const along = dash * strip.length / 10;
    const a = project(strip.x + forward.x * along, 31, strip.z + forward.z * along);
    const b = project(strip.x + forward.x * (along + 26), 31, strip.z + forward.z * (along + 26));
    if (!a || !b) continue;
    ctx.strokeStyle = "rgba(255,250,230,.92)";
    ctx.lineWidth = Math.max(1, a.scale * 5);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const end of [-1, 1]) {
    for (let bar = -2; bar <= 2; bar += 1) {
      const baseX = strip.x + forward.x * end * (strip.length / 2 - 34) + right.x * bar * 10;
      const baseZ = strip.z + forward.z * end * (strip.length / 2 - 34) + right.z * bar * 10;
      const a = project(baseX, 31, baseZ);
      const b = project(baseX + forward.x * 34, 31, baseZ + forward.z * 34);
      if (!a || !b) continue;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1, a.scale * 4);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // Edge lights: amber lamps the pilot can pick out on final approach.
  for (let lamp = -5; lamp <= 5; lamp += 1) {
    for (const side of [-1, 1]) {
      const point = project(
        strip.x + forward.x * lamp * strip.length / 11 + right.x * side * 34,
        34,
        strip.z + forward.z * lamp * strip.length / 11 + right.z * side * 34,
      );
      if (!point) continue;
      ctx.fillStyle = isNext ? "#ffd166" : "rgba(255,209,102,.65)";
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(1.2, point.scale * 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawHarbour(ctx, strip, stripIndex, project) {
  // A few roofed sheds, a jetty and a striped lighthouse beside each strip.
  for (let shed = 0; shed < 5; shed += 1) {
    const x = strip.x + (hash(stripIndex * 17 + shed) - 0.5) * strip.radius * 0.9;
    const z = strip.z + strip.radius * 0.34 + shed * 26;
    const base = project(x, 26, z);
    if (!base || base.ahead > 6500) continue;
    const size = Math.max(2, base.scale * 54);
    ctx.fillStyle = shed % 2 ? "#f2e3c2" : "#d9e6ea";
    ctx.fillRect(base.x - size / 2, base.y - size * 0.55, size, size * 0.55);
    ctx.fillStyle = shed % 2 ? "#b5503c" : "#2a7f8f";
    ctx.beginPath();
    ctx.moveTo(base.x - size * 0.62, base.y - size * 0.55);
    ctx.lineTo(base.x, base.y - size * 0.95);
    ctx.lineTo(base.x + size * 0.62, base.y - size * 0.55);
    ctx.closePath();
    ctx.fill();
  }
  const light = project(strip.x + strip.radius * 0.72, 30, strip.z + strip.radius * 0.42);
  if (light && light.ahead < 8000) {
    const size = Math.max(3, light.scale * 120);
    for (let band = 0; band < 4; band += 1) {
      ctx.fillStyle = band % 2 ? "#f7f3e8" : "#c94f42";
      ctx.fillRect(light.x - size * 0.11, light.y - size * (band + 1) / 4, size * 0.22, size / 4);
    }
    ctx.fillStyle = "#ffe9a8";
    ctx.beginPath();
    ctx.arc(light.x, light.y - size * 1.06, Math.max(2, size * 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
  // Palm and pine silhouettes scattered on the green slopes.
  for (let tree = 0; tree < 26; tree += 1) {
    const angle = hash(stripIndex * 53 + tree * 3) * Math.PI * 2;
    const radius = strip.radius * (0.42 + hash(tree + stripIndex) * 0.45);
    const x = strip.x + Math.cos(angle) * radius;
    const z = strip.z + Math.sin(angle) * radius;
    const point = project(x, 60 + hash(tree * 7) * strip.peak * 0.3, z);
    if (!point || point.ahead > 5200) continue;
    const size = Math.min(34, Math.max(2, point.scale * 30));
    ctx.fillStyle = "rgba(35,84,45,.9)";
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - size);
    ctx.lineTo(point.x - size * 0.42, point.y);
    ctx.lineTo(point.x + size * 0.42, point.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTargetRings(ctx, state, project) {
  const ordered = TARGET_RINGS
    .map((ring, index) => ({ ring, index, distance: Math.hypot(ring.x - state.x, ring.z - state.z) }))
    .sort((a, b) => b.distance - a.distance);
  for (const { ring, index } of ordered) {
    if (Math.hypot(ring.x - state.x, ring.z - state.z) > 9000) continue;
    const isNext = index === state.ringIndex % TARGET_RINGS.length;
    const right = { x: Math.cos(ring.heading), z: Math.sin(ring.heading) };
    const points = [];
    for (let step = 0; step <= 28; step += 1) {
      const angle = (step / 28) * Math.PI * 2;
      const point = project(
        ring.x + right.x * Math.cos(angle) * ring.radius,
        ring.height + Math.sin(angle) * ring.radius,
        ring.z + right.z * Math.cos(angle) * ring.radius,
      );
      if (point) points.push(point);
    }
    if (points.length < 8) continue;
    const pulse = isNext ? 0.75 + Math.sin(state.time * 5) * 0.25 : 0.4;
    ctx.save();
    ctx.strokeStyle = isNext ? `rgba(255,190,64,${pulse})` : "rgba(94,234,212,.5)";
    ctx.lineWidth = Math.max(2, points[0].scale * (isNext ? 17 : 10));
    ctx.shadowColor = isNext ? "#ffb84d" : "#2dd4bf";
    ctx.shadowBlur = isNext ? 22 : 8;
    ctx.beginPath();
    points.forEach((point, i) => (i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)));
    ctx.stroke();
    ctx.restore();
    if (isNext) {
      const centre = project(ring.x, ring.height, ring.z);
      if (centre) {
        ctx.fillStyle = "#fff7e6";
        ctx.font = `800 ${Math.max(13, Math.min(26, centre.scale * 44))}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(`RING ${ring.id} / 36`, centre.x, centre.y - ring.radius * centre.scale - 14);
      }
    }
  }
}

function drawSeaGrid(ctx, width, height, state, project) {
  ctx.save();
  ctx.strokeStyle = "rgba(220,248,255,.16)";
  ctx.lineWidth = 1;
  const baseX = Math.round(state.x / 600) * 600;
  const baseZ = Math.round(state.z / 600) * 600;
  for (let offset = -3600; offset <= 3600; offset += 600) {
    for (const vertical of [true, false]) {
      ctx.beginPath();
      let started = false;
      for (let step = -3600; step <= 3600; step += 600) {
        const point = vertical
          ? project(baseX + offset, 0, baseZ + step)
          : project(baseX + step, 0, baseZ + offset);
        if (!point) { started = false; continue; }
        if (!started) { ctx.moveTo(point.x, point.y); started = true; }
        else ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawWorld(ctx, width, height, state) {
  const sky = SKIES[state.skyMode] || SKIES.morning;
  const project = makeProjector(width, height, state);
  drawSkyAndSea(ctx, width, height, state, sky);
  drawClouds(ctx, width, height, state, project);
  drawSeaGrid(ctx, width, height, state, project);
  const islands = AIRSTRIPS
    .map((strip, index) => ({ strip, index, distance: Math.hypot(strip.x - state.x, strip.z - state.z) }))
    .sort((a, b) => b.distance - a.distance);
  for (const { strip, index } of islands) {
    drawIsland(ctx, strip, index, project, state);
    drawRunway(ctx, strip, project, index === (state.ringIndex % AIRSTRIPS.length));
  }
  drawTargetRings(ctx, state, project);
  return project;
}

export function drawAircraft(ctx, width, height, state) {
  const livery = LIVERIES[state.livery % LIVERIES.length];
  const shakeX = state.shake * Math.sin(state.time * 47) * 5;
  const shakeY = state.shake * Math.cos(state.time * 39) * 4;
  const cx = width / 2 + shakeX;
  const cy = height * 0.70 + shakeY - state.pitch * 46;
  const scale = [1, 1.45, 0.72][state.camera % 3];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll * 0.82);
  // Foreshorten the airframe vertically: a chase camera sees the fuselage
  // receding away, not standing upright like a rocket on a pad.
  ctx.scale(scale * 1.1, scale * 0.64);
  // Soft shadow ellipse far below the airframe, grounding it over the sea.
  ctx.fillStyle = "rgba(4,32,48,.28)";
  ctx.beginPath();
  ctx.ellipse(0, 150, 190, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  // Main wing, swept and tapered, with livery tips and aileron lines.
  for (const side of [-1, 1]) {
    const wing = ctx.createLinearGradient(0, 0, side * 300, 0);
    wing.addColorStop(0, livery.body);
    wing.addColorStop(0.72, livery.wing);
    wing.addColorStop(1, livery.accent);
    ctx.fillStyle = wing;
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.lineTo(side * 302, 34);
    ctx.lineTo(side * 316, 58);
    ctx.lineTo(side * 286, 76);
    ctx.lineTo(side * 34, 44);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(20,35,48,.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.5)";
    ctx.beginPath();
    ctx.moveTo(side * 120, 20);
    ctx.lineTo(side * 268, 52);
    ctx.stroke();
    // Navigation light: red to port, green to starboard, both lit.
    ctx.fillStyle = side < 0 ? "#ff4d4d" : "#3dff7a";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(side * 308, 56, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  // Fuselage seen from behind and above: tail low, nose reaching away.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, livery.wing);
  body.addColorStop(0.42, livery.body);
  body.addColorStop(0.58, "#ffffff");
  body.addColorStop(1, livery.wing);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -178);
  ctx.quadraticCurveTo(38, -150, 42, -72);
  ctx.quadraticCurveTo(44, 28, 26, 118);
  ctx.quadraticCurveTo(12, 150, 0, 152);
  ctx.quadraticCurveTo(-12, 150, -26, 118);
  ctx.quadraticCurveTo(-44, 28, -42, -72);
  ctx.quadraticCurveTo(-38, -150, 0, -178);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,35,48,.4)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Livery stripe running the length of the spine.
  ctx.fillStyle = livery.stripe;
  ctx.beginPath();
  ctx.moveTo(-7, -168);
  ctx.lineTo(7, -168);
  ctx.lineTo(5, 128);
  ctx.lineTo(-5, 128);
  ctx.closePath();
  ctx.fill();
  // Glass canopy with a lit instrument glow spilling from the cockpit.
  const glass = ctx.createLinearGradient(0, -118, 0, -28);
  glass.addColorStop(0, "#eaf9ff");
  glass.addColorStop(0.55, livery.glass);
  glass.addColorStop(1, "#2b6f8e");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -72, 27, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = livery.accent;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,214,120,.9)";
  ctx.beginPath();
  ctx.ellipse(0, -34, 17, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Engine cowl and blurred propeller disc at the nose.
  ctx.fillStyle = livery.accent;
  ctx.beginPath();
  ctx.ellipse(0, -166, 30, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(0, -182);
  ctx.rotate(state.propAngle % Math.PI);
  ctx.fillStyle = "rgba(30,40,52,.34)";
  ctx.beginPath();
  ctx.ellipse(0, 0, 104, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.28)";
  ctx.beginPath();
  ctx.ellipse(0, 0, 104, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#f7f3e8";
  ctx.beginPath();
  ctx.arc(0, -182, 9, 0, Math.PI * 2);
  ctx.fill();
  // Tailplane and tall fin carrying the livery accent.
  for (const side of [-1, 1]) {
    ctx.fillStyle = livery.wing;
    ctx.beginPath();
    ctx.moveTo(side * 10, 112);
    ctx.lineTo(side * 118, 132);
    ctx.lineTo(side * 112, 150);
    ctx.lineTo(side * 12, 140);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = livery.accent;
  ctx.beginPath();
  ctx.moveTo(-6, 148);
  ctx.quadraticCurveTo(-4, 74, 10, 58);
  ctx.quadraticCurveTo(24, 92, 14, 148);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = livery.stripe;
  ctx.font = "900 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SKY", 4, 122);
  // Landing gear legs and wheels when the gear is down.
  if (state.gearDown) {
    ctx.strokeStyle = "#26313c";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 34, 52);
      ctx.lineTo(side * 58, 112);
      ctx.stroke();
      ctx.fillStyle = "#151b21";
      ctx.beginPath();
      ctx.ellipse(side * 60, 122, 13, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#cfd8de";
      ctx.beginPath();
      ctx.arc(side * 60, 122, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Exhaust wisps trailing from the cowl.
  ctx.strokeStyle = "rgba(255,255,255,.35)";
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 30, -138);
    ctx.quadraticCurveTo(side * 52, -60, side * 44, 30);
    ctx.stroke();
  }
  ctx.restore();
}
