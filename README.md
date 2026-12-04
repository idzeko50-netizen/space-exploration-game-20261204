# space-exploration-game-20261204

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/idzeko50-netizen/space-exploration-game-20261204/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/idzeko50-netizen/space-exploration-game-20261204/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Vela Survey** — a 2D space exploration game. Fly the survey ship *Vela* through the unmapped Kestrel sector: nine procedurally painted worlds to scan, ore to harvest, derelict signals and comets to chase, an ion storm to avoid — and a mission clock that makes every burn a decision. Scan all nine worlds and hold 200 credits before the clock runs out.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests, no files outside `game/`.

## How to play

- **W A S D / arrows** — thrust, brake, turn (the ship drifts: thrust is a decision, fuel is the budget)
- **E / Space** — scan pulse: chart every unscanned world in range
- **F** — dock / harvest when slow and close to a world or station
- **Click** — set a course; the ship steers itself there
- **M** — mute · **R** — fly again after the survey ends · **Esc** — back to title

Stations refuel the ship and buy ore at 2 credits a unit. The mission clock runs for 8 minutes; run out of fuel and the *Vela* is stranded.

## Files

- `game/src/config.js` — tuning numbers, the nine worlds, stations, anomalies
- `game/src/random.js` — seeded RNG (the same seed builds the same sector)
- `game/src/sector.js` — sector generation: planets, stations, anomalies, stars
- `game/src/ship.js` — ship physics: thrust, drift, nav-beacon autopilot
- `game/src/game.js` — state machine, scanning, docking, harvesting, the log, win/lose
- `game/src/render.js` — canvas drawing: planets, ship, HUD, log, sector map
- `game/src/audio.js` — synthesised WebAudio sounds (no audio files)
- `game/src/input.js` — keyboard + mouse
- `game/src/shots.js` — the four deterministic screenshot scenes
- `game/src/main.js` — boot and the fixed-timestep loop

---

<sub>Entered on [make.fun](https://make.fun/?ref=ad0wkz82&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
