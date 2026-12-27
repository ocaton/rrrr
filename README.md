# Gangtok Downhill

Race a mountain bike down the real stairways, lanes and streets of Gangtok, in the browser. Built with Three.js.

In a race only the finish counts. The yellow line is the safe way down; stairways and dirt trails cut the corners it goes round.

Play it: https://ocaton.github.io/rrrr/

```bash
npm install
npm run dev
```

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Pedal, brake, steer | W, S, A and D, or arrow keys | Triggers and left stick |
| Sprint (uses energy) | Shift | Right bumper |
| Jump | Hold Space, then let go | A |
| Trick in the air, kick on the ground | E | X |
| Bell | B | B |
| Map, races and taxis | M | View |
| Start the race you are standing at | Enter | Menu |
| Change view | C | Y |
| Skip three hours | T | |
| Back to the path | R | |
| Sound | N | |

Hold a direction while you press E: left or right spins, down is a backflip, up is a superman. Land too early and you come off. Phones get on-screen buttons.

## What is real

The streets, stairways, ropeway line, place names and about 1,100 building outlines come from OpenStreetMap. The hills come from open elevation data, out to Kangchenjunga (snow peaks are drawn a little taller than life). The dirt trails are invented for the game and are not real paths. All surface textures are painted in code (`src/skins.js`).

Building heights, colours and shopfronts are made up, and so are about 3,300 extra buildings, added where the map has no outlines yet. Landmarks are modelled from written descriptions, not from photographs. Do Drul Chorten is not on the source map, so its position is approximate. Paths are slightly wider than in life so they are fun to ride.

## Sources for the landmark facts

- MG Marg: [Wikipedia](https://en.wikipedia.org/wiki/Mahatma_Gandhi_Marg_(Gangtok)), [Film Facilitation Office](https://ffo.gov.in/locations/locationInformation/205)
- Tsuklakhang: [Wikipedia](https://en.wikipedia.org/wiki/Tsuklakhang_Palace)
- Enchey: [Wikipedia](https://en.wikipedia.org/wiki/Enchey_Monastery)
- Do Drul Chorten: [Wikipedia](https://en.wikipedia.org/wiki/Do-drul_Chorten)
- Institute of Tibetology: [Wikipedia](https://en.wikipedia.org/wiki/Namgyal_Institute_of_Tibetology)
- Lal Bazaar: [Sahapedia](https://www.sahapedia.org/lall-bazaar-living-archive)
- Paljor Stadium: [Wikipedia](https://en.wikipedia.org/wiki/Paljor_Stadium)
- Flower Exhibition Centre: [Incredible India](https://www.incredibleindia.org/content/incredible-india-v2/en/destinations/gangtok/flower-exhibition-centre-and-white-memorial-hall.html)
- Khangchendzonga National Park: [IUCN](https://worldheritageoutlook.iucn.org/node/1186)
- Ropeway: [Darjeeling Tourism](https://www.darjeeling-tourism.com/darj_000102.htm)

The Legislative Assembly and Four Harmonious Friends cards are from general knowledge and have not been checked against a source.

## Rebuilding the map

`src/map.json` is generated. To refresh it:

```bash
pip install numpy scipy pillow shapely
python tools/build_map.py
```

## Data credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License. `src/map.json` is derived from it and is under the same licence.
- Elevation from [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), based on SRTM and other public sources.
