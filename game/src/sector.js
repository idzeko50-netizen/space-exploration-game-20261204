// The sector itself: every body the game places, built once from a seed.
// Planets sit on a loose grid with seeded jitter so no two sectors overlap
// badly and no world hides behind another; stars and nebulae are backdrop.
import { ANOMALIES, PLANETS, STATIONS, WORLD } from './config.js';
import { mulberry32, range } from './random.js';

const PLANET_RADIUS = { gas: 96, ringed: 78, lava: 62, ocean: 66, verdant: 64, ice: 60, desert: 58, swamp: 56, barren: 52 };

function farEnough(x, y, placed, minGap) {
  for (const body of placed) {
    const dx = x - body.x;
    const dy = y - body.y;
    if (dx * dx + dy * dy < (body.radius + minGap) * (body.radius + minGap)) return false;
  }
  return true;
}

/**
 * Build the Kestrel sector for `seed`. Returns planets (with per-kind paint
 * seeds), stations, anomalies, a starfield and nebula blobs — all plain data,
 * so the renderer and the shot scenes share one source of truth.
 */
export function generateSector(seed) {
  const rng = mulberry32(seed);
  const placed = [];
  const planets = PLANETS.map((def, index) => {
    // Loose 3x3 grid across the sector, jittered, so the map rewards going
    // further: the far corners hold the richest worlds.
    const col = index % 3;
    const row = Math.floor(index / 3);
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = range(rng, 500 + col * 1500, 500 + col * 1500 + 1100);
      y = range(rng, 450 + row * 1000, 450 + row * 1000 + 700);
      tries += 1;
    } while (!farEnough(x, y, placed, 260) && tries < 40);
    const radius = PLANET_RADIUS[def.kind] ?? 60;
    const planet = {
      ...def,
      x,
      y,
      radius,
      scanned: false,
      harvested: false,
      paintSeed: Math.floor(rng() * 1e9),
      ringTilt: def.kind === 'ringed' ? range(rng, -0.35, 0.35) : 0,
    };
    placed.push(planet);
    return planet;
  });

  const stations = STATIONS.map((def) => ({ ...def, radius: 30 }));
  const anomalies = ANOMALIES.map((def) => ({ ...def, radius: 46, collected: false }));

  // Three parallax star layers: [x, y, size, phase] in sector space.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [260, 170, 90][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: rng() * WORLD.width,
        y: rng() * WORLD.height,
        size: 0.6 + layer * 0.55 + rng() * 0.7,
        phase: rng() * Math.PI * 2,
        layer,
      });
    }
  }

  const nebulae = [];
  const nebulaColours = ['rgba(87, 217, 197, 0.10)', 'rgba(255, 180, 84, 0.08)', 'rgba(140, 110, 220, 0.10)', 'rgba(226, 112, 58, 0.07)'];
  for (let i = 0; i < 6; i += 1) {
    nebulae.push({
      x: range(rng, 300, WORLD.width - 300),
      y: range(rng, 300, WORLD.height - 300),
      radius: range(rng, 420, 800),
      colour: nebulaColours[i % nebulaColours.length],
    });
  }

  return { seed, planets, stations, anomalies, stars, nebulae };
}
