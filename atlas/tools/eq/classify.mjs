// What is each client texture? Names in EverQuest are descriptive, colour settles the rest.
export const G = { GRASS: 0, DIRT: 1, ROCK: 2, SAND: 3, SNOW: 4, FOREST: 5, MUD: 6, ASH: 7 };
export const K = { SKIP: 0, WATER: 1, LAVA: 2, GROUND: 3, STRUCT: 4, GLOW: 5 };
const WATER = /^(w\d*[ab]?|stwt\d*|w1ot|wf00s|sw\d|agua\d*|water\w*|[a-z]{1,3}w1|vewater\d|evilwater\d|underwater\d|falls?\w*|wfall\w*|waterfall\w*|spwt\w*|bwtr\w*|swwater\w*|slime\w*|river\w*|icewater\w*|bhnwtr\w*|wtr\w*|blood\w*pool)$/;
const LAVA = /^(lava\w*|lav\d\w*|lva\d*)$/;
const SKIP = /^(cloud\w*|sky\d*|clear|invis\w*|null|stars?\d*|moon\d*|sun|black|trans)$/;
const STRUCT = /(wall|wal\d|wal[a-z]?$|roof|brick|brik|plank|wood|wd\d|floor|flr|flo\d|tile|door|dor|win|wind|marb|coble|cobble|cobbl|column|pillar|stair|step|bark|carpet|ceil|ceal|trim|board|statue|palace|dock|bridg|brid|rail|fence|metal|iron|steel|gold|straw|thatch|hay(?!plow)|canvas|tent|cloth|rug|banner|flag|torch|glass|crate|barrel|book|shel[fv]|bone(?!field)|skull|glyph|symbol|sign|paint|pict|port|pool|tower|build|house|hut|log|beam|post|arch|altar|coffin|chain|throne|block|combine|combrick|chkbord|pyram|ruin|city|cab[a-z]{2,}|sarwal|konwal|kurwal|twrf|nest|jam|side\d|kbark|step|walk|plat|ped\d|stage|web|egg|chmet|mount(?!rd)|cannon|bowl)/;
const NATURAL_FLOOR = /^(jungfloor\w*|junglefloor\w*|sbjungfloor|seafloor\w*|ogcavefloor\w*|bhfloor|kurfloor\w*|jkurfloor\w*|mistfloor\w*|mountrd|mountcrush|oggmount\w*|bonefield\w*|cavedirt\w*|droflr\w*|fibone\w*|newrock\w*|frnmt\w*|mtn\w*|rkmt\w*|citymud\w*)$/;
export function classify(name, c) {
  if (!name) return { k: K.SKIP };
  const n = name.replace(/\.(bmp|dds|tga)$/i, '');
  if (SKIP.test(n)) return { k: K.SKIP };
  if (LAVA.test(n) || (c && c[0] > 190 && c[1] < 70 && c[2] < 40)) return { k: K.LAVA };
  if (WATER.test(n)) return { k: K.WATER };
  const nat = NATURAL_FLOOR.test(n);
  if (/^(sand)?canwall|^bhwall|^rockywal|^slcavwall/.test(n)) return { k: K.GROUND, t: G.ROCK }; // canyon and cave rock, whatever its name says
  if (!nat && STRUCT.test(n)) return { k: K.STRUCT };
  const [r, g, b] = c || [80, 80, 50]; const lum = (r + g + b) / 3; const mx = Math.max(r, g, b), sat = mx ? (mx - Math.min(r, g, b)) / mx : 0;
  let t = null;
  if (/snow|ice|icy|frost|glac|sgd$|^st\d+$|^drds|slcliff/.test(n) || (lum > 120 && b >= r)) t = lum > 95 ? G.SNOW : G.ROCK;
  else if (/ash|lvash|burn|lvrk|slava/.test(n) && !/grass|gs\d/.test(n)) t = G.ASH;
  else if (/rock|cliff|mtn|mnt|stone|crag|basalt|coral|cave|boulder|rkmt|frnmt|rrock|canwall|drd?g\d|dredg?\d|^st\d/.test(n) && !/grass/.test(n)) t = G.ROCK;
  else if (/sand|dune|desert|beach|^sg\d|shore|^seafloor/.test(n)) t = G.SAND;
  else if (/jung|forest|mulch|leaf|leaves|fore/.test(n)) t = G.FOREST;
  else if (/mud|swamp|swg|marsh|slm|bog/.test(n)) t = G.MUD;
  else if (/dirt|path|road|trail|soil|hayplow|drt|pth/.test(n)) t = (g > r * 1.02) ? G.GRASS : G.DIRT;
  else if (/gras|moss|field|meadow|lawn|clover/.test(n)) t = G.GRASS;
  else if (g >= r && g > b * 1.15) t = G.GRASS;
  else if (r > 105 && r - b > 40) t = G.SAND;
  else if (r > g * 1.08 && r - b > 14) t = G.DIRT;
  else if (sat < 0.2) t = G.ROCK;
  else t = G.GRASS;
  return { k: K.GROUND, t };
}

