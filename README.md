# Gangtok Free Roam

Drive a car or motorbike round the real streets of central Gangtok, in the browser. Built with Three.js.

```bash
npm install
npm run dev
```

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Drive | W A S D or arrow keys | Triggers and left stick |
| Slide | Space | A |
| Horn | H | |
| Swap car and bike | V | |
| Change view | C | |
| Skip three hours | T | |
| Back to the nearest street | R | |
| Sound | M | |

Phones get on-screen buttons.

## What is real

The streets, stairways, ropeway line, place names and about 800 building outlines come from OpenStreetMap. The hills come from open elevation data, out to Kangchenjunga (snow peaks are drawn a little taller than life).

Building heights, colours and shopfronts are made up. So are about 1,000 extra buildings, added along streets where the map has no outlines yet. Some streets are slightly wider than in life so they are fun to drive.

## Rebuilding the map

`src/map.json` is generated. To refresh it:

```bash
pip install numpy scipy pillow shapely
python tools/build_map.py
```

## Data credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License. `src/map.json` is derived from it and is under the same licence.
- Elevation from [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), based on SRTM and other public sources.
