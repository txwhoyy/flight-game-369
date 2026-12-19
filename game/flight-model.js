// Flight model: throttle, bank, pitch, stall, fuel, gear, flaps and damage.
// Units are metres and seconds; heading 0 is north, toward negative z.

import { AIRSTRIPS, TARGET_RINGS, islandHeightAt, nearestAirstrip } from "./world-data.js";

export const STALL_SPEED = 34;
export const MAX_SPEED = 118;

export function createFlightState() {
  return {
    x: 0, z: 420, altitude: 310,
    heading: 0, pitch: 0.02, roll: 0,
    speed: 68, verticalSpeed: 0, throttle: 0.62,
    fuel: 100, damage: 0, score: 0, mail: 0,
    gearDown: true, flaps: 0, braking: false,
    livery: 0, camera: 0, paused: false, started: false,
    ringIndex: 0, ringsThreaded: 0, landings: 0,
    message: "Line up on the first ring, then land at Ember Cay.",
    messageUntil: 0, outcome: "", time: 0, wind: 0,
    propAngle: 0, shake: 0, lastLanding: "",
  };
}

export function headingVector(heading) {
  return { x: Math.sin(heading), z: -Math.cos(heading) };
}

export function headingDegrees(heading) {
  const degrees = Math.round((heading * 180 / Math.PI) % 360);
  return (degrees + 360) % 360;
}

export function groundHeightAt(x, z) {
  let height = 0;
  for (const strip of AIRSTRIPS) {
    height = Math.max(height, islandHeightAt(strip, x, z));
  }
  return height;
}

function angleGap(a, b) {
  let gap = a - b;
  while (gap > Math.PI) gap -= Math.PI * 2;
  while (gap < -Math.PI) gap += Math.PI * 2;
  return gap;
}

export function stepFlight(state, input, dt) {
  if (state.paused || state.outcome) return state;
  state.time += dt;
  state.propAngle += dt * (14 + state.throttle * 46);
  state.wind = Math.sin(state.time * 0.23) * 3.2 + Math.sin(state.time * 0.71) * 1.4;

  if (input.throttleUp) state.throttle = Math.min(1, state.throttle + dt * 0.55);
  if (input.throttleDown) state.throttle = Math.max(0, state.throttle - dt * 0.65);
  const rollTarget = (input.right ? 0.72 : 0) + (input.left ? -0.72 : 0) + input.mouseRoll * 0.55;
  state.roll += (rollTarget - state.roll) * Math.min(1, dt * 3.4);
  const pitchTarget = (input.climb ? 0.30 : 0) + (input.dive ? -0.34 : 0) + input.mousePitch * 0.28;
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, dt * 2.6);

  const drag = 0.16 + state.flaps * 0.10 + (state.gearDown ? 0.05 : 0) + Math.abs(state.roll) * 0.08;
  const thrust = state.throttle * 34;
  const gravityAlongPath = -Math.sin(state.pitch) * 22;
  state.speed += (thrust - drag * state.speed + gravityAlongPath) * dt;
  state.speed = Math.max(12, Math.min(MAX_SPEED, state.speed));

  const stalled = state.speed < STALL_SPEED + state.flaps * -4;
  const lift = stalled ? -16 - (STALL_SPEED - state.speed) * 0.7 : Math.sin(state.pitch) * state.speed * 0.72;
  state.verticalSpeed += (lift - state.verticalSpeed) * Math.min(1, dt * 1.8);
  const turnRate = Math.tan(state.roll) * 9.81 / Math.max(28, state.speed) * (stalled ? 0.35 : 1);
  state.heading += turnRate * dt * 2.1;
  state.shake = stalled ? Math.min(1, state.shake + dt * 2) : Math.max(0, state.shake - dt * 2);

  const forward = headingVector(state.heading);
  const groundSpeed = state.speed * Math.cos(state.pitch);
  state.x += (forward.x * groundSpeed + state.wind) * dt;
  state.z += forward.z * groundSpeed * dt;
  state.altitude += state.verticalSpeed * dt;
  state.fuel = Math.max(0, state.fuel - dt * (0.16 + state.throttle * state.throttle * 0.85));
  if (state.fuel <= 0) state.throttle = 0;

  checkTargetRing(state);
  settleOnGround(state, dt);
  return state;
}

