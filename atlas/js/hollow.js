// Rooms below the ground that lie under the open world (the cellar of the Estate of Unrest): where the camera may go down, and how far.
// data/hollow.json: per zone a grid of cells with [floor, ceiling, ...] in the zone's own heights, written by tools/eq/estate.mjs
export class Hollow {
  constructor(J, zones, ground) { this.ground = ground; const at = (b, o) => b.map((v, i) => v + o[i & 1]); this.l = Object.entries(J).filter(([s]) => zones[s]).flatMap(([s, l]) => [l].flat().map((g) => ({ ...g, x: g.x + zones[s].off[0], z: g.z + zones[s].off[1], y: zones[s].y, level: g.level && [...at(g.level.slice(0, 4), zones[s].off), g.level[4] + zones[s].y], gate: g.gate && at(g.gate, zones[s].off), wet: (g.wet || []).map((b) => [...at(b.slice(0, 4), zones[s].off), b[4] + zones[s].y]) }))); }
  /** where a building carries its own floor over cellars and moats: the height one walks at, else far down */
  level(x, z) { for (const { level: g } of this.l) if (g && x > g[0] && x < g[2] && z > g[1] && z < g[3]) return g[4]; return -1e9; }
  // the room that holds this point: [floor, ceiling]
  cell(x, y, z) { for (const g of this.l) { const i = Math.floor((x - g.x) / g.s), j = Math.floor((z - g.z) / g.s); if (i < 0 || j < 0 || i >= g.w || j >= g.h) continue; const c = g.cells[j * g.w + i]; if (c) for (let k = 0; k < c.length; k += 2) if (y > c[k] + g.y - 1.5 && y < c[k + 1] + g.y + .5) return [c[k] + g.y, c[k + 1] + g.y]; } return null; }
  // the same, but not closer to a wall than a foot or so
  room(x, y, z) { const r = this.cell(x, y, z); return r && [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].every(([a, b]) => this.cell(x + a, y, z + b)) ? r : null; }
  /** under water, in a pond with a way through: how far below its surface, or 0 */
  wet(p) { for (const g of this.l) for (const [a, b, c, d, y] of g.wet) if (p.x > a && p.x < c && p.z > b && p.z <= d && p.y < y && (this.ground(p.x, p.z) < y || this.cell(p.x, p.y, p.z))) return y - p.y; return 0; }
  /** below the ground, among walls */
  deep(p) { return p.y < this.ground(p.x, p.z) - 1 && !!this.cell(p.x, p.y, p.z); }
  /** keep a flying camera at p, coming from o, inside the cellar or above the ground */
  limit(p, o) { const y0 = this.ground(p.x, p.z); if (p.y > y0 + 6 && o.y > y0 + 5) return; const fit = (r) => { p.y = Math.max(r[0] + 4.4, Math.min(r[1] - 1, p.y)); }; let r = this.room(p.x, p.y, p.z); if (r) return fit(r); if (p.y < y0 + 2 && this.cell(o.x, o.y, o.z) && !this.l.some(({ gate: g }) => g && p.x > g[0] && p.x < g[2] && p.z > g[1] && p.z < g[3])) { const { x, z } = p; for (const [a, b] of [[x, o.z], [o.x, z], [o.x, o.z]]) { r = this.room(a, p.y, b) || this.room(a, o.y, b); if (r) { p.x = a; p.z = b; return fit(r); } } p.copy(o); return; } p.y = Math.max(p.y, Math.max(0, y0) + 6); }
}
