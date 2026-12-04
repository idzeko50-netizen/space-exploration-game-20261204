// Vela Survey — tuning constants and the sector's cast of worlds.
// One job: every number and name the rest of the game reads, in one place.
export const WORLD = { width: 5200, height: 3600 };

export const MISSION_SECONDS = 480; // eight minutes on the mission clock
export const WIN_CREDITS = 200; // survey complete needs every world scanned + this many credits

export const SHIP = {
  radius: 14,
  thrustAccel: 170, // px / s^2 while the main engine burns
  turnRate: 3.4, // rad / s
  maxSpeed: 340,
  drag: 0.12, // gentle drift: the ship keeps gliding after the burn stops
  fuelBurnPerSecond: 2.5, // a full tank is ~40 s of burn: four legs, then a station call
  scanCost: 2,
  scanRadius: 460,
  scanCooldownSeconds: 1.5,
  dockRadius: 46, // extra reach beyond a body's edge for docking
  dockMaxSpeed: 70, // must be drifting slow to dock or harvest
  harvestSeconds: 1.2,
};

export const COLOURS = {
  space: '#070b16',
  starlight: '#e8eef7',
  dimStar: '#8fa3c0',
  amber: '#ffb454', // fuel, credits, scanned worlds — the survey colour
  teal: '#57d9c5', // scan pulses and discoveries
  rust: '#e2703a', // hazards and warnings
  panel: 'rgba(7, 13, 26, 0.82)',
  panelEdge: 'rgba(143, 163, 192, 0.35)',
};

// The nine worlds of the Kestrel sector. Names, kinds and notes are original;
// each kind paints differently (see render.js) and each note changes the
// next move: a rich world is worth a harvest stop, a storm world is not.
export const PLANETS = [
  { name: 'Thessaly', kind: 'verdant', base: '#3f7d4e', glow: '#7dc98a', ore: 40, note: 'Verdant world. Broadleaf canopy over deep aquifers — steady ore.' },
  { name: 'Karg', kind: 'lava', base: '#4a1f16', glow: '#ff7a2f', ore: 60, note: 'Lava world. Rich veins under the crust — worth a harvest stop.' },
  { name: 'Mire', kind: 'swamp', base: '#4c5a2e', glow: '#a8b56a', ore: 30, note: 'Swamp world. Thin ore, thick spores — scan and move on.' },
  { name: 'Halcyon', kind: 'ice', base: '#bcd8e8', glow: '#eaf6ff', ore: 50, note: 'Ice world. Frozen seas hide dense ore beneath the shelf.' },
  { name: 'Vesper', kind: 'gas', base: '#c98a4b', glow: '#f2c184', ore: 70, note: 'Gas giant. Skim the upper bands — the richest haul in the sector.' },
  { name: 'Rook', kind: 'barren', base: '#6f6f74', glow: '#b9b9c2', ore: 25, note: 'Barren rock. Pitted and picked over — a little ore, no surprises.' },
  { name: 'Sable', kind: 'desert', base: '#b98a4e', glow: '#e8c48a', ore: 45, note: 'Desert world. Dune seas over buried ore beds.' },
  { name: 'Iona', kind: 'ocean', base: '#1d4f7d', glow: '#5fb2e8', ore: 55, note: 'Ocean world. Ore nodules on the shallow shelves.' },
  { name: 'Tarn', kind: 'ringed', base: '#8a6f8f', glow: '#c9a8d4', ore: 65, note: 'Ringed world. The rings glitter with harvestable ice-ore.' },
];

export const STATIONS = [
  { name: 'Waystation Kestrel', x: 420, y: 300 },
  { name: 'Relay Beacon', x: 4780, y: 3300 },
];

// Three one-off finds. The Whisper and the comet reward a detour; the ion
// storm punishes flying too close, so the map rewards going further —
// carefully.
export const ANOMALIES = [
  { name: 'The Whisper', kind: 'signal', x: 2650, y: 700, reward: 40, note: 'Derelict signal — an old survey drone, still broadcasting. +40 cr.' },
  { name: 'Comet Asha', kind: 'comet', x: 1150, y: 2900, reward: 30, note: 'Comet Asha — ice-ore chunks trailing in its wake. +30 ore.' },
  { name: 'Ion Storm', kind: 'storm', x: 3900, y: 1500, reward: 0, note: 'Ion storm — it eats fuel. Keep clear.' },
];

export const KEYS = {
  thrust: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  scan: ['KeyE', 'Space'],
  dock: ['KeyF'],
  start: ['Enter'],
  restart: ['KeyR'],
  mute: ['KeyM'],
  title: ['Escape'],
};
