// HUD and lit cockpit instruments: altitude, speed and heading are always on
// screen, with fuel, damage, mission progress and a compass tape.

import { LIVERIES, MISSIONS, WORLD_COUNTS } from "./world-data.js";
import { STALL_SPEED, headingDegrees, nextObjective } from "./flight-model.js";

function panel(ctx, x, y, width, height, radius = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = "rgba(6,24,38,.78)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function readout(ctx, x, y, label, value, unit, colour = "#fff7e6") {
  ctx.textAlign = "left";
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.fillText(label, x, y);
  ctx.fillStyle = colour;
  ctx.font = "900 34px system-ui, sans-serif";
  ctx.fillText(value, x, y + 36);
  const width = ctx.measureText(value).width;
  ctx.font = "700 14px system-ui, sans-serif";
  ctx.fillStyle = "#cfe8f2";
  ctx.fillText(unit, x + width + 7, y + 36);
}

function gauge(ctx, cx, cy, radius, fraction, label, value, colour) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#0d2233";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,.8)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  for (let tick = 0; tick <= 10; tick += 1) {
    const angle = Math.PI * 0.75 + tick / 10 * Math.PI * 1.5;
    ctx.strokeStyle = tick % 5 === 0 ? "#fff7e6" : "rgba(255,247,230,.45)";
    ctx.lineWidth = tick % 5 === 0 ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * radius * 0.82, cy + Math.sin(angle) * radius * 0.82);
    ctx.lineTo(cx + Math.cos(angle) * radius * 0.94, cy + Math.sin(angle) * radius * 0.94);
    ctx.stroke();
  }
  const needle = Math.PI * 0.75 + Math.max(0, Math.min(1, fraction)) * Math.PI * 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.shadowColor = colour;
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needle) * radius * 0.76, cy + Math.sin(needle) * radius * 0.76);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.fillText(label, cx, cy + radius * 0.58);
  ctx.fillStyle = "#fff7e6";
  ctx.font = "900 17px system-ui, sans-serif";
  ctx.fillText(value, cx, cy + radius * 0.58 + 19);
  ctx.restore();
}

function attitudeBall(ctx, cx, cy, radius, state) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.roll);
  const pitchOffset = state.pitch * radius * 1.5;
  ctx.fillStyle = "#57a8d8";
  ctx.fillRect(-radius, -radius + pitchOffset, radius * 2, radius);
  ctx.fillStyle = "#8a6844";
  ctx.fillRect(-radius, pitchOffset, radius * 2, radius);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-radius, pitchOffset - 1.5, radius * 2, 3);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,217,138,.85)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.62, cy);
  ctx.lineTo(cx - radius * 0.2, cy);
  ctx.lineTo(cx, cy + radius * 0.16);
  ctx.lineTo(cx + radius * 0.2, cy);
  ctx.lineTo(cx + radius * 0.62, cy);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "700 11px system-ui, sans-serif";
  ctx.fillText("ATTITUDE", cx, cy + radius + 16);
  ctx.restore();
}

function compassTape(ctx, width, state) {
  const tapeWidth = 430;
  const x = width / 2 - tapeWidth / 2;
  panel(ctx, x, 16, tapeWidth, 52, 12);
  const heading = headingDegrees(state.heading);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, 20, tapeWidth - 8, 44, 9);
  ctx.clip();
  ctx.textAlign = "center";
  for (let offset = -60; offset <= 60; offset += 10) {
    const mark = ((heading + offset) % 360 + 360) % 360;
    const markX = width / 2 + offset * 3.4;
    const cardinal = { 0: "N", 90: "E", 180: "S", 270: "W" }[mark];
    ctx.fillStyle = cardinal ? "#ffd166" : "#cfe8f2";
    ctx.font = cardinal ? "900 20px system-ui, sans-serif" : "700 14px system-ui, sans-serif";
    ctx.fillText(cardinal || String(mark).padStart(3, "0"), markX, 49);
    ctx.fillRect(markX - 1, 54, 2, 8);
  }
  ctx.restore();
  ctx.fillStyle = "#ff8c69";
  ctx.beginPath();
  ctx.moveTo(width / 2 - 9, 16);
  ctx.lineTo(width / 2 + 9, 16);
  ctx.lineTo(width / 2, 30);
  ctx.closePath();
  ctx.fill();
}

function bar(ctx, x, y, width, fraction, colour, label, value) {
  ctx.textAlign = "left";
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillText(label, x, y);
  ctx.textAlign = "right";
  ctx.fillStyle = "#fff7e6";
  ctx.fillText(value, x + width, y);
  ctx.fillStyle = "rgba(255,255,255,.18)";
  ctx.beginPath();
  ctx.roundRect(x, y + 6, width, 10, 5);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y + 6, Math.max(8, width * Math.max(0, Math.min(1, fraction))), 10, 5);
  ctx.fill();
}

