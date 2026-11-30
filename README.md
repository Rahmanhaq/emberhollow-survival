# emberhollow-survival

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Rahmanhaq/emberhollow-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Rahmanhaq/emberhollow-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberhollow — a complete original 2D survival game: gather wood, stone, berries and fibre by day, craft a torch, a campfire, a spear and palisades, fight gloomwolves and thornboars at night, raise the beacon at the stone circle and survive until dawn. Day-night rhythm, rain and fog, hunger and health, and a winnable goal: light the beacon, then live to see the dawn.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Play with keyboard and mouse: WASD move, click / Space swing the axe, E use (cook at a campfire, raise the beacon), F eat, 1 torch, 2 campfire, 3 spear, 4 palisade, P pause, M mute.

## How it is built

- `game/` — the playable game as static files, no build step, no network requests. `game/index.html` opens in desktop Chrome and plays offline.
- `game/src/` — the game's own source, one job per file: `config.js` (tuning), `random.js` (seeded RNG), `world.js` (rules, day-night clock, win condition), `creatures.js` (gloomwolves, thornboars), `crafting.js` (recipes), `render.js` (canvas drawing, light, HUD), `input.js` (keyboard + mouse), `audio.js` (synthesised sounds), `shots.js` (deterministic screenshot scenes), `main.js` (wiring).
- `screenshots/` — four real renders of the game's own code: day, dusk, night, dawn.
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's copy, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
