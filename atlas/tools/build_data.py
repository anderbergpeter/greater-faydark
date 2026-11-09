"""Builds atlas/data/zones.json from:
  - zones_master.py (hand-curated zone table + boat/portal links)
  - the converted map files in atlas/data/maps (bounds + "to X" zone-line labels)
  - zone_graph.json (PEQ zone_points, via the Everparser project) for zone-line coordinates
  - wiki_zones.json (scraped from wiki.project1999.com) for levels, ZEM, adjacency, descriptions
Usage: python -I build_data.py <zone_graph.json> [wiki_zones.json]
"""
import json, math, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from zones_master import Z, WIKI, BOATS, SPECIAL, ONEWAY

HERE = os.path.dirname(os.path.abspath(__file__))
MAPS = os.path.join(HERE, '..', 'data', 'maps')
OUT = os.path.join(HERE, '..', 'data', 'zones.json')

graph = json.load(open(sys.argv[1], encoding='utf-8'))
wiki = json.load(open(sys.argv[2], encoding='utf-8')) if len(sys.argv) > 2 and os.path.exists(sys.argv[2]) else {}
extra = os.path.join(HERE, '..', 'data', 'wiki_extra.json')
if os.path.exists(extra): wiki.update(json.load(open(extra, encoding='utf-8')))

# ---------- map metadata ----------
meta = {}
for z in Z:
    p = os.path.join(MAPS, z + '.json')
    if os.path.exists(p):
        meta[z] = json.load(open(p, encoding='utf-8'))
    else:
        print('no map for', z)

def norm(s):
    s = s.lower().replace('`', "'")
    s = re.sub(r'\(.*?\)', '', s)
    s = re.sub(r"[^a-z' ]", ' ', s)
    words = [w for w in s.split() if w not in ('to', 'the', 'of', 'zone', 'line', 'clan', 'plains', 'desert', 'city', 'plane')]
    return set(words)

ALIASES = {'north': 'northern', 'south': 'southern', 'east': 'eastern', 'west': 'western'}
def similarity(label, zone):
    a = norm(label); b = norm(Z[zone]['long']) | norm(WIKI.get(zone, ''))
    a = {ALIASES.get(w, w) for w in a}; b = {ALIASES.get(w, w) for w in b}
    if not a or not b: return 0
    return len(a & b) / len(a | b)

def map_label_coord(a, b):
    """Position (map coords) of the zone line in a leading to b, from the map's 'to X' labels."""
    best = None
    for lab in meta.get(a, {}).get('labels', []):
        name = lab[7]
        if not name.lower().startswith('to '): continue
        if 'plane of knowledge' in name.lower(): continue
        s = similarity(name, b)
        if s > 0.34 and (best is None or s > best[0]):
            best = (s, lab[0], lab[1], lab[2])
    return best[1:] if best else None

# ---------- edges ----------
P99 = set(Z)
DROP = {('hole', 'erudnint'), ('hole', 'neriakc'), ('mischiefplane', 'cobaltscar'), ('templeveeshan', 'mischiefplane'),
        ('erudnext', 'erudnext')}
pairs = {}
for e in graph['edges']:
    a, b = e['from_zone'], e['to_zone']
    if a not in P99 or b not in P99 or (a, b) in DROP: continue
    if 'timorous' in (a, b) or 'veeshan' == a or (a == 'airplane'): continue
    if e.get('from_xy_valid', True) and (e['from_x'] or e['from_y']):
        pairs.setdefault((a, b), []).append((e['from_x'], -e['from_y'], e['from_z'], e['to_x'], -e['to_y'], e['to_z']))
    else:
        pairs.setdefault((a, b), [])

