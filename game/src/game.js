// The game itself: state machine, scanning, docking, harvesting, the
// discovery log, the mission clock and the win/lose calls. It owns no
// drawing and no sound — render.js and audio.js do those jobs.
import { MISSION_SECONDS, SHIP, WIN_CREDITS } from './config.js';
import { generateSector } from './sector.js';
import { createShip, shipSpeed, updateShip } from './ship.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WON = 'won';
export const SCREEN_LOST = 'lost';

export function createGame(seed = 1) {
  const sector = generateSector(seed);
  const home = sector.stations[0];
  const game = {
    seed,
    sector,
    ship: createShip(home.x, home.y + 90),
    screen: SCREEN_TITLE,
    timeLeft: MISSION_SECONDS,
    ore: 0,
    credits: 0,
    scannedCount: 0,
    scanCooldown: 0,
    scanPulse: null, // {x, y, age} — the expanding ring render.js draws
    harvest: null, // {target, progress} while a docked harvest runs
    toast: null, // {text, sub, age} — the discovery banner
    log: [],
    particles: [],
    elapsed: 0,
    endReason: '',
    muted: false,
    stats: { scans: 0, harvests: 0, docks: 0, anomalies: 0 },
  };
  addLog(game, 'Survey ship Vela docked at Waystation Kestrel. Sector unmapped.');
  addLog(game, 'Mission: scan all 9 worlds, hold 200 cr before the clock runs out.');
  return game;
}

