# Skyharbor Run

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/txwhoyy/flight-game-369/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/txwhoyy/flight-game-369/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

**Skyharbor Run: 12 island airstrips, 36 target rings, 6 aircraft liveries — chase-view flight over a volcanic archipelago.**

A complete browser flight game entered in the [make.fun best flight game competition](https://make.fun/c/best-flight-game-20261219-1200).
Thread three glowing target rings on each of the twelve mail legs, manage throttle,
stall speed, fuel, flaps, landing gear and airframe damage, ride the thermal beside
Vulka Prime, and land gently on island runways to refuel, repair and load the next
mail sack. The chase view keeps the aircraft in frame over recognisable volcanic
terrain, with a runway or target ring ahead and altitude, speed and heading on the
HUD above five lit cockpit instruments.

## Play

Serve the static game folder with any static HTTP server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

No network request, build step or library is needed: every script and style is a
file under `game/`, split by job into `world-data.js` (the 12 airstrips, 36 rings
and 6 liveries), `flight-model.js`, `render-archipelago.js`, `hud-instruments.js`
and `main-game.js`.

## Controls

- **W / S** throttle, **A / D** or arrow keys bank, **up / down** pitch, mouse steers
- **G** landing gear, **F** flaps, **B** brake, **C** camera, **P** pause, **R** restart
- **1-6** choose among the six aircraft liveries

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the
output directory and writes `dossier.json` with the kit's `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Built for [make.fun](https://make.fun) — referral code `g586rfkm`.
