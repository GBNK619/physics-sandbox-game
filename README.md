# TUMBLEWORKS — Gravity Yard

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/GBNK619/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/GBNK619/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

A physics sandbox game for the make.fun bounty
**best-physics-sandbox-game-20261129-0300** — "Make the best physics sandbox game".

## What it is

A 2D physics sandbox with a hand-written engine (gravity, collisions, friction,
torque, sleep — no libraries). Spawn crates, balls, planks, wheels, balloons and
bombs; grab and throw anything with the mouse; freeze parts mid-air; flip gravity;
summon wind; shake the yard; and blow it all up with the big BOOM button.

Beyond free play there are three challenges:

- **Tower Up** — stack a tower above the gold line and hold it for 5 seconds.
- **Knockdown** — knock all six target crates off the platform with 3 bombs and 5 balls.
- **Bridge Gap** — bridge the gap with six planks so the ball rolls to the flag.

## How to play

- Click a part in the toolbar, then click the yard to drop it (keys 1–6).
- Drag any part to grab and throw it. **G** grab · **X** delete · **F** freeze · **D** duplicate.
- **B** boom · **Space** quake · **R** reset · **P** pause · **M** mute.
- Pick a mode from the toolbar: Sandbox or one of the three challenges.

## How to run

```sh
node serve.ts
# open http://localhost:8080
```

Or hand it in:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Tech

- Static files under `game/` — no build step, no network requests.
- Custom physics engine in `game/js/physics.js` (circles + oriented boxes,
  impulse solver with friction, positional correction, sleep).
- WebAudio synth for thuds, booms, clicks and the win chime — no audio files.
- Everything drawn on canvas by hand; the toolbar, HUD and overlays are DOM.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=7f0qee22&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
