// Skyharbor Run world tables: every count in the title is built from these rows.
// 12 island airstrips, 36 target rings (three on each of the 12 mail legs),
// and 6 selectable aircraft liveries.

export const AIRSTRIPS = [
  { name: "Kala Bay",       x: 0,     z: -900,   heading: 0,   length: 620, radius: 760,  peak: 150, cargo: "seed mail",      hue: 96 },
  { name: "Ember Cay",      x: 1500,  z: -2350,  heading: 24,  length: 560, radius: 680,  peak: 210, cargo: "lamp oil",       hue: 82 },
  { name: "Tern Hollow",    x: -1900, z: -2850,  heading: -18, length: 540, radius: 720,  peak: 180, cargo: "chart rolls",    hue: 112 },
  { name: "Vulka Prime",    x: 650,   z: -4450,  heading: 8,   length: 700, radius: 1150, peak: 760, cargo: "sulfur samples", hue: 58, volcano: true },
  { name: "Sable Atoll",    x: -2750, z: -5450,  heading: -32, length: 520, radius: 640,  peak: 120, cargo: "black sand",     hue: 128 },
  { name: "Coral Steps",    x: 2550,  z: -5850,  heading: 36,  length: 580, radius: 780,  peak: 240, cargo: "coral medicine", hue: 92 },
  { name: "Mistral Port",   x: -950,  z: -7450,  heading: -6,  length: 660, radius: 860,  peak: 300, cargo: "sail canvas",    hue: 104 },
  { name: "Basalt Reach",   x: 1900,  z: -8450,  heading: 18,  length: 600, radius: 820,  peak: 420, cargo: "basalt tools",   hue: 74 },
  { name: "Gullwing Isle",  x: -3350, z: -9450,  heading: -26, length: 550, radius: 700,  peak: 190, cargo: "gull feathers",  hue: 118 },
  { name: "Lantern Shoal",  x: 950,   z: -10650, heading: 12,  length: 590, radius: 740,  peak: 220, cargo: "lantern glass",  hue: 88 },
  { name: "Ashfall Field",  x: -1500, z: -12050, heading: -12, length: 640, radius: 900,  peak: 380, cargo: "ash filters",    hue: 66 },
  { name: "Skyharbor Crown", x: 0,    z: -13750, heading: 0,   length: 780, radius: 1050, peak: 520, cargo: "the harbour bell", hue: 100 },
];

// Three ring gates per leg: a low gate off the departure island, a high gate
// over open water, and a turning gate that lines the pilot up with the next strip.
const RING_LEG_SHAPE = [
  { along: 0.30, side: -260, height: 240, radius: 95 },
  { along: 0.55, side: 320,  height: 430, radius: 110 },
  { along: 0.80, side: -140, height: 300, radius: 90 },
];

function buildTargetRings() {
  const rings = [];
  for (let leg = 0; leg < AIRSTRIPS.length; leg += 1) {
    const from = AIRSTRIPS[leg];
    const to = AIRSTRIPS[(leg + 1) % AIRSTRIPS.length];
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const legLength = Math.hypot(dx, dz) || 1;
    const sideX = -dz / legLength;
    const sideZ = dx / legLength;
    for (let gate = 0; gate < RING_LEG_SHAPE.length; gate += 1) {
      const shape = RING_LEG_SHAPE[gate];
      rings.push({
        id: rings.length + 1,
        leg,
        gate,
        from: from.name,
        to: to.name,
        x: from.x + dx * shape.along + sideX * shape.side,
        z: from.z + dz * shape.along + sideZ * shape.side,
        height: shape.height + (leg % 4) * 35,
        radius: shape.radius,
        heading: Math.atan2(dx, -dz),
      });
    }
  }
  return rings;
}

export const TARGET_RINGS = buildTargetRings();

export const LIVERIES = [
  { name: "Harbour Cream", body: "#f4e3bd", wing: "#d95f43", accent: "#173f5f", stripe: "#ffb84d", glass: "#9fdcff" },
  { name: "Volcano Red",   body: "#b8322a", wing: "#5c2320", accent: "#ffd166", stripe: "#fff3d6", glass: "#bdeaff" },
  { name: "Lagoon Teal",   body: "#128091", wing: "#0b4f5c", accent: "#ffe29a", stripe: "#7fe7dc", glass: "#d8fbff" },
  { name: "Night Mail",    body: "#26355e", wing: "#141d38", accent: "#ffd98a", stripe: "#8fe3ff", glass: "#c9ecff" },
  { name: "Coral Post",    body: "#ff8c69", wing: "#c94f42", accent: "#fff7e6", stripe: "#2a9d8f", glass: "#e6fbff" },
  { name: "Basalt Gold",   body: "#3a3f44", wing: "#22262a", accent: "#f2c14e", stripe: "#e4572e", glass: "#bfe9ff" },
];

export const MISSIONS = AIRSTRIPS.map((strip, index) => {
  const next = AIRSTRIPS[(index + 1) % AIRSTRIPS.length];
  return {
    title: `Leg ${index + 1}: ${strip.name} to ${next.name}`,
    cargo: next.cargo,
    rings: 3,
    reward: 120 + index * 35,
    note: index === 3
      ? "Ride the volcano thermal, but keep clear of the ash plume."
      : index === 11
        ? "Final approach to the Crown: land gently and ring the harbour bell."
        : "Thread all three rings, then land on the centreline.",
  };
});

export const WORLD_COUNTS = {
  airstrips: AIRSTRIPS.length,
  targetRings: TARGET_RINGS.length,
  liveries: LIVERIES.length,
  missions: MISSIONS.length,
};

export function nearestAirstrip(x, z) {
  let best = AIRSTRIPS[0];
  let bestDistance = Infinity;
  for (const strip of AIRSTRIPS) {
    const distance = Math.hypot(x - strip.x, z - strip.z);
    if (distance < bestDistance) {
      best = strip;
      bestDistance = distance;
    }
  }
  return { strip: best, distance: bestDistance };
}

export function islandHeightAt(strip, x, z) {
  const distance = Math.hypot(x - strip.x, z - strip.z);
  if (distance >= strip.radius) return 0;
  // Carve a flat runway shelf through the cone: inside the strip corridor the
  // ground is exactly runway height, blending back to the slope at its edges,
  // so the drawn runway, the landing floor and the terrain all agree.
  const heading = strip.heading * Math.PI / 180;
  const dx = x - strip.x;
  const dz = z - strip.z;
  const along = dx * Math.sin(heading) - dz * Math.cos(heading);
  const across = dx * Math.cos(heading) + dz * Math.sin(heading);
  const corridor = Math.max(
    Math.abs(along) / (strip.length * 0.62),
    Math.abs(across) / 120,
  );
  const falloff = 1 - distance / strip.radius;
  const cone = Math.pow(falloff, strip.volcano ? 1.35 : 1.8);
  const slope = strip.peak * cone;
  if (corridor < 1) return 26;
  if (corridor < 1.7) {
    const blend = (corridor - 1) / 0.7;
    return 26 * (1 - blend) + Math.max(slope, 26) * blend;
  }
  return slope;
}
