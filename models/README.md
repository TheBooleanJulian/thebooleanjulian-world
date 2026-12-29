# Low-poly street furniture

Flat-shaded models built in Blender 5.3 from scripts, as Straits Run does for its cars. Hand edits to a `.blend` are lost on the next build.

| Path | What it is |
|---|---|
| `bus_stop/` | The bus stops: `Flat`, the modern one, `Curved`, the older one with a name board, `Short`, a single bay, and `Post`, only the pole; each with an `_Away` shape for the distance. `Display` is the arrival display. `build_bus_stop.py` writes the `.blend` and `.glb`; `render_bus_stop.py` renders the `.glb` from the reference sheet's angles |

```
blender --background --factory-startup --python models/bus_stop/build_bus_stop.py
blender --background --factory-startup --python models/bus_stop/render_bus_stop.py -- <folder for the pictures>
```

Copy the `.glb` to `public/models` after a rebuild. When a size changes, change `src/game/stops.ts` and `solidsOf` in `src/game/busstops.ts` with it and run `npm run build:stops`.

The build prints the triangles in each part. Under each root the parts are separate meshes (`Flat_Roof`, `Curved_Glass` and so on), with one 1024 px picture and one UV set for all. x runs to the right as seen from the road, which is the way buses drive, and +z faces the road.
