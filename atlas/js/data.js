// Data loading: zones.json (metadata, layout, connections) and per-zone map geometry (.bin + .json)
export const CONTINENTS = {
  antonica: 'Antonica', odus: 'Odus', faydwer: 'Faydwer', kunark: 'Kunark', velious: 'Velious',
  ocean: 'Haven', planes: 'Planes',
};
export const EXP_NAMES = ['Classic', 'Ruins of Kunark', 'Scars of Velious'];
export const TYPE_NAMES = { outdoor: 'Utomhuszon', city: 'Stad', dungeon: 'Dungeon', ocean: 'Hav', plane: 'Plan' };

let DATA = null;
const mapCache = new Map();

export async function loadZones() {
  if (DATA) return DATA;
  const r = await fetch('./data/zones.json');
  DATA = await r.json();
  // index edges by zone
  for (const z of Object.values(DATA.zones)) z.edges = [];
  for (const e of DATA.edges) DATA.zones[e.a]?.edges.push(e);
  return DATA;
}
export function zones() { return DATA.zones; }
export function zone(short) { return DATA.zones[short]; }
export function edgesFrom(short) { return DATA.zones[short]?.edges || []; }
export function reverseEdge(e) { return edgesFrom(e.b).find((r) => r.b === e.a); }

/** Map geometry. Coordinates come back already converted to scene space: x = east, y = up, z = south. */
export async function loadMap(short) {
  if (mapCache.has(short)) return mapCache.get(short);
  const p = (async () => {
    const [bin, meta] = await Promise.all([
      fetch(`./data/maps/${short}.bin`).then((r) => r.arrayBuffer()),
      fetch(`./data/maps/${short}.json`).then((r) => r.json()),
    ]);
    const dv = new DataView(bin);
    const n = dv.getUint32(0, true);
    const coords = new Int16Array(bin, 4, n * 6);
    const cols = new Uint8Array(bin, 4 + n * 12, n * 4);
    const positions = new Float32Array(n * 6);
    const colors = new Float32Array(n * 6);
    const layer = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      // file: x1 y1 z1 x2 y2 z2 (map x east, map y south, z up)
      positions[i * 6 + 0] = coords[i * 6 + 0]; positions[i * 6 + 1] = coords[i * 6 + 2]; positions[i * 6 + 2] = coords[i * 6 + 1];
      positions[i * 6 + 3] = coords[i * 6 + 3]; positions[i * 6 + 4] = coords[i * 6 + 5]; positions[i * 6 + 5] = coords[i * 6 + 4];
      let r = cols[i * 4] / 255, g = cols[i * 4 + 1] / 255, b = cols[i * 4 + 2] / 255;
      layer[i] = cols[i * 4 + 3];
      // black lines (walls / terrain outlines) are unreadable on a dark 3D scene: lift them to a warm parchment tone
      const lum = 0.3 * r + 0.59 * g + 0.11 * b;
      if (lum < 0.12) { r = 0.86; g = 0.80; b = 0.62; }
      else if (lum < 0.4) { const k = 0.4 / Math.max(lum, 0.01); r = Math.min(1, r * k + 0.25); g = Math.min(1, g * k + 0.25); b = Math.min(1, b * k + 0.2); }
      colors[i * 6 + 0] = colors[i * 6 + 3] = r;
      colors[i * 6 + 1] = colors[i * 6 + 4] = g;
      colors[i * 6 + 2] = colors[i * 6 + 5] = b;
    }
    const labels = (meta.labels || []).map((l) => ({ x: l[0], y: l[2], z: l[1], r: l[3], g: l[4], b: l[5], size: l[6], text: l[7] }));
    const b = meta.bounds; // [minx, miny, minz, maxx, maxy, maxz] in map coords
    return { n, positions, colors, layer, labels, bounds: { minX: b[0], maxX: b[3], minZ: b[1], maxZ: b[4], minY: b[2], maxY: b[5] } };
  })();
  mapCache.set(short, p);
  return p;
}

/** Convert map/scene coordinates to the /loc style shown on the P99 wiki (Y, X). */
export function toLoc(sceneX, sceneZ) {
  return `${Math.round(-sceneZ)}, ${Math.round(sceneX)}`;
}

export function searchZones(q) {
  q = q.trim().toLowerCase();
  if (!q) return [];
  const out = [];
  for (const z of Object.values(DATA.zones)) {
    const hay = `${z.long} ${z.short} ${z.wiki} ${CONTINENTS[z.cont]}`.toLowerCase();
    let score = 0;
    if (z.short === q) score = 100;
    else if (z.long.toLowerCase().startsWith(q)) score = 80;
    else if (z.long.toLowerCase().split(/\s+/).some((w) => w.startsWith(q))) score = 60;
    else if (hay.includes(q)) score = 30;
    if (score) out.push({ z, score });
  }
  return out.sort((a, b) => b.score - a.score || a.z.long.localeCompare(b.z.long)).slice(0, 12).map((o) => o.z);
}
