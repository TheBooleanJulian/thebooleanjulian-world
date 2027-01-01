# TheBooleanJulian World

The Singapore that TheBooleanJulian's games share: the expressways and every public street, building, junction, traffic
light, bus stop, footbridge, water and hill from OpenStreetMap and Copernicus, and the engine that drives on it (road and
street building, collision, car physics, traffic and buses, camera, sky, weather, sound, controls, minimap and map).

Used by [Straits Run](https://github.com/TheBooleanJulian/straits-run) and [Shin Sekai](https://github.com/TheBooleanJulian/shin-sekai).
It started as Straits Run's own `src/` and map, moved here on 25 December 2026 so both games run on the same world
(the plan: Shin Sekai's `docs/plans/2026-12-25-map-sync.md`).

## Using it in a game

```
npm install github:TheBooleanJulian/thebooleanjulian-world#v0.1.0
```

- Import modules by path, as `@thebooleanjulian/world/<folder>/<file>.ts` (for example `@thebooleanjulian/world/game/island.ts`). TypeScript reads
  the sources in `src/`; Node, Vite and the tests load the JavaScript that `npm run build` writes to `dist/` (it runs on
  install).
- Copy the built map into the game's public folder before dev, build and test, and keep the copy out of git:
  `node node_modules/@thebooleanjulian/world/tools/assets.mjs public`. The game then serves it as `/map/` and `/roads/`.
- Engine sound runs live in an audio worklet. A game built with Vite must say where that file ends up, or its build plays the
  older loops and warns in the console: `import worklet from '@thebooleanjulian/world/audio/sim/worklet.ts?worker&url'`, then
  `new CarSound(volume, engine, worklet)`. `npm run listen` opens a page to compare the two, and `npm run match:levels` keeps them equally loud.
- Pin a tag. A change here reaches a game only when that game moves to the new tag in a pull request.

## Rules

- **Game-neutral.** Nothing in `src/` imports from outside `src/` (`tests/boundary.test.ts`). A game's own places,
  buildings, races, menus and online play stay in the game. Where the engine needs to know about one, it offers a hook,
  such as `Furniture.blocked` (Straits Run uses it for its garage).
- **Both games, both ways.** Engine and map changes made for either game land here, in a pull request into `dev`,
  written so both games keep working. Then each game moves to the new tag.
- Branches: `feature/*` into `dev`, then `dev` into `main`. Tag releases on `main` as `vX.Y.Z`.

```
npm install
npm test        # engine and road checks
npm run build   # dist/
```

## Road data

The roads come from OpenStreetMap: both directions of every expressway, every slip road, lane counts, turn arrows, exit
numbers and destinations, bridges and tunnels. It takes four steps:

| Step | Reads | Writes |
|---|---|---|
| `npm run import:island` | Overpass extracts in `data/source/` | `data/roads/island.json`: road lines as mapped |
| `npm run import:streets` | `data/source/osm-streets.json`, `osm-lanes.json`, `island.json` | `data/roads/streets.json`: ordinary streets within 900 m of an exit |
| `npm run build:network` (1 min) | `island.json`, `streets.json` | `public/roads/network.bin`: finished shapes, heights, markings and signs, loaded by the game |
| `npm run build:map` (1 min, after `build:network`) | `data/source/singapore.osm.pbf`, `terrain-e103.tif`, `terrain-e104.tif`, `network.bin` | `public/map/`: every street, building, traffic light, bus stop, footbridge and viaduct in 2 km squares, with the coast, water, woods and the lie of the land; and `network.bin` again, its slip roads opened onto the streets |

Run `build:junctions` after every `build:map` as well: it works out where roads open into one another (paved as one area, with a yellow box where the map has traffic lights), the stop lines, the lights beside them and the pedestrian crossings. Running it again changes nothing. `src/game/junctions.ts` holds the measurements.

Run `build:buses` after every `build:map` too: it writes `public/map/buses.json`, the public bus services on each stretch of expressway and each street, from the route relations in the same OpenStreetMap file. Which services run without double-deckers is a list in `tools/build-buses.ts`, taken from [Land Transport Guru](https://landtransportguru.net/fleet-restrictions/), because the map doesn't say. How often each service runs isn't in the data: short-trip and express services are simply made rarer.

Run `build:parts` after every `build:map` too: it adds the finer buildings. Mappers have drawn over 9,000 pieces of buildings with their own heights, roofs and colours (the cab of Changi's control tower, the blocks of The Interlace), and about 7,000 roof shapes. A building with pieces is drawn from those; one that a road runs under stands above it on columns. A few landmarks whose shape the data can't say (Jewel, the Flyer, Marina Bay Sands, ArtScience Museum, the Supertrees, the two glasshouses, the National Stadium, the Esplanade) get a shape of their own in `src/game/shapes.ts`, on the map's outline and at their published or mapped height. They are our own simplified models, without names or logos.

The same step sees to it that nothing hangs in the air: where the map has no lower floors, or a road crosses them, a piece comes down to what is below it or to the ground, or gets blocks beneath wherever no road runs. Canopies, bridges between buildings, overhangs of up to 12 m (20 m high up) and high decks on several towers stay as they are; the rule is `carried` in `tools/floating.ts`. `npm run check:floating` counts what still hangs, by kind; add a latitude and longitude to list what is raised near there. `tests/floating.test.ts` fails when the map gains a piece that nothing holds.


Run `build:parking` after every `build:junctions`: it writes `public/map/parking.json`, the roadside lots, about 10,600 on 1,000 streets. Some 9,600 are public lots where they really are, from URA's outlines of 25 December 2026; the rest fill streets that OpenStreetMap says have parking and URA's file does not. To renew them, put URA's [parking lot outlines](https://data.gov.sg/datasets/d_d959102fa76d58f2de276bfbb7e8f68e/view) at `data/source/ura-parking.geojson` and run it again. Lots in URA's off-street carparks are left out for now. A lot is left out where the game's street has no room for it. `src/game/parking.ts` holds the measurements and `src/traffic/parked.ts` the cars; the same lot always holds the same car, for everyone online.

Run `build:stops` last of all, after `build:parking`: it writes `public/map/stops.json`, where each bus stop stands. A stop goes behind the kerb of its street with its pole where the map has it, and moves up to 12 m along when that spot is taken: it keeps off every carriageway, junction and parking lot, stays out from under low flyovers, and avoids buildings, crossings, traffic lights and other stops. It leans with the road's slope. 45% are the older curved shelter and the rest the modern flat one, the same for a stop every time; where neither fits it gets a single bay, and where that doesn't fit either only the pole (17 of 4,832, mostly where a building stands at the kerb). A quarter of the full shelters have an arrival display. `tools/stops.ts` holds the rules, `src/game/stops.ts` the sizes, `src/game/busstops.ts` draws them (in full within 150 m, as plain boxes to 900 m), `src/game/stopboards.ts` writes the real name, code and services on the boards of the three nearest within 60 m (the arrival minutes are made up), and the models come from `models/bus_stop`.

Run `build:parks` after every `build:map` too: it marks OpenStreetMap's parks (about 1,100) in the map squares and `cover.bin` as a kind of land of their own, so the ground, the round map and the big map show the same ones, and writes the park connectors (about 350 km) to `public/map/paths.json`. Give it the path of the `.osm.pbf` file if it is not in `data/source/`. Without `paths.json` there are no paths.

A street is drawn by `src/game/streets.ts` with its divider as straight as it can be: where a lane begins, the kerb steps out and the lanes run on. After a change there, run `settle:lights` (after `build:junctions`) and then `build:stops`, which move the lights and bus stops to the new kerb. `src/roads/piers.ts` says where decks have pillars: never in water, on a road or in a junction.

Run `settle:heights` after every `build:map` and before `build:decks`: it moves streets up or down where they cross another road, so a lorry fits between the two (4.5 m where there is room for the slope), and levels a street with a slip road that ends on it. It takes about five minutes and leaves the expressway network alone. `stepIn` in `src/roads/strip.ts` puts the walls of two roads that are mapped closer than they are wide in the middle between them.

Run `build:decks` after every `build:map`: it works out the footbridges again from the same map data, putting each one over or under a road as the map's layer numbers say, and level where it crosses only water.

Run `build:network` before every `build:map`, because the second one edits the first one's file. The three source files are too big for the
repo: an OpenStreetMap extract of Singapore in PBF format, and the two Copernicus DEM GLO-30 tiles N01 E103 and N01 E104.
To refresh the expressways, run the queries in `tools/osm-island-query.txt`, `osm-junctions-query.txt` and `osm-inner-query.txt` at an
Overpass server and save the answers as `data/source/osm-island.json`, `osm-junctions.json` and `osm-inner.json` first.
`npm run fetch:osm` downloads the streets near the exits. `npm run check:roads` then drives every road end to end and lists any that can't be driven.

**No road is made up, with one exception.** The two ways out to Malaysia end in a turnaround before the checkpoint. Slip roads that meet a street
open onto the real street; six that end at a car park or at the border stop at a glowing screen, and R goes back to the road. The game loads the
squares near the car and lets them go again (`src/game/island.ts`). `src/game/streets.ts` turns the map's streets into roads,
`src/roads/street-chunk.ts` gives them kerbs, pavements, parapets and tunnels, `src/game/furniture.ts` adds lights, bus shelters and bridges, and
`src/game/solids.ts` makes trees, lamps, posts, shelters, gantry legs and footbridges solid near the car; whatever draws them lists where they stand. `src/game/ground.ts` draws the land and the water. Water is drawn 0.9 m below its banks by following the line of sight in the shader, and a bank never hides more than 2.4 m of it, so narrow canals can be seen from the road, so it adds no shapes. You can drive on the grass; in water the car sinks to its doors and is put back on the road, as it is if it falls below the ground.

ERP gantries: OpenStreetMap maps 32, and LTA's list of the gantries that charge (`src/game/erp-rates.ts`, our own content) adds the
ones it lacks. Each charging gantry has its own car rates by half-hour from LTA (its release of 23 November 2026, and the May 2026
tables for slots that release didn't change); where no source gave a slot, the rate is our estimate and the display says so. At
peak hours they beep and show the charge, but nothing is ever deducted. Gantries LTA no longer lists stand bare and stay silent.
Charging gantries have a rate board, an ERP Charge Zone sign and the blue ERP ovals painted in each lane since October 2026.

LTA's Road Section Line dataset (`data/roads/network.json`, `npm run import:roads`) is an independent second source for the TPE
and northern KPE. The tests check that our carriageways run either side of its centrelines. It isn't part of the game itself.

**The lie of the land is measured; the heights of roads above it are worked out.** The land comes from the Copernicus elevation model, smoothed to take
off roofs and treetops. OpenStreetMap only says which road passes over which, so the builders find the gentlest slopes that keep joins level and crossings
clear, as if the ground were flat, and everything is then raised by the land (`src/roads/land.ts`). Building outlines are real, but only about a third have a
mapped height or storey count; the rest copy similar neighbours or use a typical height for their type. Windows, colours and roofs are
invented. Lane and shoulder widths, trees and lamps are also ours, and the timing of the traffic lights.

`island.json`, `network.bin` and everything in `public/map/` count as OpenStreetMap data under its share-alike terms and must stay publicly downloadable for
as long as the game is public; the game's credits link to them. **Keep our own content, such as race routes, in separate files.**


## Where things are

| Folder | Contents |
|---|---|
| `src/roads/`, `src/vehicle/`, `src/input/`, `src/core/`, `src/audio/`, `src/traffic/` | Road and street building, collision, car physics and damage, controls, camera, quality, sky, weather, sound, traffic and buses |
| `src/game/` | The map: loading it in squares (`island.ts`), streets, buildings, junctions, furniture, trees, signs, ground and water, speed cameras, spots to check |
| `src/ui/` | The minimap, the full map and the warning lamps |
| `tools/`, `data/roads/` | The map pipeline and its data (including URA's parking lots, see `data/roads/LICENSE.md`) |
| `public/map/`, `public/roads/` | The built map that games load |
| `models/` | Blender sources of the street furniture, outside the published package: the bus stops |
| `public/models/*.glb` | The low-poly car bodies built by `models/` in Straits Run and listed in `SHELLS`: the civilian cars, plus the police, army and ambulance bodies. Lorries, buses and motorcycles are listed in `FRAMES`: `Fleet.wearAll()` puts them on traffic, and a motorcycle carries the drawn rider. `loadShell(id)` fetches one and `CarModel.wear()` puts it on; a game that does neither keeps the body built in code. `taxi_sign.glb` is the roof sign every taxi wears, on any body (`src/vehicle/sign.ts`). `bus_stop.glb` holds the bus stops |

## License

This project is dual licensed.

- **Community Edition** — [GNU Affero General Public License v3 (AGPLv3)](LICENSE). Free to use, modify, and self-host. If you distribute a modified version or run it as a network service, you must make the corresponding source available.
- **Commercial License** — for organisations that want to embed, modify, or distribute this software without AGPLv3's obligations. See [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).
<!-- tbj:license:end -->
