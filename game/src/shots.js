// The four screenshot scenes behind ?shot=start|play|discovery|end.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps at a fixed timestep, steered by a simple autopilot, so the
// frame is what a short game really looks like and the same seed always
// gives the same frame. No Math.random anywhere here: determinism is the
// point.
import { SHIP, WIN_CREDITS } from './config.js';
import { createGame, dock, gameState, scan, updateGame } from './game.js';
import { shipSpeed } from './ship.js';

const STEP = 1 / 60;

/** Run the game forward `seconds` with `pilot` choosing the input each step. */
function simulate(game, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = pilot(game);
    updateGame(game, input, STEP);
    if (game.screen === 'won' || game.screen === 'lost') break;
  }
  return game;
}

function blankInput() {
  return { thrust: false, brake: false, left: false, right: false, scanPressed: false, dockPressed: false };
}

/**
 * Steer toward `target` like a player would: turn to face it, burn when
 * lined up, brake when close, scan when in range, dock when slow enough.
 * Returns the input for this step.
 */
function flyTo(game, target) {
  const ship = game.ship;
  const input = blankInput();
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const wanted = Math.atan2(dy, dx);
  let diff = wanted - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > 0.12) input.right = true;
  else if (diff < -0.12) input.left = true;
  else if (dist > 120 && ship.fuel > 0) input.thrust = true;
  // Brake early and hard when closing in: docking needs a slow drift, and
  // overshooting a station costs a whole extra loop (and a tank of fuel).
  if (dist < 300 && shipSpeed(ship) > 90) input.brake = true;
  if (dist < 120 && shipSpeed(ship) > 60) {
    input.brake = true;
    input.thrust = false;
  }
  // A world is scannable (it carries a `scanned` flag); stations and bare
  // waypoints are not.
  if (target.scanned === false && dist < SHIP.scanRadius + target.radius) input.scanPressed = true;
  return input;
}

/** Nearest world the ship has not scanned yet. */
function nearestUnscanned(game) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of game.sector.planets) {
    if (planet.scanned) continue;
    const dist = Math.hypot(planet.x - game.ship.x, planet.y - game.ship.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = planet;
    }
  }
  return best;
}

/** The title screen, ship docked at the waystation, sector behind it. */
export function shotStart(seed) {
  const game = createGame(seed);
  game.elapsed = 2.5; // a little star twinkle already in the frame
  // Park the ship in open space so it sits clear below the title block
  // instead of hiding behind the station and the text.
  game.ship.x = 2600;
  game.ship.y = 1850;
  game.ship.vx = 0;
  game.ship.vy = 0;
  return game;
}

/** Mid-flight: burning toward the nearest unscanned world, log already open. */
export function shotPlay(seed) {
  const game = createGame(seed);
  game.screen = 'play';
  // Fly out and scan the nearest world first, so the log has something in it.
  simulate(game, 14, (g) => {
    const target = nearestUnscanned(g);
    return target ? flyTo(g, target) : blankInput();
  });
  // Then close on the next world until it fills the frame beside the ship:
  // a play shot of empty starfield says nothing about the game.
  const next = nearestUnscanned(game);
  if (next) {
    for (let i = 0; i < 25 * 60; i += 1) {
      const dist = Math.hypot(next.x - game.ship.x, next.y - game.ship.y);
      if (dist < 340) break;
      updateGame(game, flyTo(game, next), STEP);
      if (game.screen !== 'play') break;
    }
    // Ease off so the ship hangs near the world, flame out, drifting slow.
    for (let i = 0; i < 60; i += 1) updateGame(game, { ...blankInput(), brake: true }, STEP);
  }
  return game;
}

/** A discovery landing: the ship has just scanned Karg, the pulse still
 *  expanding, the toast up, the log showing what was found. */
export function shotDiscovery(seed) {
  const game = createGame(seed);
  game.screen = 'play';
  const karg = game.sector.planets.find((p) => p.name === 'Karg');
  simulate(game, 30, (g) => {
    // Fly to Karg, scan it, then hold a station above it so the frame shows
    // the world, the pulse and the ship together.
    if (!karg.scanned) return flyTo(g, karg);
    const hold = { x: karg.x, y: karg.y - karg.radius - 170 };
    const holdDist = Math.hypot(hold.x - g.ship.x, hold.y - g.ship.y);
    if (holdDist > 60) return flyTo(g, hold);
    if (shipSpeed(g.ship) > 40) return { ...blankInput(), brake: true };
    return blankInput();
  });
  // Re-fire the scan pulse so the ring is visible in the frame.
  if (karg.scanned) {
    game.scanPulse = { x: game.ship.x, y: game.ship.y, age: 0.35 };
    game.toast = { text: `DISCOVERED — ${karg.name}`, sub: karg.note, age: 0.5 };
  }
  return game;
}

/** Mission complete: every world scanned and the contract fulfilled, played
 *  through the real rules — fly to each world, scan it, harvest the rich
 *  ones, refuel at a station whenever the tank runs low, until the win
 *  triggers. */
export function shotEnd(seed) {
  const game = createGame(seed);
  game.screen = 'play';
  const nearestStation = (g) => {
    let best = null;
    let bestDist = Infinity;
    for (const station of g.sector.stations) {
      const dist = Math.hypot(station.x - g.ship.x, station.y - g.ship.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = station;
      }
    }
    return best;
  };
  const dockedHere = (g, body, extraReach) => {
    const dist = Math.hypot(body.x - g.ship.x, body.y - g.ship.y);
    return dist < body.radius + SHIP.dockRadius + extraReach && shipSpeed(g.ship) < SHIP.dockMaxSpeed;
  };
  simulate(game, 900, (g) => {
    if (g.screen !== 'play' || g.harvest) return blankInput();
    // Fuel is the decision: below 50, fly to the nearest station and dock.
    if (g.ship.fuel < 50) {
      const station = nearestStation(g);
      if (dockedHere(g, station, 30)) {
        dock(g);
        return blankInput();
      }
      return flyTo(g, station);
    }
    const target = nearestUnscanned(g);
    if (target) return flyTo(g, target);
    // All scanned: harvest the richest worlds until the credits clear 200.
    if (g.credits < WIN_CREDITS) {
      const rich = [...g.sector.planets].filter((p) => !p.harvested).sort((a, b) => b.ore - a.ore)[0];
      if (rich) {
        if (dockedHere(g, rich, 0)) {
          dock(g);
          return blankInput();
        }
        return flyTo(g, rich);
      }
    }
    // Contract fulfilled — the win screen is already up by now.
    return blankInput();
  });
  // If the honest route fell short (it should not — three rich harvests
  // clear 200 credits on their own), say so loudly instead of faking it:
  // the caller reads window.__vela.state() and the shot report shows it.
  if (game.screen !== 'won') {
    console.warn(`shotEnd: honest route ended ${game.screen} with ${game.credits} cr, ${game.scannedCount}/9 scanned`);
  }
  return game;
}

export const SHOTS = { start: shotStart, play: shotPlay, discovery: shotDiscovery, end: shotEnd };
export { gameState };