def center(z):
    b = meta[z]['bounds']; return ((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2)

edges = []
def add_edge(a, b, kind, label, coords=None):
    for e in edges:  # a boat/portal link that the zone_points table also lists as a plain zone line: keep one, typed
        if e['a'] == a and e['b'] == b:
            e['kind'] = kind; e['label'] = label; return
    ca = map_label_coord(a, b)
    if coords:
        ax, ay, az, bx, by, bz = coords
        if ca:  # prefer the hand-placed map label position for the marker
            ax, ay, az = ca
    else:
        if ca: ax, ay, az = ca
        else: ax, ay, az = None, None, None
        bx = by = bz = None
    edges.append(dict(a=a, b=b, kind=kind, label=label, ax=ax, ay=ay, az=az, bx=bx, by=by, bz=bz))

seen = set()
for (a, b), lst in sorted(pairs.items()):
    if (a, b) in seen: continue
    seen.add((a, b)); seen.add((b, a))
    fwd = lst[0] if lst else None
    rev = (pairs.get((b, a)) or [None])[0]
    add_edge(a, b, 'line', 'Zone line', fwd)
    add_edge(b, a, 'line', 'Zone line', rev)
for a, b, label in BOATS:
    add_edge(a, b, 'boat', label); add_edge(b, a, 'boat', label)
for a, b, label in SPECIAL:
    add_edge(a, b, 'portal', label); add_edge(b, a, 'portal', label)
for a, b, label in ONEWAY:
    add_edge(a, b, 'portal', label)

# fill arrival coords from the reverse edge's departure point when unknown
by_pair = {(e['a'], e['b']): e for e in edges}
for e in edges:
    r = by_pair.get((e['b'], e['a']))
    if e['bx'] is None and r and r['ax'] is not None:
        e['bx'], e['by'], e['bz'] = r['ax'], r['ay'], r['az']
    if e['ax'] is None:
        # no coordinates at all: put the marker at the zone edge facing the neighbour (set later from layout)
        pass

# ---------- world layout ----------
from world_layout import layout, center as wl_center
off, level, worst = layout(Z | {}, edges) if False else layout({z: dict(d, bounds=meta[z]['bounds']) for z, d in Z.items()}, edges)
print('stitch residuals (map units):', [(round(r), a, b) for r, a, b in worst])
pos = {}
for z in Z:
    cx, cy = wl_center({'bounds': meta[z]['bounds']}, off[z])
    pos[z] = [cx / 1000.0, -cy / 1000.0]  # x east, y north, ~1000 EQ units per unit

def radius(z):
    b = meta[z]['bounds']; w = b[3] - b[0]; h = b[4] - b[1]
    return max(0.6, math.sqrt(max(w * h, 1)) / 2000.0)

# markers for edges with no coordinates: zone edge toward the neighbour
for e in edges:
    if e['ax'] is None and e['a'] in meta:
        b = meta[e['a']]['bounds']; cx, cy, cz = center(e['a'])
        dx, dy = pos[e['b']][0] - pos[e['a']][0], -(pos[e['b']][1] - pos[e['a']][1])
        d = math.hypot(dx, dy) or 1
        e['ax'] = round(cx + dx / d * (b[3] - b[0]) * 0.42, 1)
        e['ay'] = round(cy + dy / d * (b[4] - b[1]) * 0.42, 1)
        e['az'] = round(cz, 1)
        e['approx'] = True

# ---------- wiki merge ----------
def wiki_for(z):
    title = WIKI.get(z, Z[z]['long'])
    w = wiki.get(title)
    if not w:
        for k, v in wiki.items():
            if v.get('redirect') == title or k.lower() == title.lower(): w = v; break
    return w or {}

def parse_zem(s):
    m = re.findall(r'(\d+(?:\.\d+)?)\s*\((\d+)%\)', s or '')
    if m: return float(m[-1][0]), int(m[-1][1])
    return None, None

zones = {}
for z, d in Z.items():
    w = wiki_for(z)
    b = meta[z]['bounds']
    zem, zempct = parse_zem(w.get('zem'))
    desc = (w.get('desc') or '').replace('300px|right', '').strip()
    if desc.startswith(':Having trouble'): desc = ''
    zones[z] = dict(d, pos=[round(pos[z][0], 2), round(pos[z][1], 2)], r=round(radius(z), 2), off=[round(off[z][0], 1), round(off[z][1], 1)], level=level[z],
                    bounds=b, lines=meta[z]['n'], wiki=WIKI.get(z, d['long']),
                    levels=w.get('lvl', ''), zem=zem, zemPct=zempct, succor=w.get('suc', ''),
                    desc=desc, pois=w.get('pois', []), who=w.get('who', ''), floatsOver={'fearplane': 'feerrott', 'hateplane': 'lavastorm', 'airplane': 'freporte', 'growthplane': 'wakening', 'mischiefplane': 'templeveeshan'}.get(z))

json.dump(dict(zones=zones, edges=edges), open(OUT, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
print('zones', len(zones), 'edges', len(edges), 'approx markers', sum(1 for e in edges if e.get('approx')),
      'with wiki', sum(1 for z in zones.values() if z['levels'] or z['desc']))
print('bytes', os.path.getsize(OUT))
