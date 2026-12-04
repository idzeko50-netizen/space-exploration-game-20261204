// Vela Survey — boot. Sizes the canvas, runs the loop at a fixed timestep,
// and exposes the game for the play-test and the screenshots. In shot mode
// (?shot=start|play|discovery|end) the scene is built synchronously, drawn
// once and never animated, so the frame is deterministic.
import {
  playDiscovery,
  playDock,
  playHarvestTick,
  playLose,
  playScan,
  playWin,
  setMuted,
  setThrustHum,
  unlockAudio,
} from './audio.js';
import { createGame, gameState, restartGame, updateGame } from './game.js';
import { attachInput, clearEdgeFlags, createInput } from './input.js';
import { cameraFor, render } from './render.js';
import { SHOTS } from './shots.js';

if (!window.__vela) {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seed = Number(params.get('seed') || 1);
  const input = createInput();
  let game = createGame(seed);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
  }

  function draw() {
    resize();
    render(ctx, game, window.innerWidth, window.innerHeight);
  }

  /** A mouse click plants a nav beacon in sector space, via the camera. */
  function handleClick() {
    if (!input.click || game.screen !== 'play') return;
    const camera = cameraFor(game, window.innerWidth, window.innerHeight);
    game.ship.navBeacon = {
      x: input.click.x + camera.x,
      y: input.click.y + camera.y,
    };
  }

  function step(dt) {
    const before = {
      screen: game.screen,
      scanned: game.scannedCount,
      credits: game.credits,
      ore: game.ore,
      logLength: game.log.length,
      docks: game.stats.docks,
    };
    if (input.startPressed && game.screen === 'title') {
      game.screen = 'play';
    }
    if (input.restartPressed && (game.screen === 'won' || game.screen === 'lost')) {
      game = restartGame(game);
      game.screen = 'play';
    }
    if (input.titlePressed && (game.screen === 'won' || game.screen === 'lost')) {
      game = restartGame(game);
    }
    if (input.mutePressed) {
      game.muted = !game.muted;
      setMuted(game.muted);
    }
    handleClick();
    updateGame(game, input, dt);
    // Sound answers what changed this frame.
    if (game.screen === 'play' && before.scanned !== game.scannedCount) playDiscovery();
    else if (game.screen === 'play' && before.logLength !== game.log.length && game.scanPulse) playScan();
    if (before.ore !== game.ore && game.screen === 'play') playHarvestTick();
    if (game.stats.docks !== before.docks) playDock();
    if (game.screen === 'won' && before.screen !== 'won') playWin();
    if (game.screen === 'lost' && before.screen !== 'lost') playLose();
    setThrustHum(game.screen === 'play' && game.ship.thrusting);
    clearEdgeFlags(input);
  }

  attachInput(input, canvas, unlockAudio);

  if (shotName && SHOTS[shotName]) {
    // Deterministic shot: build the scene, draw it once, stop.
    game = SHOTS[shotName](seed);
    draw();
    window.__shotReady = true;
  } else {
    let last = performance.now();
    let accumulator = 0;
    const STEP = 1 / 60;
    const loop = (now) => {
      const frameDt = Math.min((now - last) / 1000, 0.1);
      last = now;
      accumulator += frameDt;
      while (accumulator >= STEP) {
        step(STEP);
        accumulator -= STEP;
      }
      draw();
      requestAnimationFrame(loop);
    };
    draw();
    requestAnimationFrame(loop);
  }

  window.__vela = {
    game: () => game,
    state: () => gameState(game),
    screen: () => game.screen,
  };
}
