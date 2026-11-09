"""Stitch zones together geographically.

Every zone line gives a constraint: the point (ax, ay) in zone A is the same place in the world as
(bx, by) in zone B.  With one translation (offset) per zone this is a least-squares problem, solved
here by simple relaxation (no numpy needed).  Coordinates are map coordinates: x east, y south.

Continents are separate connected components (joined only by boats), so each component is solved on
its own and then placed on the world by hand (COMPONENT_OFFSETS, in map units).
"""
import json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))

def solve(zones, edges, iterations=4000):
    """zones: {short: meta}, edges: list of (a, b, ax, ay, bx, by, weight). Returns {short: (ox, oy)}."""
    adj = {z: [] for z in zones}
    for a, b, ax, ay, bx, by, w in edges:
        if a in adj and b in adj:
            adj[a].append((b, ax, ay, bx, by, w))
            adj[b].append((a, bx, by, ax, ay, w))
    off = {z: [0.0, 0.0] for z in zones}
    # connected components
    comp = {}
    for z in zones:
        if z in comp: continue
        stack = [z]; comp[z] = z
        while stack:
            c = stack.pop()
            for n, *_ in adj[c]:
                if n not in comp: comp[n] = z; stack.append(n)
    for it in range(iterations):
        maxd = 0
        for z, lst in adj.items():
            if not lst: continue
            sx = sy = sw = 0
            for n, ax, ay, bx, by, w in lst:
                # want off[z] + (ax, ay) == off[n] + (bx, by)
                sx += (off[n][0] + bx - ax) * w; sy += (off[n][1] + by - ay) * w; sw += w
            nx, ny = sx / sw, sy / sw
            maxd = max(maxd, abs(nx - off[z][0]) + abs(ny - off[z][1]))
            off[z][0] += (nx - off[z][0]) * 0.7; off[z][1] += (ny - off[z][1]) * 0.7
        if maxd < 0.01: break
    # residuals
    res = []
    for a, b, ax, ay, bx, by, w in edges:
        if a in off and b in off:
            dx = off[a][0] + ax - off[b][0] - bx; dy = off[a][1] + ay - off[b][1] - by
            res.append((math.hypot(dx, dy), a, b))
    return off, comp, res

def bbox(zones, off, members):
    minx = miny = math.inf; maxx = maxy = -math.inf
    for z in members:
        b = zones[z]['bounds']; o = off[z]
        minx = min(minx, b[0] + o[0]); maxx = max(maxx, b[3] + o[0])
        miny = min(miny, b[1] + o[1]); maxy = max(maxy, b[4] + o[1])
    return minx, miny, maxx, maxy

def draw_svg(zones, off, path, scale=0.004, title=''):
    """SVG overview of the stitched layout (rectangles = zone bounds)."""
    allz = list(zones)
    minx, miny, maxx, maxy = bbox(zones, off, allz)
    W = int((maxx - minx) * scale) + 40; H = int((maxy - miny) * scale) + 40
    col = {'outdoor': '#5a8c46', 'city': '#78a0dc', 'dungeon': '#c87846', 'ocean': '#3c6ea0', 'plane': '#aa78dc'}
    order = sorted(allz, key=lambda z: {'ocean': 0, 'outdoor': 1, 'city': 2, 'dungeon': 3, 'plane': 4}[zones[z]['type']])
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" style="background:#0c1828;font:11px sans-serif">']
    out.append(f'<text x="10" y="14" fill="#fff">{title}</text>')
    for z in order:
        b = zones[z]['bounds']; o = off[z]
        x0 = (b[0] + o[0] - minx) * scale + 20; y0 = (b[1] + o[1] - miny) * scale + 20
        w = (b[3] - b[0]) * scale; h = (b[4] - b[1]) * scale
        c = col[zones[z]['type']]
        out.append(f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{c}" fill-opacity="0.18" stroke="{c}" stroke-width="{1 if zones[z]["type"]=="dungeon" else 2}"/>')
        out.append(f'<text x="{x0+3:.1f}" y="{y0+12:.1f}" fill="#f0e6c8">{z}</text>')
    out.append('</svg>')
    open(path, 'w', encoding='utf-8').write('\n'.join(out))
    return path