function checkTargetRing(state) {
  const ring = TARGET_RINGS[state.ringIndex % TARGET_RINGS.length];
  const dx = state.x - ring.x;
  const dz = state.z - ring.z;
  const along = dx * Math.sin(ring.heading) - dz * Math.cos(ring.heading);
  const across = dx * Math.cos(ring.heading) + dz * Math.sin(ring.heading);
  const vertical = state.altitude - ring.height;
  if (Math.abs(along) < 34 && Math.hypot(across, vertical) < ring.radius) {
    state.ringsThreaded += 1;
    state.ringIndex += 1;
    state.score += 90 + Math.round(state.speed);
    state.fuel = Math.min(100, state.fuel + 2);
    say(state, `Ring ${state.ringsThreaded} of 36 threaded — ${ring.from} to ${ring.to}.`, 3.2);
    if (state.ringsThreaded >= TARGET_RINGS.length) {
      state.outcome = "All 36 rings threaded. Skyharbor Crown is yours, pilot.";
      state.score += 1500;
    }
  }
}

function settleOnGround(state, dt) {
  const ground = groundHeightAt(state.x, state.z);
  const floor = Math.max(4, ground + 4);
  if (state.altitude > floor) return;
  const { strip, distance } = nearestAirstrip(state.x, state.z);
  const stripHeading = strip.heading * Math.PI / 180;
  const aligned = Math.abs(angleGap(state.heading, stripHeading)) < 0.38
    || Math.abs(angleGap(state.heading, stripHeading + Math.PI)) < 0.38;
  const onRunway = distance < strip.length * 0.58 && ground > 8;
  const gentle = state.verticalSpeed > -7 && Math.abs(state.roll) < 0.28;

  if (onRunway && aligned && state.gearDown && gentle && state.speed < 82) {
    // Ground roll: full throttle accelerates toward rotation speed and a
    // climbing pitch lifts the aircraft off; only brakes or a closed
    // throttle bleed speed away, so takeoffs and landings both work.
    const rotating = state.speed > 52 && state.pitch > 0.08;
    if (!rotating) {
      state.altitude = floor;
      state.verticalSpeed = Math.min(state.verticalSpeed, 0);
    }
    state.speed = Math.max(0, state.speed - dt * (state.braking ? 30 : state.throttle < 0.25 ? 9 : 0));
    if (state.speed < 9 && state.lastLanding !== `${strip.name}:${state.landings}`) {
      state.landings += 1;
      state.mail += 1;
      state.fuel = 100;
      state.damage = Math.max(0, state.damage - 45);
      state.score += 260;
      state.lastLanding = `${strip.name}:${state.landings}`;
      say(state, `Touchdown at ${strip.name}. Refuelled, repaired, ${strip.cargo} loaded.`, 4.5);
    }
    return;
  }

  const impact = Math.abs(state.verticalSpeed) + Math.max(0, state.speed - 70) * 0.35;
  state.damage += impact * 2.4 + (state.gearDown ? 0 : 18);
  state.altitude = floor + 26;
  state.verticalSpeed = Math.abs(state.verticalSpeed) * 0.35 + 5;
  state.speed *= 0.72;
  state.shake = 1;
  say(state, ground > 8
    ? "Hard arrival off the centreline — airframe damaged. Climb away and try again."
    : "You ditched in the lagoon. The mail is wet and the airframe is bent.", 4);
  if (state.damage >= 100) {
    state.outcome = "The airframe gives up over the archipelago. Restart the sortie with R.";
  }
}

export function say(state, message, seconds) {
  state.message = message;
  state.messageUntil = state.time + seconds;
}

export function nextObjective(state) {
  const ring = TARGET_RINGS[state.ringIndex % TARGET_RINGS.length];
  const distance = Math.round(Math.hypot(ring.x - state.x, ring.z - state.z));
  return { ring, distance, label: `Ring ${ring.id}/36 · ${ring.to} · ${distance} m` };
}
