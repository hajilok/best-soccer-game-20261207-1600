[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?ref=41fw6r6c)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/hajilok/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?ref=41fw6r6c)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/hajilok/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/reward?ref=41fw6r6c)

# SOLARIA NIGHT CUP: Floodlit 7v7 Tactical Stadium Soccer

Play tactical 7v7 night-cup football at **Estadio Solaria** (**Solaris FC** vs **Borealis SC**), completely offline in desktop Chrome with keyboard and mouse.

Built for the [make.fun Best Soccer Game bounty](https://make.fun/r/41fw6r6c) (`best-soccer-game-20261207-1600`).

## Key Mechanics
- **Passing & Through-Balls (`Left Click` / `J`, `F`)**: Ground passes and leading through-balls travel with turf roll, spin, and pass-lane telemetry toward off-ball runners.
- **Charged Rising 3D Shots (`Space` / `Right Click` / `K`)**: Full 3D `(x, y, z)` ball flight with loft elevation, Magnus curve, ground-shadow separation, crossbar ricochets, and spring-rippling goal nets.
- **Zonal Pressing & Stamina (`Shift`, `C`, `Q`, `1–3`)**: Sprint drains stamina and affects pace and composure; switch formations (`2-3-1`, `3-2-1`, `2-2-2`), call second-man presses, and shape attacking moves instead of ball-chasing.
- **Reactive Stadium & Procedural Audio**: Multi-tier twilight stadium crowd that swells on attacks and erupts with jumping fans, waving scarves, camera flashes, confetti, and Web Audio crowd roars when the ball crosses the goal line.
- **Complete 90:00 Match Flow**: Live broadcast scoreboard, match clock, set-piece restarts (kickoffs, throw-ins, corners, goal kicks), halftime, full-time match report with statistics, and instant rematch.

## Local Play & Dossier Build
```bash
node serve.ts                                  # Play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts  # Build /output + dossier.json
```
