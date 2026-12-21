# Ridgewatch: Mountain Rescue Flight

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/zengxiang21/ridgewatch/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/zengxiang21/ridgewatch/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

An original flight game in plain JavaScript, made for make.fun's [Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200)
bounty. You fly the Kestrel L-4, a light rescue plane, out of a mountain strip: through beacon
rings in the valley, down to a distress beacon to drop a supply crate, or home on a failing tank.
A chase camera behind the tail, a full instrument panel, a living heightfield of ridges, forest,
snow and coast, fuel and hull that turn every sortie into a decision, and the ground waiting for
a badly flown approach.

![Ridgewatch over the coast](screenshots/1-cover.png)

## Play

The game is static files under `game/`: serve that folder with any static web server and open
`game/index.html` in desktop Chrome. Nothing is fetched over the network at run time.

```
node serve.ts          # serves game/ on http://localhost:8080
```

Or serve the folder yourself:

```
cd game && npx serve .      # or: python -m http.server 8080
```

## Hand in

`main.ts` is the entrypoint (Node 22, standard library only): it copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json` with the make.fun library in
`vendor/`. Outside the grader, `MAKEFUN_OUTPUT_DIR` stands in for `/output`:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`test/sim.test.ts` flies the model headless (terrain, take-off, ring pass, landing, crash):

```
node --experimental-strip-types test/sim.test.ts
```

## Controls

| key | does |
| --- | --- |
| `W` / `S` or `Up` / `Down` | pitch down / up |
| `A` / `D` or `Left` / `Right` | bank left / right |
| `Shift` / `Ctrl` | throttle up / down |
| `Space` | wheel brakes |
| `G` | landing gear |
| `F` | flaps |
| `E` | drop the supply crate (once the beacon is locked) |
| `C` | chase / cockpit camera |
| `P` or `Esc` | pause |
| `M` | mute |

Throttle and bank do the flying: a banked turn trades height for heading, a raised nose trades
speed for height. Watch the airspeed tape, keep the tank in mind, and only count a landing on the
pavement, wings level, gear down, slow and shallow.

## The three sorties

- **Ridge Run**: fly the eight beacon rings strung through the valley, each one buying twelve
  seconds, then land.
- **Beacon Drop**: find the hiker's distress beacon, get below it, hold it in view to lock it,
  drop the crate over the zone, and land.
- **Last Light**: airborne with a nearly dry tank. There is one strip. Land it before the light
  goes.

## Layout

```
game/index.html          the page: one canvas, no build step
game/src/main.js         boot, the screens, the fixed-step loop, shot staging
game/src/config.js       every tuning number and the palette
game/src/math.js         vectors, angles, easing
game/src/noise.js        seeded random and value noise
game/src/terrain.js      the heightfield, baked to a grid and shaded
game/src/renderer.js     the voxel-space view: per-column terrain rays, sky and sun
game/src/camera.js       the chase camera, projection and the plane's basis
game/src/aircraft.js     the flight model: thrust, lift, turn, fuel, ground contact
game/src/input.js        keyboard axes and one-shot actions
game/src/missions.js     the three sorties, rings, beacon, drop zone, objectives
game/src/worldArt.js     the plane, rings, runway, beacon, windsock and particles
game/src/hud.js          compass, tapes, ladder, engine panel, mission card, warnings
game/src/audio.js        synthesized engine, wind and chimes
game/src/shots.js        staged, repeatable scenes for the screenshots
main.ts                  the hand-in: copies game/ and screenshots/, writes the dossier
serve.ts                 a tiny static server for game/
test/sim.test.ts         the headless flight checks
```

## License

MIT. See [LICENSE](LICENSE).

