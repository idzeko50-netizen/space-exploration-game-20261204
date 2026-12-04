// The survey ship: position, heading, velocity, fuel — and nothing else.
// Physics is plain Newtonian drift: thrust accelerates, drag is slight, the
// ship keeps gliding after the burn stops. Steering is by keys, or by a
// mouse-set nav beacon the ship steers itself toward (see game.js).
import { SHIP, WORLD } from './config.js';

export function createShip(x, y) {
  return {
    x,
    y,
    angle: -Math.PI / 2, // nose up, away from the waystation
    vx: 0,
    vy: 0,
    fuel: 100,
    thrusting: false,
    braking: false,
    navBeacon: null, // {x, y} set by a mouse click; keys override it
  };
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/**
 * Step the ship one tick. `input` carries the held keys; `dt` is seconds.
 * Returns true while the engine burns (the renderer draws the flame).
 */
export function updateShip(ship, input, dt) {
  let burning = false;
  // A nav beacon steers the ship for you: turn toward it, burn when lined
  // up, stop on arrival. Any manual key cancels it.
  if (ship.navBeacon && !input.thrust && !input.left && !input.right && !input.brake) {
    const dx = ship.navBeacon.x - ship.x;
    const dy = ship.navBeacon.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 48) {
      ship.navBeacon = null;
    } else {
      const wanted = Math.atan2(dy, dx);
      let diff = wanted - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
      ship.angle += turn;
      if (Math.abs(diff) < 0.5 && ship.fuel > 0) burning = true;
    }
  }
  if (input.left) ship.angle -= SHIP.turnRate * dt;
  if (input.right) ship.angle += SHIP.turnRate * dt;

  if (input.thrust && ship.fuel > 0) burning = true;
  if (burning) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurnPerSecond * dt);
  }
  if (input.brake) {
    // Retro burn: a short, costly way to kill drift before docking.
    const speed = shipSpeed(ship);
    if (speed > 1 && ship.fuel > 0) {
      const kill = Math.min(speed, SHIP.thrustAccel * 1.4 * dt);
      ship.vx -= (ship.vx / speed) * kill;
      ship.vy -= (ship.vy / speed) * kill;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurnPerSecond * 0.6 * dt);
    }
  }

  // Cap speed, then drift with a whisper of drag.
  const speed = shipSpeed(ship);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  const dragFactor = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The sector edge is a soft wall: bounce back in, don't leak out.
  if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 20) { ship.x = WORLD.width - 20; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 20) { ship.y = WORLD.height - 20; ship.vy = -Math.abs(ship.vy) * 0.5; }

  ship.thrusting = burning;
  ship.braking = input.brake;
  return burning;
}
