// What can be walked in the open zones, for the yellow lines out of doors: node tools/field.mjs <zone …>   -> data/field/<zone>.bin, read by js/fieldworker.js
// Everything is measured in the page itself, in the original look: see tools/field.page.js. Nothing is drawn meanwhile.
// A=address of the atlas (http://127.0.0.1:8172/atlas/), which has to hold orig/. PORT=for the browser. C=2, 4 or 8: how many spots of four feet lie between two that count on open land, else by how large the zone is
import fs from 'node:fs'; import path from 'node:path'; import { launch } from './cdp.mjs';
/* the lifts of Kelethin, which stand still here: where one steps on and off, in the measure of the zone. From the doors of EQMacEmu: -x, height, -y */
const LIFTS = { gfaydark: [[-350, 2.2, -137.5, -350, 73.9, -137.5], [-221.4, -27.6, -872.3, -221.4, 73.9, -872.3], [136.2, 2.4, 88.7, 136.2, 73.9, 88.7]],
  /* a cave whose mouth lies under water: the net swims on top only, so here one dives. From the sea outside, in under the rock, to where the water ends */ cobaltscar: [[-1585, 45, -1135, -1566, 34, -1308, [[-1583, 2, -1160], [-1577, 2, -1178], [-1575, 12, -1205], [-1566, 22, -1230], [-1566, 28, -1250], [-1567, 36, -1270], [-1567, 37, -1290]]]],
  /* up the waterfall in the tunnel to Trakanon's Teeth, which is water all through: from the pool under it to the stream that feeds it (data/falls.json) */ swampofnohope: [[3300, 20, -1276, 3385, 138, -1248, [[3330, 24, -1276], [3347, 60, -1276], [3349, 100, -1276], [3350, 133, -1276], [3366, 137, -1262]]]] };
/* how high over the land a floor may be built and still count, else 260 feet: the great ice bridge lies at six hundred */ const HIGH = { eastwastes: 1e9, iceclad: 1e9, cobaltscar: 1e9 /* the tower up to Skyshrine */ };
/* passages too narrow for a net of sixteen feet */ const CLOSE = { cauldron: 2 };
const ROOT = path.join(import.meta.dirname, '..'), A = process.env.A || 'http://127.0.0.1:8172/atlas/', OUT = path.join(ROOT, 'data/field'); fs.mkdirSync(OUT, { recursive: true });
const c = await launch(700, 460, +(process.env.PORT || 9982)); let bad = 0; try {
  await c.go(A + '?orig&open&test&q=1'); for (let i = 0; i < 400; i++) { if (await c.ev('!!window.atlas?.ready&&atlas.mobs.list.length>0') === true) break; await c.wait(200); }
  await c.ev(fs.readFileSync(path.join(import.meta.dirname, 'field.page.js'), 'utf8') + ';0');
  for (const z of process.argv.slice(2)) { const ok = await c.ev(`fieldReady('${z}')`); if (ok !== true) { console.log(z, 'no ground', ok); bad++; continue; }
    const size = await c.ev(`(()=>{const b=atlas.oldground.I.zones['${z}'];return (b.max[0]-b.min[0])*(b.max[2]-b.min[2])})()`), C = +process.env.C || CLOSE[z] || (size < 3.2e8 ? 4 : 8); const tell = process.env.TELL && setInterval(async () => console.log(JSON.stringify(await c.ev('window.PROG?.()'))), 15000), r = await c.ev(`field('${z}',{c:${C},lifts:${JSON.stringify(LIFTS[z] || [])},high:${HIGH[z] || 260}})`); clearInterval(tell); if (!r?.zone) { console.log(z, 'FAILED', r); bad++; continue; }
    fs.writeFileSync(path.join(OUT, z + '.bin'), Buffer.from(await c.ev('PACKED'), 'base64')); console.log(JSON.stringify({ c: C, ...r })); }
  for (const l of [...new Set(c.logs.filter((l) => /^(EXC|error)/.test(l)))].slice(0, 5)) console.log(l.slice(0, 300));
} finally { c.close(); } process.exit(bad ? 1 : 0);