export function addLog(game, text) {
  const minutes = Math.floor(game.timeLeft / 60);
  const seconds = Math.floor(game.timeLeft % 60);
  const stamp = `T-${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  game.log.push(`${stamp}  ${text}`);
  if (game.log.length > 40) game.log.splice(0, game.log.length - 40);
}

function showToast(game, text, sub) {
  game.toast = { text, sub, age: 0 };
}

function burst(game, x, y, colour, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + game.elapsed;
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * speed * (0.4 + 0.6 * ((i * 37) % 10) / 10),
      vy: Math.sin(angle) * speed * (0.4 + 0.6 * ((i * 53) % 10) / 10),
      age: 0, life: 0.7 + ((i * 29) % 10) / 25, colour, size: 2 + ((i * 17) % 10) / 6,
    });
  }
}

/** Every body the ship can dock with right now, nearest first. */
export function dockableBodies(game) {
  const ship = game.ship;
  const speed = shipSpeed(ship);
  const out = [];
  for (const planet of game.sector.planets) {
    const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y);
    if (dist < planet.radius + SHIP.dockRadius) out.push({ kind: 'planet', body: planet, dist, slow: speed < SHIP.dockMaxSpeed });
  }
  for (const station of game.sector.stations) {
    const dist = Math.hypot(station.x - ship.x, station.y - ship.y);
    if (dist < station.radius + SHIP.dockRadius + 30) out.push({ kind: 'station', body: station, dist, slow: speed < SHIP.dockMaxSpeed });
  }
  out.sort((a, b) => a.dist - b.dist);
  return out;
}

/** The scan: every unscanned world inside range is charted at once. */
export function scan(game) {
  if (game.screen !== SCREEN_PLAY || game.scanCooldown > 0 || game.ship.fuel < SHIP.scanCost) return false;
  game.ship.fuel = Math.max(0, game.ship.fuel - SHIP.scanCost);
  game.scanCooldown = SHIP.scanCooldownSeconds;
  game.scanPulse = { x: game.ship.x, y: game.ship.y, age: 0 };
  game.stats.scans += 1;
  let found = 0;
  for (const planet of game.sector.planets) {
    const dist = Math.hypot(planet.x - game.ship.x, planet.y - game.ship.y);
    if (!planet.scanned && dist < SHIP.scanRadius + planet.radius) {
      planet.scanned = true;
      game.scannedCount += 1;
      found += 1;
      game.credits += 5; // survey fee for charting a new world
      addLog(game, `Scanned ${planet.name} — ${planet.note}`);
      showToast(game, `DISCOVERED — ${planet.name}`, planet.note);
      burst(game, planet.x, planet.y, '#57d9c5', 26, 120);
    }
  }
  if (found === 0) addLog(game, 'Scan pulse returned nothing new in range.');
  else if (found > 1) addLog(game, `${found} worlds charted in one sweep.`);
  return true;
}

/** Start a docked harvest (planet) or a station stop (refuel + sell ore). */
export function dock(game) {
  if (game.screen !== SCREEN_PLAY || game.harvest) return false;
  const [nearest] = dockableBodies(game);
  if (!nearest || !nearest.slow) return false;
  if (nearest.kind === 'planet') {
    if (nearest.body.harvested) {
      addLog(game, `${nearest.body.name} is already harvested — nothing left to take.`);
      return false;
    }
    game.harvest = { target: nearest.body, progress: 0 };
    return true;
  }
  // Station: refuel to full, sell every unit of ore at 2 cr each.
  const sold = game.ore * 2;
  game.ship.fuel = 100;
  game.credits += sold;
  game.ore = 0;
  game.stats.docks += 1;
  addLog(game, `Docked at ${nearest.body.name} — tanks full, ore sold for ${sold} cr.`);
  showToast(game, `DOCKED — ${nearest.body.name}`, `Tanks full · ore sold for ${sold} cr`);
  burst(game, game.ship.x, game.ship.y, '#ffb454', 22, 100);
  return true;
}

function collectAnomalies(game) {
  for (const anomaly of game.sector.anomalies) {
    const dist = Math.hypot(anomaly.x - game.ship.x, anomaly.y - game.ship.y);
    if (anomaly.kind === 'storm') {
      if (dist < 220 && game.ship.fuel > 0) {
        game.ship.fuel = Math.max(0, game.ship.fuel - 12 / 60);
      }
      continue;
    }
    if (!anomaly.collected && dist < 130) {
      anomaly.collected = true;
      game.stats.anomalies += 1;
      if (anomaly.kind === 'signal') {
        game.credits += anomaly.reward;
        addLog(game, `${anomaly.name} — ${anomaly.note}`);
        showToast(game, 'ANOMALY — The Whisper', anomaly.note);
      } else {
        game.ore += anomaly.reward;
        addLog(game, `${anomaly.name} — ${anomaly.note}`);
        showToast(game, 'ANOMALY — Comet Asha', anomaly.note);
      }
      burst(game, anomaly.x, anomaly.y, '#ffb454', 30, 140);
    }
  }
}

function finishHarvest(game) {
  const target = game.harvest.target;
  game.harvest = null;
  target.harvested = true;
  game.ore += target.ore;
  game.credits += target.ore; // the ore's survey value, paid on the spot
  game.stats.harvests += 1;
  addLog(game, `Harvested ${target.name} — +${target.ore} ore, +${target.ore} cr.`);
  showToast(game, `HARVESTED — ${target.name}`, `+${target.ore} ore · +${target.ore} cr`);
  burst(game, target.x, target.y, '#ffb454', 30, 130);
}

function checkEnd(game) {
  if (game.screen !== SCREEN_PLAY) return;
  if (game.scannedCount >= game.sector.planets.length && game.credits >= WIN_CREDITS) {
    game.screen = SCREEN_WON;
    game.endReason = 'Every world charted. The Kestrel sector is yours.';
    addLog(game, 'SURVEY COMPLETE — all 9 worlds charted, contract fulfilled.');
    return;
  }
  if (game.ship.fuel <= 0) {
    game.screen = SCREEN_LOST;
    game.endReason = 'Out of fuel, drifting between the stars.';
    addLog(game, 'Fuel exhausted — the Vela is stranded.');
  } else if (game.timeLeft <= 0) {
    game.screen = SCREEN_LOST;
    game.endReason = 'The mission clock ran out with worlds still uncharted.';
    addLog(game, 'Mission clock expired — the survey is incomplete.');
  }
}

/**
 * Step the whole game one tick. `input` is the held-keys object from
 * input.js plus `scanPressed` / `dockPressed` edge flags set by main.js.
 */
export function updateGame(game, input, dt) {
  game.elapsed += dt;
  if (game.toast) {
    game.toast.age += dt;
    if (game.toast.age > 4) game.toast = null;
  }
  if (game.scanPulse) {
    game.scanPulse.age += dt;
    if (game.scanPulse.age > 1.1) game.scanPulse = null;
  }
  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const p = game.particles[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.age >= p.life) game.particles.splice(i, 1);
  }
  if (game.screen !== SCREEN_PLAY) return;
  game.timeLeft = Math.max(0, game.timeLeft - dt);
  game.scanCooldown = Math.max(0, game.scanCooldown - dt);
  updateShip(game.ship, input, dt);
  if (input.scanPressed) scan(game);
  if (input.dockPressed) dock(game);
  if (game.harvest) {
    game.harvest.progress += dt / SHIP.harvestSeconds;
    // Drifting off or speeding up breaks the harvest.
    const target = game.harvest.target;
    const dist = Math.hypot(target.x - game.ship.x, target.y - game.ship.y);
    if (dist > target.radius + SHIP.dockRadius + 20 || shipSpeed(game.ship) > SHIP.dockMaxSpeed + 30) {
      addLog(game, `Harvest at ${target.name} interrupted — hold position.`);
      game.harvest = null;
    } else if (game.harvest.progress >= 1) {
      finishHarvest(game);
    }
  }
  collectAnomalies(game);
  checkEnd(game);
}

/** Back to the title screen from an ended game, keeping the same sector. */
export function restartGame(game) {
  const fresh = createGame(game.seed);
  fresh.muted = game.muted;
  return fresh;
}

/** The small state snapshot the play-test and the shots read. */
export function gameState(game) {
  return {
    screen: game.screen,
    x: Math.round(game.ship.x),
    y: Math.round(game.ship.y),
    fuel: Math.round(game.ship.fuel * 10) / 10,
    ore: game.ore,
    credits: game.credits,
    timeLeft: Math.round(game.timeLeft),
    scanned: game.scannedCount,
    logLength: game.log.length,
    endReason: game.endReason,
  };
}
