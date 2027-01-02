# EQ Pilot

The whole Project 1999 world as a single landscape in the browser. Zoom from all five continents down to the
blades of grass, go down into the dungeons floor by floor, and step through the portals to the planes.

## Start

1. Run **`Bygg Norrath.bat`** once. It reads your EverQuest installation and creates `atlas/world/`
   (about 300 MB, a few minutes). Needs Node 22 or later and Google Chrome.
   If the game is somewhere else: `node atlas/tools/eq/build.mjs "D:/Games/EverQuest"`.
2. Run **`Starta Norrath Atlas.bat`** (needs Python) and open `http://localhost:8139/atlas/`.

`atlas/world/` holds models and textures from the game client. They belong to Daybreak, so they are kept out of
git and must not be published or shared.

## The public edition (`atlas/open/`)

When `atlas/world/` is missing, as on GitHub Pages, `atlas/open/` is shown instead. It holds no models or
textures from the game: houses, walls, bridges, dungeons and planes are built anew with surfaces of our own and CC0
textures, and the colours of the land are our own. The shapes are measured in the game: the terrain, where every tree
stands, and the walls, roofs, heights and materials of every building. Unrest is modelled by hand from the same measures.
Walls, floors, roofs and most furniture follow the measured shapes closely; statues, boulders, trees and the pictures on the
surfaces are our own.
See it locally at `http://localhost:8139/atlas/` (`?exact` opens the old exact edition, if it has been built). Rebuild it with `node atlas/tools/eq/build.mjs --open`.

## Controls

