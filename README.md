# Senja Courier — Island Post at Dusk

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/verrydimah-cpu/senja-courier-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/verrydimah-cpu/senja-courier-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An island mail plane at golden hour: thread the glowing wind rings between
eight dusk islands, drop the parcel low over the harbour cross, and put her
down on a short lamp-lit strip before the light — and the fuel — runs out.

Three sorties make the evening post round:

1. **First Post** — letters for Pulau Kecil: 4 wind rings over the channel,
   then land on Kecil Strip.
2. **Medicine Drop** — clinic supplies for Pulau Tidur: 3 rings, a low parcel
   drop over the harbour, a short strip, and an easterly crosswind.
3. **Lantern Rescue** — follow 5 lantern rings through gusty deep dusk to a
   waiting fishing crew, then bring her home to Lampu Field on fumes.

Throttle discipline matters: full power drinks the tank, slow flight stalls
with buffet and a dropping nose, and every arrival is judged — greased, firm,
hard, or bent. Score comes from rings, parcel accuracy, landing quality,
fuel and light to spare, and hull intact; each sortie earns up to three stars.

## Controls

| Input | Action |
| --- | --- |
| Shift / Ctrl | throttle up / down |
| W S or ↑ ↓ | climb / descend |
| A D or ← → | bank and turn (nose-wheel steering on the ground) |
| Space | drop the parcel |
| Click | toggle mouse steering |
| Enter | start engine / next sortie |
| P · M · R · Esc | pause · mute · restart · briefing |

Rotate at about 60 kt, keep the gold ring centred with the compass diamond,
and flare over the threshold lamps. The HUD shows altitude, airspeed and
heading up top; the lit panel carries ALT, SPD, heading gyro, VSI, fuel,
throttle and hull, with STALL and FUEL warning lamps.

## Run it

```sh
node serve.ts          # serves game/ — open the printed http://localhost URL
node smoke.mjs         # headless physics/mission tests
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in bundle + dossier
```

Plain static files under `game/` (canvas 2D, procedural WebAudio engine,
chimes and alarms — no libraries, no network, no external assets). Source is
split by job: `flight-model.js` (physics), `world.js` (archipelago),
`missions.js` (sorties and scoring), `terrain.js` (sky/sea/islands/rings),
`aircraft.js` (the plane), `hud.js` (instruments and screens), `input.js`,
`audio.js`, `shots.js` (deterministic screenshot poses) and `main.js` (loop).

Built for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200).