export function drawHud(ctx, width, height, state) {
  const knots = Math.round(state.speed * 1.94);
  const feet = Math.max(0, Math.round(state.altitude * 3.28));
  const heading = String(headingDegrees(state.heading)).padStart(3, "0");
  compassTape(ctx, width, state);

  // Primary flight readouts, top-left, large enough to read in a thumbnail.
  panel(ctx, 18, 16, 392, 104);
  readout(ctx, 36, 44, "ALTITUDE", feet.toLocaleString("en-US"), "ft");
  readout(ctx, 190, 44, "SPEED", String(knots), "kt", state.speed < STALL_SPEED ? "#ff7a6b" : "#fff7e6");
  readout(ctx, 300, 44, "HEADING", `${heading}°`, "");
  ctx.fillStyle = state.speed < STALL_SPEED ? "#ff7a6b" : "#8fe3ff";
  ctx.font = "800 15px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(
    state.speed < STALL_SPEED
      ? "STALL — nose down, throttle up"
      : `Vertical ${state.verticalSpeed >= 0 ? "+" : ""}${Math.round(state.verticalSpeed * 197)} ft/min · wind ${state.wind >= 0 ? "+" : ""}${state.wind.toFixed(1)} m/s`,
    36, 106,
  );

  // Mission card, top-right: the counts, the next ring, the mail leg.
  const objective = nextObjective(state);
  const mission = MISSIONS[Math.floor(state.ringIndex / 3) % MISSIONS.length];
  panel(ctx, width - 410, 16, 392, 132);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "900 21px system-ui, sans-serif";
  ctx.fillText("SKYHARBOR RUN", width - 392, 46);
  ctx.fillStyle = "#fff7e6";
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillText(`${WORLD_COUNTS.airstrips} airstrips · ${WORLD_COUNTS.targetRings} rings · ${WORLD_COUNTS.liveries} liveries`, width - 392, 72);
  ctx.fillStyle = "#8fe3ff";
  ctx.font = "800 17px system-ui, sans-serif";
  ctx.fillText(objective.label, width - 392, 98);
  ctx.fillStyle = "#cfe8f2";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText(`${mission.title} · cargo: ${mission.cargo}`, width - 392, 122);
  ctx.fillText(`Score ${state.score} · mail ${state.mail} · landings ${state.landings} · rings ${state.ringsThreaded}/36`, width - 392, 142);

  // Lit instrument panel across the bottom: five glowing gauges.
  const panelY = height - 132;
  panel(ctx, width / 2 - 360, panelY, 720, 118, 20);
  gauge(ctx, width / 2 - 286, panelY + 54, 42, state.speed / 118, "AIRSPEED", `${knots} kt`, "#8fe3ff");
  gauge(ctx, width / 2 - 168, panelY + 54, 42, Math.min(1, state.altitude / 900), "ALTIMETER", `${feet} ft`, "#ffd166");
  attitudeBall(ctx, width / 2 - 44, panelY + 50, 40, state);
  gauge(ctx, width / 2 + 82, panelY + 54, 42, headingDegrees(state.heading) / 360, "COMPASS", `${heading}°`, "#7fe7dc");
  gauge(ctx, width / 2 + 200, panelY + 54, 42, state.throttle, "THROTTLE", `${Math.round(state.throttle * 100)}%`, "#ffb84d");
  gauge(ctx, width / 2 + 306, panelY + 54, 36, state.fuel / 100, "FUEL", `${Math.round(state.fuel)}%`, state.fuel < 22 ? "#ff7a6b" : "#9be15d");

  // Fuel and airframe bars, bottom-left, with gear and flap lamps.
  panel(ctx, 18, height - 132, 250, 118);
  bar(ctx, 36, height - 104, 214, state.fuel / 100, state.fuel < 22 ? "#ff7a6b" : "#9be15d", "FUEL", `${Math.round(state.fuel)}%`);
  bar(ctx, 36, height - 66, 214, 1 - state.damage / 100, state.damage > 55 ? "#ff7a6b" : "#ffd166", "AIRFRAME", `${Math.max(0, Math.round(100 - state.damage))}%`);
  ctx.font = "900 14px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = state.gearDown ? "#3dff7a" : "#5b7183";
  ctx.fillText(state.gearDown ? "● GEAR DOWN" : "○ GEAR UP", 36, height - 24);
  ctx.fillStyle = state.flaps ? "#ffd166" : "#5b7183";
  ctx.fillText(state.flaps ? `● FLAPS ${state.flaps}` : "○ FLAPS", 150, height - 24);

  // Livery and controls card, bottom-right.
  panel(ctx, width - 268, height - 132, 250, 118);
  const livery = LIVERIES[state.livery % LIVERIES.length];
  ctx.textAlign = "left";
  ctx.fillStyle = "#9fd8ef";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillText(`LIVERY ${state.livery + 1} OF 6 — KEYS 1-6`, width - 250, height - 104);
  ctx.fillStyle = "#fff7e6";
  ctx.font = "900 21px system-ui, sans-serif";
  ctx.fillText(livery.name, width - 250, height - 78);
  for (let swatch = 0; swatch < LIVERIES.length; swatch += 1) {
    ctx.fillStyle = LIVERIES[swatch].body;
    ctx.beginPath();
    ctx.roundRect(width - 250 + swatch * 36, height - 64, 28, 16, 4);
    ctx.fill();
    if (swatch === state.livery) {
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#cfe8f2";
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillText("W/S throttle · A/D bank · ↑/↓ pitch", width - 250, height - 34);
  ctx.fillText("G gear · F flaps · B brake · C camera", width - 250, height - 16);

  // Centre message ribbon for ring, landing and warning callouts.
  if (state.message && state.time < state.messageUntil) {
    ctx.font = "800 21px system-ui, sans-serif";
    const textWidth = ctx.measureText(state.message).width;
    panel(ctx, width / 2 - textWidth / 2 - 24, 158, textWidth + 48, 46, 23);
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff7e6";
    ctx.fillText(state.message, width / 2, 188);
  }
  if (state.paused || state.outcome) {
    ctx.fillStyle = "rgba(4,18,30,.55)";
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd98a";
    ctx.font = "900 46px system-ui, sans-serif";
    ctx.fillText(state.outcome ? "SORTIE COMPLETE" : "PAUSED", width / 2, height / 2 - 24);
    ctx.fillStyle = "#fff7e6";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillText(state.outcome || "Press P to keep flying the archipelago.", width / 2, height / 2 + 22);
  }
}
