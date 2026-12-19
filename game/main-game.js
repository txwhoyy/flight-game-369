// Skyharbor Run entry point: input, sortie loop, screenshot poses and sound.
// 12 island airstrips, 36 target rings, 6 liveries — see world-data.js.

import { createFlightState, say, stepFlight } from "./flight-model.js";
import { LIVERIES } from "./world-data.js";
import { drawAircraft, drawWorld } from "./render-archipelago.js";
import { drawHud } from "./hud-instruments.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const brief = document.getElementById("brief");
const launchButton = document.getElementById("launch");
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

const state = createFlightState();
const input = {
  throttleUp: false, throttleDown: false,
  left: false, right: false, climb: false, dive: false,
  mouseRoll: 0, mousePitch: 0,
};

function poseForScreenshot(name) {
  const poses = {
    cover: {
      x: -316, z: -1191, altitude: 272, heading: 0.80, pitch: 0.03, roll: -0.10,
      speed: 74, throttle: 0.72, livery: 0, ringIndex: 0, ringsThreaded: 0,
      skyMode: "morning", fuel: 88, score: 420, mail: 1, landings: 1,
      message: "Ring 1 of 36 ahead — Ember Cay beyond, Vulka Prime on the horizon.",
    },
    bank: {
      x: -420, z: -3350, altitude: 560, heading: 0.62, pitch: 0.06, roll: -0.58,
      speed: 92, throttle: 0.84, livery: 1, ringIndex: 9, ringsThreaded: 9,
      skyMode: "sunset", fuel: 64, score: 3180, mail: 3, landings: 3,
      message: "Banking around Vulka Prime — ride the thermal, dodge the ash plume.",
    },
    landing: {
      x: 0, z: 210, altitude: 178, heading: 0, pitch: -0.05, roll: 0.03,
      speed: 43, throttle: 0.34, livery: 2, ringIndex: 2, ringsThreaded: 2,
      skyMode: "golden", fuel: 47, score: 1240, mail: 1, landings: 1,
      flaps: 2, gearDown: true,
      message: "Final approach to Kala Bay — gear down, flaps set, centreline ahead.",
    },
    high: {
      x: -760, z: -3550, altitude: 820, heading: 0.34, pitch: 0.01, roll: 0.22,
      speed: 104, throttle: 0.92, livery: 3, ringIndex: 15, ringsThreaded: 15,
      skyMode: "noon", fuel: 71, score: 5960, mail: 5, landings: 5, camera: 2,
      message: "High over the archipelago — 12 airstrips, 36 rings, one mail run home.",
    },
  };
  const pose = poses[name] || poses.cover;
  Object.assign(state, pose);
  state.started = true;
  state.time = 24;
  state.messageUntil = 999;
  state.propAngle = 0.7;
  state.wind = 2.4;
  brief.classList.add("hidden");
}

function resetSortie() {
  const livery = state.livery;
  Object.assign(state, createFlightState());
  state.livery = livery;
  state.skyMode = "morning";
  state.x = 0;
  state.z = -560;
  state.altitude = 34;
  state.speed = 36;
  state.throttle = 0.82;
  state.started = true;
  say(state, "Rolling on Kala Bay runway — rotate gently, then chase Ring 1.", 5);
  brief.classList.add("hidden");
}

let audio = null;
function startEngineSound() {
  if (audio || shot) return;
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sawtooth";
    oscillator.frequency.value = 72;
    gain.gain.value = 0.015;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    oscillator.connect(filter).connect(gain).connect(context.destination);
    oscillator.start();
    audio = { context, oscillator, gain };
  } catch {
    audio = null;
  }
}

function updateEngineSound() {
  if (!audio) return;
  audio.oscillator.frequency.value = 58 + state.throttle * 86 + state.speed * 0.22;
  audio.gain.gain.value = state.paused ? 0.004 : 0.012 + state.throttle * 0.02;
}

const keyMap = {
  KeyW: "throttleUp", KeyS: "throttleDown",
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  ArrowUp: "climb", ArrowDown: "dive",
};

addEventListener("keydown", (event) => {
  if (keyMap[event.code]) {
    input[keyMap[event.code]] = true;
    event.preventDefault();
  }
  if (event.repeat) return;
  if (event.code.startsWith("Digit")) {
    const pick = Number(event.code.slice(5)) - 1;
    if (pick >= 0 && pick < 6) {
      state.livery = pick;
      say(state, `Livery ${pick + 1} of 6 — ${LIVERIES[pick].name} — fitted in the harbour hangar.`, 2.4);
    }
  }
  if (event.code === "KeyG") {
    state.gearDown = !state.gearDown;
    say(state, state.gearDown ? "Landing gear down and locked." : "Gear up — cleaner and faster, worse for landings.", 2.4);
  }
  if (event.code === "KeyF") {
    state.flaps = (state.flaps + 1) % 3;
    say(state, state.flaps ? `Flaps ${state.flaps} — slower stall, more drag.` : "Flaps up.", 2.4);
  }
  if (event.code === "KeyB") state.braking = !state.braking;
  if (event.code === "KeyC") state.camera = (state.camera + 1) % 3;
  if (event.code === "KeyP") state.paused = !state.paused;
  if (event.code === "KeyR") resetSortie();
  if (event.code === "Enter" && !state.started) launchButton.click();
});

addEventListener("keyup", (event) => {
  if (keyMap[event.code]) input[keyMap[event.code]] = false;
});

canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  input.mouseRoll = ((event.clientX - rect.left) / rect.width - 0.5) * 1.4;
  input.mousePitch = (0.5 - (event.clientY - rect.top) / rect.height) * 1.1;
});
canvas.addEventListener("pointerleave", () => {
  input.mouseRoll = 0;
  input.mousePitch = 0;
});
canvas.addEventListener("wheel", (event) => {
  state.throttle = Math.max(0, Math.min(1, state.throttle - Math.sign(event.deltaY) * 0.06));
  event.preventDefault();
}, { passive: false });

launchButton.addEventListener("click", () => {
  startEngineSound();
  resetSortie();
});

// A hidden tab must never keep flying: pause the sortie (and silence the
// engine) so the pilot returns to the same sky they left, not a crash.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state.started && !shot) {
    state.paused = true;
    say(state, "Paused while the tab was hidden — press P to resume the mail run.", 4);
    updateEngineSound();
  }
});

if (shot) {
  poseForScreenshot(shot);
} else {
  poseForScreenshot("cover");
  state.started = false;
  state.message = "";
  brief.classList.remove("hidden");
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!shot && state.started) {
    stepFlight(state, input, dt);
    updateEngineSound();
  }
  drawWorld(ctx, canvas.width, canvas.height, state);
  drawAircraft(ctx, canvas.width, canvas.height, state);
  drawHud(ctx, canvas.width, canvas.height, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