export function classifyObj(n) { const t = n.replace(/\.(bmp|dds|tga)$/i, ''); if (/^w1b?$/.test(t)) return { k: K.WATER }; if (/^lava(falls|sl|\d)/.test(t)) return { k: K.LAVA }; if (/^falloff/.test(t)) return { k: K.GLOW }; return { k: K.STRUCT }; }

// ---------- objects ----------
// species: which modern plant replaces the client's low-poly one
export function plant(n) {
  if (/^fir(tow|pole|const|board|wood)|^palamp/.test(n)) return null; // Firiona's palisade and Paineel's lamps, not firs and palms
  if (/^(nekpine|wardpine|treepine|rpine|bpine|gpine|dpine|rgpine|halpine|pine|cedar|dcedar|fir|spruce|evergr)/.test(n)) return 'fir';
  if (/^(rcedar|holepine|redwood$|trunk[2-5]$)/.test(n)) return 'fir';
  if (/^(paintree|purptree)/.test(n)) return 'oak';
  if (/^trunk[69]$/.test(n)) return 'jungle';
  if (/^fedead/.test(n)) return 'dead';
  if (/^(ictreepine|icepine|snowpine)/.test(n)) return 'snowfir';
  if (/^(icetree|ictree)/.test(n)) return 'dead';
  if (/^(dedpine|dedtree|deadtree|deadt|kstump$|trunk\d*burn|bwtree|sktree|evtree)/.test(n)) return 'dead';
  if (/^(palm|palamp|date|islandpalm|cocopalm|coco)/.test(n)) return 'palm';
  if (/^(swamptree|swtree|cypress|mangrove|willow)/.test(n)) return 'willow';
  if (/^(jntree|jtree|jungtree|kedtree)/.test(n)) return 'jungle';
  if (/^(wltree|fetree|tree|treetry|oak|elm|birch|maple|pogtree|growtree)/.test(n)) return 'oak';
  if (/^(jngrass|drgrass|grass|reed|cattail|weed)/.test(n)) return 'tallgrass';
  if (/^(jnplant|cmplant|otplant|erplant|plant|fern|bush|shrub|kedreed|bushes)/.test(n)) return n.startsWith('otplant') ? 'shrub' : 'fern';
  if (/^cactus/.test(n)) return 'cactus';
  return null;
}
/** which sort of conifer: heights, crowns and trunks follow the client's own models. h: how tall it stands, x, z: where, for the mixed ones */
export function sort(n, h, x, z, s) { const k = plant(n); if (k !== 'fir') return k; const r = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
  if (s === 'butcher' && h < 46 && r < .22) return 'rowan'; // the small yellow trees by the crossroads
  if (/^(rpine|nekpine|wardpine|treepine|rgpine|halpine|holepine|redwood)/.test(n)) return 'pine'; if (/cedar/.test(n)) return 'cedar'; if (/^(bpine|gpine)/.test(n)) return 'blue'; if (/^dpine/.test(n)) return r < .5 ? 'fir' : r < .8 ? 'cedar' : 'pine'; return k; }
export const isRock = (n) => /^(warrock|frontrock|nrrock|bhrock|dnrock|sbrock|cbrock|icrock|skyrock|basalt|cscarrock|rock|boulder|erock|snrock|gdrock|stalag|frrock)/.test(n);
// loose furniture and interior props: only worth drawing up close
export const isProp = (n) => /(chair|table|bed\d|bunk|stool|drawer|chest|urn|bookcase|shelf|rug|torch|lamp|lant|candle|crate|barrel|bench|stove|oven|sign|plate|mug|bowl|pot\d|brazier|braz|keltorch|tapestry|curtain|crystal\d|bones?\d|skull|chain|weapon|sword|shield|anvil|forge|loom|kiln|fshop|bar\d|pawhook|coffin|cage|statue(small)?$|book|scroll|flask|bottle|pillow|desk|dresser|mirror|fireplace|arm\d|drop\d|steam|clock|hang)/.test(n);