| Input | What it does |
|---|---|
| Scroll | Zoom toward the pointer. Over deep water the zoom goes on below the surface |
| Drag / right-drag | Move / turn and tilt |
| Click, double-click | Zone info, zoom in |
| W A S D, Q E | Move and turn |
| F | Fly freely: mouse and WASD, E or space up, Q down, Shift is faster |
| V, the Walk button | Go on foot at natural size: mouse and WASD, Shift runs, space jumps. Floors, stairs and walls are solid. In water you swim: look down or press Q to dive, space to rise. V takes off again |
| Find from zone line, on the card of a named mob | Puts you on your feet at the zone line, with a yellow line to follow to where it lives. You walk it yourself. Where several zone lines lead in (Lower Guk, Blackburrow, Runnyeye, the Warrens, both parts of Solusek's Eye) you are asked which one. So far in Old Sebilis, both parts of Guk, Befallen, Blackburrow, Howling Stones, the Crypt of Dalnir, Kaesora, Kurn's Tower, Najena, Permafrost, Runnyeye, both parts of Solusek's Eye, the Catacombs of Qeynos, Splitpaw, the Warrens, Chardok, Droga, Nurga, Veeshan's Peak, the Temple of Solusek Ro, Sleeper's Tomb, Dragon Necropolis, the Temple of Veeshan and Kedge Keep, and, shopkeepers too, in the cities of Kaladim, Neriak and Ak'Anon, High Keep and the Palace of Erudin, and to some of those in Velketor's Labyrinth, the Crystal Caverns, the Tower of Frozen Shadow, Thurgadin, Icewell Keep, Skyshrine and Siren's Grotto |
| Find the way through, on the card of a zone with more than one way out | A yellow line on foot from one zone line to the next one, for example from Everfrost through Blackburrow to Qeynos Hills. Where several lead on you are asked which one. So far in Blackburrow, Kaladim, the Qeynos Aqueducts, Runnyeye, Solusek's Eye, Nagafen's Lair, the mines of Nurga and Droga, Neriak, Upper Guk, the Warrens, Skyshrine, Thurgadin, Siren's Grotto and the Temple of Veeshan (in to the Plane of Mischief only) |
| The address in the browser | Follows along, so that it can be copied as it stands: to that monster, zone, quest or item by name, otherwise to just what you see (`?see=`) or where you stand (`?at=`), measured from the corner of the zone. In Gear it is that of what is worn |
| The graphics, when nobody has chosen | Begin on medium, on low with a card built into the processor by Intel, and on lowest on the simplest phones. What a picture costs decides the rest, measured a few pictures at a time. An Intel card goes up to medium when the map has run evenly for half a minute and one stands still. Nothing at the start gives the card more than a small piece of work at a time: Windows starts a card again that is busy with one thing for two seconds |
| Gear, beside Quests | A page of its own (`dress/`): a character of any of the thirteen races and fourteen classes, man or woman, with the game's inventory window to the left and the menu of the map on top. A slot chosen there shows only that one; `Advise me` ranks what to get for it, or for all gear what to go for next, and `Why?` shows the points of an item line by line (`advice.mjs`: rules of thumb, not measured on Project 1999); `Pick items` searches everything the class can wear. A press on an item opens it on the P99 wiki. The stats of an item are those of the P99 wiki where it has them, otherwise of EQMacEmu; what the wiki says no longer drops, or only names a zone for, is never advised. Save keeps outfits in the browser, the address in the browser is always that of exactly that outfit. Its bodies and pictures are the client's own and are not in git, see `data/original.json` |
| My gear, in Gear | Reads the file that the game writes after `/outputfile inventory` (`dress/mine.mjs`): puts on what one wears in the game, finds the class and race that fit, and counts what lies in the bags and the bank as one's own. "Only what I have already" under "I can use" keeps the advice to that. In Chrome and Edge on a computer the file is remembered and read again by itself when the game has written it anew; what somebody has put on only to try is never taken off by that. Firefox does so until the page is left. The file is read in the browser and sent nowhere; what it says, and which file it is, is kept in this browser until one presses Forget it |
| The line under the top row | Tells of Live and Gear the first time somebody has the map before them (`js/tip.js`), once in a browser and never again. Where Live cannot run it tells of Gear alone. How many saw it, pressed it and closed it is counted |
| Live, beside Gear (beta) | The map follows the game (`js/follow.js`). One chooses the log that the game writes (`eqlog_<name>_<server>.txt`, after `/log on`), and the page reads on in it once a second: the zone from "You have entered", the place and the direction from `/loc`, the card of a named after `/con`, a clock for those who have been killed where the time is known or one writes it oneself, said aloud a minute before and when it is time (only with a voice that lies on the computer), the damage a second of everybody in the fight, where one died, and the way from where one stands to the next zone or to a named, drawn in yellow and seen from one's own eyes, also in a small window over the game, where an arrow tells the next turn as the guide in a car does; that window holds a page of its own (`?gps`), so it goes on whatever one does on the map (`js/gps.js`, `js/route.js` ties the ways in `data/ways` together; `BACK=1 node tools/ways.mjs <zone>` finds the ways up again after a drop). The browser remembers which file it was. Small window puts the same on top of a game that runs in a window. The log is read in the browser only, it is never sent or saved; only the name of the zone the map stands in is counted, as on every visit. How far one gets is counted in seven fixed words (opened, file chosen, file from last time, first `/loc`, goal chosen, got there, small window), and nothing else. Needs Chrome, Edge or Firefox on a computer. Firefox reads the file in a way of its own (`js/open.js`) and cannot remember it for the next visit The small window has − and + of its own, kept in the browser (`eq-live-zoom`), and when the log has been silent for three minutes Live says what to write. A log can also be dropped on the map (`dropped` in `js/open.js`): the browser opens nothing under Program Files or AppData when it is chosen, but takes what is dropped. |
| L, or Levels | Colours the land by the level of the ordinary monsters, from green by way of red to violet: whole zones from far above, each part of a zone from nearer by. Those much stronger than the rest have a sign of their own instead. On foot the ground is left as it is and only the level where you stand is told |
| Arrow down / up | Go down into the nearest dungeon, change floor |
| T, the Trees slider | Trees off and on, or how many are shown |
| P | Named mobs, bosses and ground spawns off and on |
| N, M, K, H, / | Names, clouds, north up, help, search |
| Esc | The whole world |

`#gfaydark` in the address opens a zone directly. `?t=18.5` picks the hour. The **Graphics** slider (or G) has six steps from lowest to very high. Lowest leaves out shadows and grass and is meant for walking on a computer without a strong graphics card. Very high (or `?ultra`) turns on volumetric clouds, sun shafts, reflections, softer shadows and denser grass. It needs a strong graphics card: on a laptop with two, the browser has to be given the strong one in Windows Settings, Display, Graphics.

The ways of the yellow lines are found with `node atlas/tools/ways.mjs <zone>`: the walker of the page tries every step from the zone line until everybody is reached, so each line can be walked, and none goes through a way out. Give `RAW=<folder>` to keep what was found: next time only those who are new are looked for. `ADD=1` is quicker when a few are missing: it goes on from the ways there are, towards each of them, shopkeepers too, and leaves the others alone.

Under the open sky there are too many places to keep a way to each. There the page finds it when it is asked for, from wherever one stands (`js/field.js`, and `js/fieldworker.js` off the main thread). `node atlas/tools/field.mjs <zone>` writes what it needs to `data/field/<zone>.bin`, a hundred kB or two: spots sixteen feet apart on bare land and four feet where something is built, and from each of them which of eight ways the walker of the page can go on. It is measured on the ground and the walls of the game itself, so `atlas/orig` has to be there. `node atlas/tools/fieldwalk.mjs <zone>` then asks for the way between all zone lines and to everybody, follows the lines on foot, and writes `data/field/index.json`: which zones have lines, from which neighbours, and who cannot be reached. Both have to be run again when the houses or the ground of a zone change. In Live the line lies still until one is sixty feet from it; then a new one is found.

## How the world is built (`tools/eq/`)

| Step | What it does |
|---|---|
| `s3d.mjs`, `image.mjs` | Read the client's archives (`.s3d`), zone files (`.wld`) and textures |
| `classify.mjs` | Decides what every texture is (grass, road, cliff, water, building) and which plant every object is |
| `zones.mjs` | Rasters the ground of each zone with the game's own heights and colours, 8 feet a square. Where two parts of a town are drawn at once and share a tunnel (Neriak) the end walls between them are removed; Upper and Lower Guk, and Solusek's Eye and Nagafen's Lair, are drawn one at a time and keep all their walls |
| `layout.mjs` | Places the zones: zone lines pull together, land masses push apart, the sea ends up at one level. Zones that share streets or corridors in the client (Freeport, Commonlands and Ro, Cabilis, Qeynos, Felwithe) are fixed to each other (`RIGID`), checked against the client's own maps |
| `foot.mjs`, `hang.mjs` | Build up the ground under the cities, and list what still hangs in the air |
| `compose.mjs` | One height field for everything. The land between the zones is invented and eroded |
| `core.mjs` | Each zone's own country: what one can walk to inside its zone lines. Where two zones reach over one another this ground comes first, and the backs of the neighbour's hills give way |
| `vale.mjs` | The valleys that a zone lies in when the land around it is higher |
| `passes.mjs` | Passages between the zones: a walkable way through every zone line |
| `brim.mjs` | Raises a rim of rock round Dagnor's Cauldron, a hole between cliffs: nothing of the country round it is seen from inside. Before `tiles.mjs`, and once more after it for the trees. |
| `walls.mjs` | The walls nobody sees round every zone: the game has them along the hills at its edge, and they are what stops whoever climbs there. Writes `data/walls.json` in the zone's own feet, so a zone may be moved without it; after a change to `joints.mjs`: `node walls.mjs <both zones>` |
| `bend.mjs` | The winding way from Butcherblock down to Dagnor's Cauldron, turned a little as it goes, so that the Cauldron does not lie on Lesser Faydark: the same length, fall, width and bends |
| `back.mjs` | Where the back of Butcherblock's mountain would lie on Lesser Faydark's ground, Lesser Faydark keeps its own |
| `bore.mjs` | Tunnels between zones |
| `delve.mjs` | Caves and tunnels under the open land: finds them, draws their rock, and opens the land at their mouths |
| `crag.mjs` | The mountain around High Pass Hold |
| `home.mjs` | The Wakening Land where the game has it, 500 level feet behind Kael Drakkel: the back of the Great Divide's mountains comes down to its rim, and the land it moved from is laid evenly again |
| `passages.mjs` | Is every passage as in the game? Lays the two zones' own zone lines on each other and tells how far apart and how far in height they lie; ends with 1 if one is further from the game than `passages.json` allows. Run it before every pull request that moves a zone |
| `tiles.mjs` | Terrain tiles in eight levels, lakes and all the trees |
| `shores.mjs` | Edges of lakes and brooks at eight feet, as the zones have them |
| `whose.mjs` | Whose country every spot is, where the rectangles of two zones overlap: the zone name and the loc on the screen go by it |
| `streets.mjs` | Cuts the land away where it came up through the lanes of Rivervale; run after `open.mjs` |
| `floors.mjs` | Finds the rooms where grass or sand comes up through the floor; `cut` takes the land out of them, wherever walls stand round them. Run it after `streets.mjs`; exit 0 is the only pass |
| `caps.mjs` | Takes out the blank wall a corridor of the game ends at behind its zone line, where the neighbour's half goes on (Oggok to the Feerrott); run after `open.mjs` |
| `structs.mjs`, `webp.mjs` | Cities, buildings, dungeons and planes |
| `seat.mjs` | Sets buildings and objects down on the finished ground |
| `clear.mjs` | Removes trees that grow through buildings, and makes those smaller that reach into one with their branches. Run it after every change to the land, the trees or the houses: a second run must find none |
| `treeshape.mjs` | For `clear.mjs`: the trees as the page draws them, twig by twig, against the walls and roofs |
| `measure.mjs` | Measures buildings on a grid: walls, roofs, floors and materials |
| `simplify.mjs` | Removes points that are not needed on flat surfaces |
| `unrest.mjs` | The manor, the hedge maze and the tunnel of the Estate of Unrest |
| `vault.mjs` | The bank in North Freeport and the houses around the square |
| `paint.mjs` | Paints the bank's own pictures into `tex/bank.webp` (only run when they change) |
| `castle.mjs` | Joins Karnor's Castle to the wall and hall in the Dreadlands: gates, yard, moat, roofs and the height of the walls |
| `keep.mjs` | Karnor's Castle in the public edition: rooms, furniture, torches and light with our own surfaces, and where the camera may go below the yard |
| `shut.mjs` | Fills in a gorge of ours over a tunnel that leads across by itself (`LINKS` in `js/walk.js`), followed by `PATCH=… tiles.mjs`, which makes only the tiles it touched. `../cross.mjs` walks such a tunnel both ways in both looks |
| `ravine.mjs` | The land on both sides of the middle of the ravine Dreadlands - Burning Woods, of the pass Eastern Wastes - Great Divide and of the gorge Lake of Ill Omen - Firiona Vie, from wall to wall as in the client (for the last two `shut.mjs` first, with the name of the first zone: it fills in the gorge of ours that led there before); then `PATCH=… tiles.mjs` for each box it prints. What one sees past the middle is the next zone itself, drawn by `js/beyond.js` |
| `places.json` | Where the zones lie. Locks the world so that a changed zone does not push the others |
| `paintestate.mjs`, `paintkarnor.mjs` | The pictures for `tex/estate.webp` and `tex/karnor.webp` (`node paint.mjs estate` or `karnor`) |
| `open.mjs`, `opengeo.mjs` | Draw the buildings and dungeons of the public edition from the measures |
| `measured.mjs` | Puts our own surfaces on every measured wall, floor and roof of the public edition, with the zone's tint and light from lamps and sky, and sews the seams so that nothing gapes |
| `surfaces.mjs` | Which of our own materials each surface in the game corresponds to, sorted by hand |
| `paintworld.mjs`, `means.json` | Our own surfaces in `tex/world.webp` (`node paint.mjs world`) and their mean colours |
| `rays.mjs` | Rays through a zone: light, shadow and a check for gaps |
| `water.mjs` | Where the game has water inside its caves (`data/wet/`), so that one can dive through flooded tunnels |
| `gates.mjs` | Every zone line, where one arrives on the other side, and the facing (`data/gates.json`) |
| `spawns.py`, `levels.mjs` | Where the ordinary monsters live and how strong they are, and from that the colours and figures of Levels (`open/levels.png`, `data/levels.json`) |
| `../crafts/jewelry.py`, `../crafts/jewelry.txt` | What players make with jewelcraft: recipes, who makes the enchanted metals and the imbued gems, and the item windows (`data/crafts.json`, `data/craft-items.json`). The text file is what the wiki says |
| `../crafts/common.py`, `../crafts/smithing.py`, `../crafts/smithing.txt`, `../crafts/tailoring.py`, `../crafts/tailoring.txt`, `../crafts/brewing.py`, `../crafts/brewing.txt`, `../crafts/fletching.py`, `../crafts/fletching.txt`, and the same pair for `alchemy`, `poison`, `tinkering`, `pottery`, `baking`, `research` and `fishing`; `../crafts/places.json` | Every craft after the jewels: `data/crafts/index.json` has only names, for the search, and the recipes (`smithing.json` and so on) and item windows (`smithing-items.json` and so on) are fetched when a card needs them. `places.json` has the parts that nobody sells or drops: what is foraged, fished or lies on the ground, and where. A new craft is a list and a small script like these, and nothing in the page has to change. `../crafts/gear.py` puts what can be worn or wielded into the list of Gear |
| `calm.mjs` | Finds surfaces that lie in one and the same plane and sets them a hair apart, so that they do not flicker |
| `roads.mjs` | The zones' own roads, read from the ground of the game |
| `labels.mjs` | Place names and zone exits |
| `../arrive.mjs` | Goes through every zone line that loads a zone, both ways, on foot, and tells where one lands wrong: in the wrong zone, falling, turned to the line or a wall, or straight out again. `node tools/arrive.mjs 1/4` takes a fourth of them, about two and a half minutes |
| `../treks.mjs` | Walks the ways between the zones in both directions; `node tools/treks.mjs lines [zone ...]` takes every passage out of doors, from where the game sets one down on the one side to where it does on the other, and calls it too long when something of ours lies between |
| `../closed.mjs` | Is it shut where the game is shut? `node tools/closed.mjs butcher gfaydark` walks and jumps at the hills between two zones from many places, and ends with 1 if anybody came over |
| `../stamp.mjs` | Run before publishing (`stamp.mjs next` raises the version number): stamps the program, the data and the textures, so that no browser mixes an old edition with a new one |

**Exactly from the game:** terrain, roads, water, buildings, dungeons and where every tree stands.
**Replaced:** the trees, the grass and the fine texture of the ground are modern.
**Invented:** the land between the zones and the distances between the continents. Cities and zones without trees in the game get no invented trees.
**Changed:** The zone lines of the game do not add up to one flat world: followed around Antonica they miss by some 17,000 feet. Every zone keeps its own shape, entrances and exits, no zone's country lies over another's, and the ways between them are longer instead. Unrest, Mistmoore and Cazic-Thule are turned half a turn so that they lie beyond their entrances. The outer walls of Mistmoore reach the ground and the crypt lies under a hill, because the game leaves them floating on the outside. North Ro, Oasis and South Ro lie in a straight line along one shore. Highpass Hold keeps Kithicor and East Karana apart instead of lying beneath them, and Paineel is level with Toxxulia. The streets of Cazic-Thule run on over its cellars and slime caves.

## Sources

- Terrain and models: your own EverQuest client.
- Zone lines: EQEmu/PEQ via [solenum/Everparser](https://github.com/solenum/Everparser).
- Place names: Brewall's maps via [devin-hart/nox-maps](https://github.com/devin-hart/nox-maps).
- Zone info: [wiki.project1999.com](https://wiki.project1999.com).
- Named mobs and ground spawns: [wiki.project1999.com](https://wiki.project1999.com) (notable NPC lists, raid encounters and item pages) and Brewall's maps.
- Places and levels of the ordinary monsters: the database of [EQMacEmu](https://github.com/SecretsOTheP/EQMacEmu). They can differ from Project 1999 here and there.
- What players make (`data/crafts.json`, `data/craft-items.json`, `data/crafts/`; jewelcraft, blacksmithing, tailoring, brewing, fletching, alchemy, poison making, tinkering, pottery, baking, spell research and fishing): the recipes come from the database of [EQMacEmu](https://github.com/SecretsOTheP/EQMacEmu), and each was checked against [wiki.project1999.com](https://wiki.project1999.com), which decides where they differ.
- Ground, bark, leaves and building materials in `tex/`: [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), CC0.

EQ Pilot is a free, unofficial fan project. It is not affiliated with or endorsed by Daybreak Game Company or Project 1999. EverQuest is a registered trademark of Daybreak Game Company LLC. The original textures and models belong to Daybreak Game Company; the rest are our own or CC0. The shapes of the zones are measured from the game and the design of the world belongs to its owners. If you hold rights to anything here and want it changed, use the Feedback button and we will fix it.
