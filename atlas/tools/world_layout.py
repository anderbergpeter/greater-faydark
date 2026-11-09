"""Geographic world layout: stitch zones by their zone-line coordinates, then place the continents.

Output per zone: off = [ox, oy] in map coordinates (x east, y south) so that a map point (mx, my) sits at
world (ox + mx, oy + my); level = 0 surface, -1 underground (dungeons), 1 sky (planes).
"""
import math
from layout_solver import solve, bbox

SEA = 3500  # water gap between land masses, map units

def center(zone, off):
    b = zone['bounds']; return ((b[0] + b[3]) / 2 + off[0], (b[1] + b[4]) / 2 + off[1])

def layout(Z, edges_all):
    edges = [(e['a'], e['b'], e['ax'], e['ay'], e['bx'], e['by'], 1.0) for e in edges_all
             if e['kind'] in ('line', 'portal') and e['bx'] is not None and not e.get('approx')
             and Z[e['a']]['type'] != 'plane' and Z[e['b']]['type'] != 'plane']
    off, comp, res = solve(Z, edges)
    comps = {}
    for z, c in comp.items(): comps.setdefault(c, []).append(z)
    def comp_of(z): return comps[comp[z]]
    def shift(members, dx, dy):
        for z in members: off[z][0] += dx; off[z][1] += dy

    # --- Antonica is the origin. Centre it.
    ant = comp_of('qeynos'); ab = bbox(Z, off, ant)
    shift(ant, -(ab[0] + ab[2]) / 2, -(ab[1] + ab[3]) / 2); ab = bbox(Z, off, ant)

    # --- Odus: west of Antonica, Erudin level with Qeynos.
    od = comp_of('tox'); ob = bbox(Z, off, od)
    qy = center(Z['qeynos'], off['qeynos'])[1]; ey = center(Z['erudnext'], off['erudnext'])[1]
    shift(od, ab[0] - 2 * SEA - 0.9 * (ob[2] - ob[0]) - ob[0], qy - ey)
    if 'erudnint' in comps.get(comp.get('erudnint'), []) and len(comp_of('erudnint')) == 1:  # palace: next to Erudin
        ec = center(Z['erudnext'], off['erudnext']); pb = Z['erudnint']['bounds']
        off['erudnint'] = [ec[0] - (pb[0] + pb[3]) / 2, ec[1] - 2600 - (pb[1] + pb[4]) / 2]
    # Erud's Crossing midway between Erudin and Qeynos
    ex = center(Z['erudnext'], off['erudnext']); qx = center(Z['qeynos'], off['qeynos']); xb = Z['erudsxing']['bounds']
    off['erudsxing'] = [(ex[0] + qx[0]) / 2 - (xb[0] + xb[3]) / 2, (ex[1] + qx[1]) / 2 - (xb[1] + xb[4]) / 2]

    # --- Ocean of Tears east of Freeport, Faydwer east of that; Butcherblock level with Freeport.
    fp = center(Z['freporte'], off['freporte']); otb = Z['oot']['bounds']
    off['oot'] = [ab[2] + SEA - otb[0], fp[1] - (otb[1] + otb[4]) / 2]
    fay = comp_of('butcher'); fb = bbox(Z, off, fay)
    bby = center(Z['butcher'], off['butcher'])[1]
    shift(fay, ab[2] + SEA + (otb[3] - otb[0]) + SEA - fb[0], fp[1] - bby); fb = bbox(Z, off, fay)

    # --- Timorous Deep south-east of Faydwer, Kunark east of it; Firiona Vie level with Butcherblock.
    tb = Z['timorous']['bounds']
    off['timorous'] = [fb[2] + SEA - tb[0], fb[3] - 0.3 * (tb[4] - tb[1]) - tb[1]]
    kun = comp_of('firiona'); kb = bbox(Z, off, kun)
    fvy = center(Z['firiona'], off['firiona'])[1]
    shift(kun, fb[2] + SEA + (tb[3] - tb[0]) + SEA - kb[0], fp[1] + 2000 - fvy)

    # --- Velious far south, centred under Antonica/Faydwer.
    vel = comp_of('eastwastes'); vb = bbox(Z, off, vel)
    shift(vel, (ab[0] + fb[2]) / 2 - (vb[0] + vb[2]) / 2, ab[3] + 4 * SEA - vb[1])

    # --- Planes float above their portal zone.
    anchors = {'fearplane': 'feerrott', 'hateplane': 'lavastorm', 'airplane': 'freporte', 'growthplane': 'wakening', 'mischiefplane': 'templeveeshan'}
    for p, a in anchors.items():
        ac = center(Z[a], off[a]); pb = Z[p]['bounds']
        off[p] = [ac[0] - (pb[0] + pb[3]) / 2, ac[1] - (pb[1] + pb[4]) / 2]

    level = {}
    for z, d in Z.items():
        level[z] = 1 if d['type'] == 'plane' else (-1 if d['type'] == 'dungeon' else 0)
    worst = sorted(res, reverse=True)[:5]
    return off, level, worst
