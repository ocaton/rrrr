# Gangtok Downhill

Race a mountain bike down the real stairways, lanes and streets of Gangtok, in the browser. Built with Three.js.

In a race only the finish counts. The yellow line is the safe way down; stairways, dirt trails and rooftops cut the corners it goes round. How you ride scores too. The map runs from Deorali in the south, through MG Marg, VIP Colony, Enchey and the forest road, to Ganesh Tok, Hanuman Tok and Tashi View Point.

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
| Trick in the air, kick beside a rival, hold on the ground for a wheelie | E | X |
| Bell | B | B |
| Map, races and taxis | M | View |
| Start the race you are standing at | Enter | Menu |
| Change view | C | Y |
| Skip three hours | T | |
| Back to the path | R | |
| Sound on or off | N | |
| Menu | Esc | |

Any key can be changed under Menu, How to ride. Phones get on-screen buttons. On the big map, drag to move, scroll to zoom, and tap to ride from anywhere.

The first time you ride, the game teaches one move at a time and skips any you have already worked out. To go through all of them, open the menu and choose How to ride, then Practise each move.

## Tricks, chains and goals

Hold these and press E in the air. Land before the trick is mostly done and you come off.

| Trick | Hold |
|---|---|
| No-hander | Nothing |
| Superman | Pedal |
| 360 spin | Left or right |
| Backflip | Brake |
| Tailwhip | Sprint |
| 720 spin | Sprint and left or right |
| Front flip | Sprint and brake |

Tricks, jumps, drops, wheelies, near misses, smashing things and riding very fast all score. Moves close together form a chain, and each one raises the multiplier. A big chain gives you a higher top speed and more power. Slow down and the chain is banked; crash and it is gone. There are 12 goals in the menu, and each race remembers your best style score. The rules are in `src/style.js`.

## Rooftops

Eighty lines run over the rooftops. Each starts at a plank with a yellow banner, follows painted arrows from roof to roof, and comes back down to a street. They are pink on the map.

About 18,000 crates, drums, stalls, water tanks, signs and other things can be broken. They are listed in `src/smash.js`.

## Bikes

| | Good for | Watch out for |
|---|---|---|
| Trail bike | Everything | |
| Downhill bike | Stairs, roots, heavy landings | Slow to pedal |
| BMX | Jumps, tricks, tight turns | Low top speed |
| Road racer | Fast tarmac | Slides on dirt, falls after big drops |
| Old roadster | Busy streets: a loud bell, and energy returns twice as fast | Slow |

Rider and bike in the menu also sets the rider, jersey, skin and bike colours. The numbers behind each bike are in `src/bikes.js`.

## Sound and picture

All sound and music is made in code as you play (`src/audio.js`); there are no recordings. Music is a few slow chords and plucked notes, kept low. Bike, town and music have their own volumes in Settings.

If your device struggles, the extra lighting effects go first, then the picture gets softer to keep the ride smooth. Both return once there is room. Settings can fix it at Best or Fast instead.

## How it rides

- You steer by leaning. The bike takes a moment to tip in, and longer the faster you go.
- Grip depends on the ground, and on how hard the tyres are pressed into it: less over a crest, more in a dip.
- In the air, braking lifts the front wheel and pedalling drops it. Match the slope as you land and you keep your speed.
- Drivers keep left, take turns at corners, stop for people crossing, and overtake you when the other side is clear. Taxis stop for a raised arm.
- People wait for a gap before they cross. Ring the bell and they move sooner.

## What is real

The streets, stairways, ropeway line, 160 shop and place names and about 2,000 building outlines come from OpenStreetMap. The hills come from open elevation data, out to Kangchenjunga (snow peaks are drawn a little taller than life). The dirt trails are invented for the game and are not real paths. All surface textures are painted in code (`src/skins.js`).

About four in ten people on the street wear dress modelled on Sikkim's communities: the Bhutia kho, with the striped pangden apron of married women; Nepali daura suruwal with waistcoat and topi, and pharia with a shawl; and Lepcha dumpra and dumdyam. Monks walk near the monasteries. Garments follow written descriptions, simplified, and the colours are chosen for the game.

Building heights, colours and shopfronts are made up, and so are about 3,900 extra buildings, added where the map has no outlines yet. The rooftop lines are invented too, and buildings on them may have fewer floors than they would have had. Please don't ride on real roofs. The look of MG Marg, Ganesh Tok and the town was modelled by eye from openly licensed photographs on [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Gangtok); none of the photographs are in the game. A few shop names on MG Marg were read off those photographs and are not at their exact doors. The remaining signs are everyday names made up to fill the gaps (`src/names.js`). Other landmarks are modelled from written descriptions. Do Drul Chorten and VIP Colony are not on the source map, so their positions are approximate. Paths are slightly wider than in life so they are fun to ride.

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
- Ganesh Tok: [Incredible India](https://www.incredibleindia.gov.in/en/sikkim/gangtok/ganesh-tok), [Trawell](https://trawell.in/sikkim/gangtok/ganesh-tok-view-point-temple)
- Hanuman Tok: [Wikipedia](https://en.wikipedia.org/wiki/Hanuman_Tok), [Trawell](https://trawell.in/sikkim/gangtok/hanuman-tok)
- Tashi View Point: [Incredible India](https://www.incredibleindia.gov.in/en/sikkim/gangtok/tashi-view-point), [Lonely Planet](https://www.lonelyplanet.com/points-of-interest/tashi-viewpoint/1550619)
- Himalayan Zoological Park: [Central Zoo Authority](https://cza.nic.in/uploads/documents/reports/english/AR_hzpbulbuley_1920.pdf), [Incredible India](https://incredibleindia.gov.in/en/sikkim/gangtok/himalayan-zoological-park)
- Gonjang Monastery: [Government of Sikkim](https://www.sikkimeccl.gov.in/History/Monasteries/East/TinkyeGonjang.aspx)
- Ropeway: [Darjeeling Tourism](https://www.darjeeling-tourism.com/darj_000102.htm)

- Dress: Wikipedia on the [kho](https://en.wikipedia.org/wiki/Kho_(Bhutia_dress)), [dumpra](https://en.wikipedia.org/wiki/Dumpra) and [dumdyam](https://en.wikipedia.org/wiki/Dumdyam), [Costumes of Sikkim](https://www.indianetzone.com/costumes_sikkim), [Gangtok District](https://gangtokdistrict.nic.in/?p=25213)

The Legislative Assembly and Four Harmonious Friends cards are from general knowledge and have not been checked against a source.

## Rebuilding the map

`src/map.json` is generated. To refresh it:

```bash
pip install numpy scipy pillow shapely
python tools/build_map.py
node tools/find_roofs.mjs
```

The second command finds the rooftop lines again and writes `src/roofs.json`. To leave out lines that don't ride well, give it their numbers, such as `node tools/find_roofs.mjs 3,17`.

## Data credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the Open Database License. `src/map.json` is derived from it and is under the same licence.
- Elevation from [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), based on SRTM and other public sources.
