// Everything the eye sees: the sector, the ship, the HUD, the log, the
// minimap, the title and end screens. Canvas 2D only, no images, no fonts
// from the network — every world is painted procedurally from its kind and
// its paint seed, so each planet reads as a place in one frame.
import { COLOURS, SHIP, WORLD } from './config.js';
import { dockableBodies } from './game.js';
import { mulberry32, range } from './random.js';
import { shipSpeed } from './ship.js';

const FONT_UI = 'system-ui, "Segoe UI", sans-serif';
const FONT_NUM = '"SF Mono", ui-monospace, Menlo, Consolas, monospace';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Camera top-left, centred on the ship, clamped inside the sector. */
export function cameraFor(game, viewWidth, viewHeight) {
  const x = WORLD.width <= viewWidth
    ? (WORLD.width - viewWidth) / 2
    : clamp(game.ship.x - viewWidth / 2, 0, WORLD.width - viewWidth);
  const y = WORLD.height <= viewHeight
    ? (WORLD.height - viewHeight) / 2
    : clamp(game.ship.y - viewHeight / 2, 0, WORLD.height - viewHeight);
  return { x, y };
}

/** Wrap `text` to `maxWidth` at `font` on `ctx`, returning lines. */
function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawStars(ctx, game, camera, viewWidth, viewHeight) {
  for (const star of game.sector.stars) {
    const factor = 0.35 + star.layer * 0.2;
    const spanX = viewWidth + 40;
    const spanY = viewHeight + 40;
    const sx = (((star.x - camera.x * factor) % spanX) + spanX) % spanX - 20;
    const sy = (((star.y - camera.y * factor) % spanY) + spanY) % spanY - 20;
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(game.elapsed * 1.4 + star.phase));
    ctx.globalAlpha = twinkle * (0.5 + star.layer * 0.25);
    ctx.fillStyle = star.layer === 2 ? COLOURS.starlight : COLOURS.dimStar;
    ctx.beginPath();
    ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNebulae(ctx, game, camera) {
  for (const nebula of game.sector.nebulae) {
    const sx = nebula.x - camera.x;
    const sy = nebula.y - camera.y;
    const gradient = ctx.createRadialGradient(sx, sy, 0, sx, sy, nebula.radius);
    gradient.addColorStop(0, nebula.colour);
    gradient.addColorStop(1, 'rgba(7, 11, 22, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(sx, sy, nebula.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSectorEdge(ctx, camera, viewWidth, viewHeight) {
  ctx.strokeStyle = 'rgba(143, 163, 192, 0.25)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(-camera.x, -camera.y, WORLD.width, WORLD.height);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(143, 163, 192, 0.6)';
  ctx.font = `600 11px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.fillText('KESTREL SECTOR — SURVEY BOUNDARY', WORLD.width / 2 - camera.x, 24 - camera.y);
}

/** One planet, painted from its kind and paint seed. */
function drawPlanet(ctx, planet, camera, time) {
  const sx = planet.x - camera.x;
  const sy = planet.y - camera.y;
  const r = planet.radius;
  if (sx < -r - 80 || sx > ctx.canvas.width + r + 80 || sy < -r - 80 || sy > ctx.canvas.height + r + 80) return;
  const rng = mulberry32(planet.paintSeed);

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(sx, sy, r * 0.7, sx, sy, r * 1.45);
  glow.addColorStop(0, planet.glow + '33');
  glow.addColorStop(1, planet.glow + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Rings go behind the disc for a ringed world.
  if (planet.kind === 'ringed') drawRing(ctx, sx, sy, r, planet.ringTilt, true);

  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = planet.base;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  paintSurface(ctx, planet, sx, sy, r, rng, time);
  // Night side: the terminator, always on the same side so the light reads.
  const shade = ctx.createRadialGradient(sx - r * 0.55, sy - r * 0.55, r * 0.2, sx, sy, r * 1.25);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, 'rgba(2, 4, 10, 0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  ctx.restore();

  if (planet.kind === 'ringed') drawRing(ctx, sx, sy, r, planet.ringTilt, false);

  // Rim light + the scanned marker: a scanned world wears a teal ring.
  ctx.strokeStyle = planet.scanned ? COLOURS.teal : 'rgba(232, 238, 247, 0.35)';
  ctx.lineWidth = planet.scanned ? 2.5 : 1;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (planet.scanned) {
    ctx.fillStyle = COLOURS.teal;
    ctx.font = `700 11px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('✓', sx + r * 0.75, sy - r * 0.75);
  }

  // Name label under the world.
  ctx.fillStyle = planet.scanned ? COLOURS.starlight : 'rgba(232, 238, 247, 0.75)';
  ctx.font = `600 13px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.fillText(planet.name.toUpperCase(), sx, sy + r + 20);
  if (!planet.scanned) {
    ctx.fillStyle = 'rgba(143, 163, 192, 0.8)';
    ctx.font = `11px ${FONT_UI}`;
    ctx.fillText('unscanned', sx, sy + r + 36);
  } else if (!planet.harvested) {
    ctx.fillStyle = COLOURS.amber;
    ctx.font = `11px ${FONT_UI}`;
    ctx.fillText(`${planet.ore} ore`, sx, sy + r + 36);
  }
}

function drawRing(ctx, sx, sy, r, tilt, back) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(tilt);
  ctx.scale(1, 0.28);
  ctx.strokeStyle = 'rgba(201, 168, 212, 0.75)';
  ctx.lineWidth = back ? 7 : 9;
  ctx.beginPath();
  if (back) ctx.arc(0, 0, r * 1.55, Math.PI, Math.PI * 2);
  else ctx.arc(0, 0, r * 1.55, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}

function blob(ctx, rng, cx, cy, spread, colour, count, minR, maxR) {
  ctx.fillStyle = colour;
  for (let i = 0; i < count; i += 1) {
    const x = cx + range(rng, -spread, spread);
    const y = cy + range(rng, -spread, spread) * 0.7;
    const radius = range(rng, minR, maxR);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintSurface(ctx, planet, sx, sy, r, rng, time) {
  const kinds = {
    verdant: () => {
      blob(ctx, rng, sx, sy, r * 0.6, 'rgba(20, 60, 30, 0.55)', 7, r * 0.12, r * 0.3);
      blob(ctx, rng, sx, sy, r * 0.6, 'rgba(140, 200, 120, 0.4)', 5, r * 0.1, r * 0.22);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = r * 0.08;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(sx + range(rng, -r * 0.4, r * 0.4), sy + range(rng, -r * 0.4, r * 0.4), range(rng, r * 0.3, r * 0.6), range(rng, 0, 3), range(rng, 3, 6));
        ctx.stroke();
      }
    },
    lava: () => {
      ctx.strokeStyle = 'rgba(255, 122, 47, 0.9)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        let x = sx + range(rng, -r * 0.7, r * 0.7);
        let y = sy + range(rng, -r * 0.7, r * 0.7);
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 0; j < 4; j += 1) {
          x += range(rng, -r * 0.3, r * 0.3);
          y += range(rng, -r * 0.3, r * 0.3);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      blob(ctx, rng, sx, sy, r * 0.5, 'rgba(255, 90, 20, 0.5)', 4, r * 0.08, r * 0.18);
    },
    swamp: () => {
      blob(ctx, rng, sx, sy, r * 0.6, 'rgba(30, 40, 16, 0.6)', 8, r * 0.12, r * 0.28);
      blob(ctx, rng, sx, sy, r * 0.6, 'rgba(120, 140, 70, 0.45)', 5, r * 0.08, r * 0.2);
    },
    ice: () => {
      ctx.strokeStyle = 'rgba(90, 140, 190, 0.7)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 7; i += 1) {
        const x1 = sx + range(rng, -r, r);
        const y1 = sy + range(rng, -r, r);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + range(rng, -r * 0.5, r * 0.5), y1 + range(rng, -r * 0.5, r * 0.5));
        ctx.stroke();
      }
      blob(ctx, rng, sx, sy - r * 0.7, r * 0.5, 'rgba(255, 255, 255, 0.75)', 3, r * 0.15, r * 0.3);
      blob(ctx, rng, sx, sy + r * 0.7, r * 0.5, 'rgba(255, 255, 255, 0.6)', 3, r * 0.15, r * 0.28);
    },
    gas: () => {
      const bands = ['rgba(242, 193, 132, 0.5)', 'rgba(160, 100, 50, 0.45)', 'rgba(220, 170, 110, 0.4)', 'rgba(140, 80, 40, 0.4)'];
      for (let i = 0; i < 7; i += 1) {
        ctx.fillStyle = bands[i % bands.length];
        const y = sy - r + (i * r * 2) / 7;
        ctx.fillRect(sx - r, y, r * 2, r * 2 / 7);
      }
      ctx.fillStyle = 'rgba(200, 70, 40, 0.75)';
      ctx.beginPath();
      ctx.ellipse(sx + r * 0.3, sy + r * 0.25, r * 0.28, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    },
    barren: () => {
      for (let i = 0; i < 9; i += 1) {
        const x = sx + range(rng, -r * 0.7, r * 0.7);
        const y = sy + range(rng, -r * 0.7, r * 0.7);
        const cr = range(rng, r * 0.06, r * 0.18);
        ctx.fillStyle = 'rgba(30, 30, 36, 0.6)';
        ctx.beginPath();
        ctx.arc(x, y, cr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200, 200, 210, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, cr, Math.PI * 0.9, Math.PI * 1.7);
        ctx.stroke();
      }
    },
    desert: () => {
      ctx.strokeStyle = 'rgba(120, 80, 30, 0.5)';
      ctx.lineWidth = r * 0.06;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.arc(sx + range(rng, -r * 0.3, r * 0.3), sy + range(rng, -r * 0.3, r * 0.3), range(rng, r * 0.35, r * 0.7), Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
      blob(ctx, rng, sx, sy, r * 0.6, 'rgba(230, 190, 120, 0.4)', 5, r * 0.1, r * 0.25);
    },
    ocean: () => {
      ctx.strokeStyle = 'rgba(120, 200, 240, 0.5)';
      ctx.lineWidth = r * 0.07;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.arc(sx + range(rng, -r * 0.4, r * 0.4), sy + range(rng, -r * 0.4, r * 0.4), range(rng, r * 0.3, r * 0.6), range(rng, 0, 3), range(rng, 3, 6));
        ctx.stroke();
      }
      blob(ctx, rng, sx, sy - r * 0.75, r * 0.5, 'rgba(255, 255, 255, 0.7)', 2, r * 0.18, r * 0.3);
      blob(ctx, rng, sx, sy, r * 0.5, 'rgba(30, 90, 130, 0.5)', 4, r * 0.12, r * 0.26);
    },
    ringed: () => {
      const bands = ['rgba(201, 168, 212, 0.45)', 'rgba(120, 90, 140, 0.45)', 'rgba(180, 140, 190, 0.4)'];
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = bands[i % bands.length];
        const y = sy - r + (i * r * 2) / 5;
        ctx.fillRect(sx - r, y, r * 2, r * 2 / 5);
      }
      blob(ctx, rng, sx, sy, r * 0.6, 'rgba(60, 40, 80, 0.5)', 4, r * 0.1, r * 0.24);
    },
  };
  (kinds[planet.kind] || kinds.barren)();
}

function drawStation(ctx, station, camera, time) {
  const sx = station.x - camera.x;
  const sy = station.y - camera.y;
  ctx.save();
  ctx.translate(sx, sy);
  // Solar wings.
  ctx.fillStyle = '#2a4a6b';
  ctx.fillRect(-46, -7, 30, 14);
  ctx.fillRect(16, -7, 30, 14);
  ctx.strokeStyle = 'rgba(87, 217, 197, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-46, -7, 30, 14);
  ctx.strokeRect(16, -7, 30, 14);
  // Hub.
  ctx.fillStyle = '#c8d2de';
  ctx.fillRect(-16, -16, 32, 32);
  ctx.fillStyle = '#1d4f7d';
  ctx.fillRect(-10, -10, 20, 20);
  // Blinking beacon.
  const blink = 0.5 + 0.5 * Math.sin(time * 3);
  ctx.fillStyle = `rgba(255, 180, 84, ${0.4 + 0.6 * blink})`;
  ctx.beginPath();
  ctx.arc(0, -22, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = COLOURS.starlight;
  ctx.font = `600 12px ${FONT_UI}`;
  ctx.textAlign = 'center';
  ctx.fillText(station.name.toUpperCase(), sx, sy + 44);
  ctx.fillStyle = COLOURS.teal;
  ctx.font = `11px ${FONT_UI}`;
  ctx.fillText('refuel · sell ore', sx, sy + 60);
}

function drawAnomaly(ctx, anomaly, camera, time) {
  const sx = anomaly.x - camera.x;
  const sy = anomaly.y - camera.y;
  if (anomaly.kind === 'storm') {
    ctx.strokeStyle = 'rgba(226, 112, 58, 0.7)';
    for (let i = 0; i < 3; i += 1) {
      const radius = 40 + i * 26 + Math.sin(time * 2 + i) * 8;
      ctx.lineWidth = 3 - i * 0.7;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, time * 0.8 + i * 2, time * 0.8 + i * 2 + Math.PI * 1.2);
      ctx.stroke();
    }
    ctx.fillStyle = COLOURS.rust;
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('ION STORM', sx, sy + 120);
    return;
  }
  if (anomaly.collected) return;
  if (anomaly.kind === 'signal') {
    const pulse = 1 + 0.15 * Math.sin(time * 3);
    ctx.strokeStyle = COLOURS.teal;
    ctx.lineWidth = 2;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(pulse, pulse);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-14, -14, 28, 28);
    ctx.restore();
    ctx.strokeStyle = 'rgba(87, 217, 197, 0.4)';
    ctx.beginPath();
    ctx.arc(sx, sy, 34 + 10 * Math.sin(time * 2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLOURS.teal;
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('THE WHISPER', sx, sy + 56);
  } else {
    // Comet Asha: bright head, trailing tail.
    ctx.strokeStyle = 'rgba(232, 238, 247, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 90, sy + 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(87, 217, 197, 0.35)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 60, sy + 22);
    ctx.stroke();
    ctx.fillStyle = '#eaf6ff';
    ctx.beginPath();
    ctx.arc(sx, sy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLOURS.starlight;
    ctx.font = `600 12px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.fillText('COMET ASHA', sx, sy + 40);
  }
}

function drawShip(ctx, game, camera) {
  const ship = game.ship;
  const sx = ship.x - camera.x;
  const sy = ship.y - camera.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Engine flame, flickering while the ship burns.
  if (ship.thrusting) {
    const flame = 20 + 10 * Math.sin(game.elapsed * 42);
    const gradient = ctx.createLinearGradient(-14, 0, -14 - flame, 0);
    gradient.addColorStop(0, 'rgba(255, 180, 84, 0.95)');
    gradient.addColorStop(1, 'rgba(255, 180, 84, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(-13, -4);
    ctx.lineTo(-14 - flame, 0);
    ctx.lineTo(-13, 4);
    ctx.closePath();
    ctx.fill();
  }
  // Swept wings.
  ctx.strokeStyle = COLOURS.starlight;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -4);
  ctx.lineTo(-17, -15);
  ctx.moveTo(-2, 4);
  ctx.lineTo(-17, 15);
  ctx.stroke();
  // Fuselage: a sleek dart, nose to the right.
  ctx.fillStyle = '#dfe7f2';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, -6);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, 6);
  ctx.closePath();
  ctx.fill();
  // Cockpit window.
  ctx.fillStyle = COLOURS.teal;
  ctx.beginPath();
  ctx.arc(7, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Engine glow.
  ctx.fillStyle = ship.thrusting ? COLOURS.amber : 'rgba(255, 180, 84, 0.5)';
  ctx.beginPath();
  ctx.arc(-12, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Nav beacon: a dashed line and a marker where the ship is headed.
  if (ship.navBeacon) {
    const bx = ship.navBeacon.x - camera.x;
    const by = ship.navBeacon.y - camera.y;
    ctx.strokeStyle = 'rgba(87, 217, 197, 0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = COLOURS.teal;
    ctx.beginPath();
    ctx.arc(bx, by, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx - 5, by);
    ctx.lineTo(bx + 5, by);
    ctx.moveTo(bx, by - 5);
    ctx.lineTo(bx, by + 5);
    ctx.stroke();
  }

  // Harvest progress ring while docked and working.
  if (game.harvest) {
    ctx.strokeStyle = 'rgba(255, 180, 84, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = COLOURS.amber;
    ctx.beginPath();
    ctx.arc(sx, sy, 30, -Math.PI / 2, -Math.PI / 2 + game.harvest.progress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawParticles(ctx, game, camera) {
  for (const p of game.particles) {
    const alpha = 1 - p.age / p.life;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x - camera.x, p.y - camera.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawScanPulse(ctx, game, camera) {
  if (!game.scanPulse) return;
  const age = game.scanPulse.age;
  const radius = (age / 1.1) * SHIP.scanRadius * 1.4;
  const alpha = Math.max(0, 0.8 * (1 - age / 1.1));
  ctx.strokeStyle = `rgba(87, 217, 197, ${alpha})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(game.scanPulse.x - camera.x, game.scanPulse.y - camera.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(87, 217, 197, ${alpha * 0.4})`;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(game.scanPulse.x - camera.x, game.scanPulse.y - camera.y, radius * 0.85, 0, Math.PI * 2);
  ctx.stroke();
}

function drawTopBar(ctx, game, width) {
  ctx.fillStyle = COLOURS.panel;
  ctx.fillRect(0, 0, width, 54);
  ctx.fillStyle = COLOURS.panelEdge;
  ctx.fillRect(0, 54, width, 1);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.starlight;
  ctx.font = `700 17px ${FONT_UI}`;
  ctx.fillText('VELA SURVEY', 16, 24);
  ctx.fillStyle = COLOURS.dimStar;
  ctx.font = `11px ${FONT_UI}`;
  ctx.fillText('KESTREL SECTOR · SURVEY SHIP', 16, 42);

  const right = width - 16;
  let x = right;
  const stat = (label, value, colour) => {
    ctx.textAlign = 'right';
    ctx.fillStyle = COLOURS.dimStar;
    ctx.font = `600 10px ${FONT_UI}`;
    ctx.fillText(label, x, 20);
    ctx.fillStyle = colour || COLOURS.starlight;
    ctx.font = `700 17px ${FONT_NUM}`;
    ctx.fillText(value, x, 42);
    x -= ctx.measureText(value).width + 34;
  };
  const minutes = Math.floor(game.timeLeft / 60);
  const seconds = Math.floor(game.timeLeft % 60);
  stat('TIME', `${minutes}:${String(seconds).padStart(2, '0')}`, game.timeLeft < 60 ? COLOURS.rust : COLOURS.starlight);
  stat('CREDITS', `${game.credits} cr`, COLOURS.amber);
  stat('ORE', `${game.ore}`, COLOURS.starlight);
  stat('WORLDS', `${game.scannedCount}/9`, game.scannedCount === 9 ? COLOURS.teal : COLOURS.starlight);
  // Fuel bar sits left of the stats.
  const barWidth = 150;
  const barX = x - barWidth;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.dimStar;
  ctx.font = `600 10px ${FONT_UI}`;
  ctx.fillText('FUEL', barX, 20);
  ctx.fillStyle = 'rgba(143, 163, 192, 0.25)';
  ctx.fillRect(barX, 28, barWidth, 12);
  const fuelColour = game.ship.fuel < 25 ? COLOURS.rust : COLOURS.amber;
  ctx.fillStyle = fuelColour;
  ctx.fillRect(barX, 28, barWidth * (game.ship.fuel / 100), 12);
  ctx.fillStyle = COLOURS.starlight;
  ctx.font = `700 13px ${FONT_NUM}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(game.ship.fuel)}`, barX + barWidth, 40);
}

function drawLog(ctx, game) {
  const x = 16;
  const y = 70;
  const width = 330;
  ctx.fillStyle = COLOURS.panel;
  ctx.fillRect(x, y, width, 196);
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width, 196);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOURS.teal;
  ctx.font = `700 11px ${FONT_UI}`;
  ctx.fillText('DISCOVERY LOG', x + 12, y + 20);
  ctx.font = `12px ${FONT_NUM}`;
  const entries = game.log.slice(-6);
  let lineY = y + 42;
  for (const entry of entries) {
    ctx.fillStyle = 'rgba(232, 238, 247, 0.85)';
    const lines = wrapText(ctx, entry, width - 24);
    for (const line of lines) {
      if (lineY > y + 186) break;
      ctx.fillText(line, x + 12, lineY);
      lineY += 15;
    }
  }
}

function drawMinimap(ctx, game, width) {
  const mapWidth = 210;
  const mapHeight = 150;
  const x = width - mapWidth - 16;
  const y = 70;
  const scaleX = mapWidth / WORLD.width;
  const scaleY = mapHeight / WORLD.height;
  ctx.fillStyle = COLOURS.panel;
  ctx.fillRect(x, y, mapWidth, mapHeight);
  ctx.strokeStyle = COLOURS.panelEdge;
  ctx.strokeRect(x + 0.5, y + 0.5, mapWidth, mapHeight);
  ctx.fillStyle = COLOURS.teal;
  ctx.font = `700 10px ${FONT_UI}`;
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR MAP', x + 8, y + 15);
  for (const planet of game.sector.planets) {
    const px = x + planet.x * scaleX;
    const py = y + 18 + planet.y * (scaleY * 0.88);
    ctx.fillStyle = planet.scanned ? COLOURS.amber : 'rgba(232, 238, 247, 0.5)';
    ctx.beginPath();
    ctx.arc(px, py, planet.scanned ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
    if (!planet.scanned) {
      ctx.strokeStyle = 'rgba(232, 238, 247, 0.7)';
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const station of game.sector.stations) {
    ctx.fillStyle = COLOURS.teal;
    ctx.fillRect(x + station.x * scaleX - 3, y + 18 + station.y * (scaleY * 0.88) - 3, 6, 6);
  }
  for (const anomaly of game.sector.anomalies) {
    if (anomaly.collected || anomaly.kind === 'storm') continue;
    ctx.fillStyle = COLOURS.amber;
    const ax = x + anomaly.x * scaleX;
    const ay = y + 18 + anomaly.y * (scaleY * 0.88);
    ctx.beginPath();
    ctx.moveTo(ax, ay - 4);
    ctx.lineTo(ax + 4, ay);
    ctx.lineTo(ax, ay + 4);
    ctx.lineTo(ax - 4, ay);
    ctx.closePath();
    ctx.fill();
  }
  // View rectangle + the ship.
  const camera = cameraFor(game, ctx.canvas.width / (window.devicePixelRatio || 1), ctx.canvas.height / (window.devicePixelRatio || 1));
  ctx.strokeStyle = 'rgba(232, 238, 247, 0.4)';
  ctx.strokeRect(
    x + camera.x * scaleX,
    y + 18 + camera.y * (scaleY * 0.88),
    (ctx.canvas.width / (window.devicePixelRatio || 1)) * scaleX,
    (ctx.canvas.height / (window.devicePixelRatio || 1)) * (scaleY * 0.88),
  );
  const shipX = x + game.ship.x * scaleX;
  const shipY = y + 18 + game.ship.y * (scaleY * 0.88);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(shipX + 6, shipY);
  ctx.lineTo(shipX - 5, shipY - 4);
  ctx.lineTo(shipX - 5, shipY + 4);
  ctx.closePath();
  ctx.fill();
}

function drawBottomHints(ctx, game, width, height) {
  const hint = game.screen === 'play'
    ? 'W A S D / arrows — fly · E — scan · F — dock / harvest · Click — set course · M — mute'
    : 'M — mute';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(232, 238, 247, 0.65)';
  ctx.font = `12px ${FONT_UI}`;
  ctx.fillText(hint, width / 2, height - 14);
}

function drawDockPrompt(ctx, game, width, height) {
  if (game.screen !== 'play' || game.harvest) return;
  const [nearest] = dockableBodies(game);
  if (!nearest) return;
  const y = height - 44;
  ctx.textAlign = 'center';
  if (!nearest.slow) {
    ctx.fillStyle = COLOURS.rust;
    ctx.font = `600 14px ${FONT_UI}`;
    ctx.fillText(`Slow down to dock at ${nearest.body.name}`, width / 2, y);
    return;
  }
  ctx.fillStyle = COLOURS.amber;
  ctx.font = `700 15px ${FONT_UI}`;
  if (nearest.kind === 'planet') {
    const label = nearest.body.harvested
      ? `${nearest.body.name} — already harvested`
      : `Press F — HARVEST ${nearest.body.name.toUpperCase()} · ${nearest.body.ore} ore`;
    ctx.fillText(label, width / 2, y);
  } else {
    ctx.fillText(`Press F — DOCK at ${nearest.body.name.toUpperCase()} · refuel + sell ore`, width / 2, y);
  }
}

function drawToast(ctx, game, width) {
  if (!game.toast) return;
  const age = game.toast.age;
  const alpha = age > 3 ? Math.max(0, 1 - (age - 3)) : 1;
  ctx.globalAlpha = alpha;
  const y = 108;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(7, 13, 26, 0.85)';
  ctx.font = `700 16px ${FONT_UI}`;
  const titleWidth = ctx.measureText(game.toast.text).width;
  ctx.font = `13px ${FONT_UI}`;
  const subWidth = game.toast.sub ? ctx.measureText(game.toast.sub).width : 0;
  const boxWidth = Math.max(titleWidth, subWidth) + 48;
  ctx.fillRect(width / 2 - boxWidth / 2, y - 26, boxWidth, game.toast.sub ? 62 : 40);
  ctx.strokeStyle = COLOURS.teal;
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - boxWidth / 2 + 0.5, y - 25.5, boxWidth, game.toast.sub ? 62 : 40);
  ctx.fillStyle = COLOURS.teal;
  ctx.font = `700 16px ${FONT_UI}`;
  ctx.fillText(game.toast.text, width / 2, y);
  if (game.toast.sub) {
    ctx.fillStyle = COLOURS.starlight;
    ctx.font = `13px ${FONT_UI}`;
    ctx.fillText(game.toast.sub, width / 2, y + 22);
  }
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, game, width, height) {
  ctx.fillStyle = 'rgba(4, 6, 14, 0.62)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  const top = height * 0.18;
  ctx.fillStyle = COLOURS.starlight;
  ctx.font = `800 72px ${FONT_UI}`;
  ctx.fillText('VELA SURVEY', width / 2, top + 40);
  ctx.fillStyle = COLOURS.teal;
  ctx.font = `600 20px ${FONT_UI}`;
  ctx.fillText('Chart the Kestrel sector', width / 2, top + 76);
  ctx.fillStyle = 'rgba(232, 238, 247, 0.85)';
  ctx.font = `15px ${FONT_UI}`;
  ctx.fillText('Nine unmapped worlds. One survey ship. Eight minutes of fuel decisions.', width / 2, top + 124);
  ctx.fillText('Scan every world, harvest what you find, and hold 200 credits before the clock runs out.', width / 2, top + 150);
  ctx.fillStyle = COLOURS.amber;
  ctx.font = `700 18px ${FONT_UI}`;
  const blink = 0.6 + 0.4 * Math.sin(game.elapsed * 3);
  ctx.globalAlpha = blink;
  ctx.fillText('Press ENTER to launch', width / 2, top + 204);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(232, 238, 247, 0.7)';
  ctx.font = `13px ${FONT_UI}`;
  ctx.fillText('W A S D / arrows — fly · E — scan · F — dock / harvest · Click — set course · M — mute', width / 2, top + 236);
}

function drawEnd(ctx, game, width, height) {
  const won = game.screen === 'won';
  ctx.fillStyle = won ? 'rgba(4, 14, 10, 0.66)' : 'rgba(14, 6, 4, 0.66)';
  ctx.fillRect(0, 0, width, height);
  const boxWidth = 560;
  const boxHeight = 300;
  const x = width / 2 - boxWidth / 2;
  const y = height / 2 - boxHeight / 2;
  ctx.fillStyle = COLOURS.panel;
  ctx.fillRect(x, y, boxWidth, boxHeight);
  ctx.strokeStyle = won ? COLOURS.teal : COLOURS.rust;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, boxWidth - 2, boxHeight - 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? COLOURS.teal : COLOURS.rust;
  ctx.font = `800 40px ${FONT_UI}`;
  ctx.fillText(won ? 'SECTOR CHARTED' : 'SURVEY FAILED', width / 2, y + 62);
  ctx.fillStyle = COLOURS.starlight;
  ctx.font = `15px ${FONT_UI}`;
  ctx.fillText(game.endReason, width / 2, y + 96);
  const minutes = Math.floor((480 - game.timeLeft) / 60);
  const seconds = Math.floor((480 - game.timeLeft) % 60);
  ctx.font = `14px ${FONT_NUM}`;
  ctx.fillStyle = 'rgba(232, 238, 247, 0.9)';
  ctx.fillText(`Worlds scanned  ${game.scannedCount} / 9`, width / 2, y + 140);
  ctx.fillText(`Credits  ${game.credits} cr      Ore  ${game.ore}`, width / 2, y + 168);
  ctx.fillText(`Scans  ${game.stats.scans}      Harvests  ${game.stats.harvests}      Docks  ${game.stats.docks}`, width / 2, y + 196);
  ctx.fillText(`Mission time  ${minutes}:${String(seconds).padStart(2, '0')}`, width / 2, y + 224);
  ctx.fillStyle = COLOURS.amber;
  ctx.font = `700 16px ${FONT_UI}`;
  const blink = 0.6 + 0.4 * Math.sin(game.elapsed * 3);
  ctx.globalAlpha = blink;
  ctx.fillText('Press R to fly again', width / 2, y + 268);
  ctx.globalAlpha = 1;
}

/** Draw one frame. `width`/`height` are CSS pixels; the canvas is scaled by DPR. */
export function render(ctx, game, width, height) {
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = COLOURS.space;
  ctx.fillRect(0, 0, width, height);
  const camera = cameraFor(game, width, height);
  ctx.save();
  drawNebulae(ctx, game, camera);
  drawStars(ctx, game, camera, width, height);
  drawSectorEdge(ctx, camera, width, height);
  for (const planet of game.sector.planets) drawPlanet(ctx, planet, camera, game.elapsed);
  for (const station of game.sector.stations) drawStation(ctx, station, camera, game.elapsed);
  for (const anomaly of game.sector.anomalies) drawAnomaly(ctx, anomaly, camera, game.elapsed);
  drawParticles(ctx, game, camera);
  drawScanPulse(ctx, game, camera);
  drawShip(ctx, game, camera);
  ctx.restore();

  if (game.screen === 'title') {
    drawTitle(ctx, game, width, height);
  } else {
    drawTopBar(ctx, game, width);
    drawLog(ctx, game);
    drawMinimap(ctx, game, width);
    drawToast(ctx, game, width);
    drawDockPrompt(ctx, game, width, height);
    drawBottomHints(ctx, game, width, height);
    if (game.screen === 'won' || game.screen === 'lost') drawEnd(ctx, game, width, height);
  }
}
