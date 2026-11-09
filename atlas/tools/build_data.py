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
# Hand placed anchors (x east, y north) in world units (~1000 EverQuest feet). Everything else is placed
# next to its neighbour on the side where the zone line is.
ANCHORS = {
 # Antonica
 'halas': (0, 31), 'everfrost': (0, 24), 'blackburrow': (1.5, 18.5), 'qeytoqrg': (1, 13), 'qrg': (-4.5, 16.5),
 'qeynos2': (-5.5, 11), 'qeynos': (-5.5, 6.5), 'qey2hh1': (8.5, 13), 'northkarana': (16.5, 13), 'eastkarana': (24.5, 14),
 'highpass': (31.5, 14.5), 'beholder': (28.5, 20.5), 'runnyeye': (34, 22.5), 'misty': (40, 20.5), 'rivervale': (40.5, 14.5),
 'kithicor': (34.5, 8.5), 'commons': (30, 2), 'ecommons': (38.5, 2), 'freportw': (45.5, 2), 'freportn': (46.5, 6),
 'freporte': (50, 2), 'nektulos': (44.5, 10.5), 'neriaka': (48.5, 15.5), 'lavastorm': (53, 13.5),
 'nro': (46.5, -6.5), 'oasis': (44.5, -13.5), 'sro': (40, -20.5), 'innothule': (32, -22.5), 'feerrott': (24, -18.5),
 'rathemtn': (22, -10), 'lakerathe': (18, -3), 'southkarana': (16.5, 5), 'oot': (62, 2), 'erudsxing': (-15, 7),
 # Odus
 'erudnext': (-26, 9), 'tox': (-26, 2.5), 'kerraridge': (-33, 1.5), 'paineel': (-23.5, -4.5), 'warrens': (-30, -6),
 'stonebrunt': (-30, -12.5),
 # Faydwer
 'butcher': (74, 2), 'kaladima': (67.5, -2.5), 'cauldron': (78, -5), 'gfaydark': (82, 4.5), 'crushbone': (83, 11.5),
 'felwithea': (90, 4.5), 'lfaydark': (86, -3.5), 'mistmoore': (86.5, -10.5), 'steamfont': (93.5, -5),
 # Kunark
 'timorous': (96, -20), 'firiona': (106, 0), 'lakeofillomen': (108, 9), 'warslikswood': (112, 18), 'cabwest': (118.5, 17),
 'cabeast': (121.5, 17), 'fieldofbone': (127.5, 20), 'swampofnohope': (117, 4), 'frontiermtns': (124.5, 8),
 'overthere': (132, 13), 'skyfire': (134, 3), 'dreadlands': (111, -10), 'burningwood': (128, -4.5), 'trakanon': (115, -3)
 , 'emeraldjungle': (122, -12),
 # Velious
 'iceclad': (38, -42), 'eastwastes': (50, -44), 'greatdivide': (50, -55), 'wakening': (63, -48), 'skyshrine': (72, -45),
 'cobaltscar': (78, -52), 'sirens': (76, -60), 'westwastes': (64, -65),
}
PLANE_OVER = {'fearplane': 'feerrott', 'hateplane': 'lavastorm', 'airplane': 'freporte', 'growthplane': 'wakening', 'mischiefplane': 'templeveeshan'}

def radius(z):
    b = meta[z]['bounds']; w = b[3] - b[0]; h = b[4] - b[1]
    r = math.sqrt(max(w * h, 1)) / 2000.0
    if Z[z]['type'] in ('city', 'dungeon'): r = min(r, 2.2)
    return max(1.3, min(r, 5.0))

pos = {z: list(v) for z, v in ANCHORS.items()}
neighbours = {}
for e in edges:
    neighbours.setdefault(e['a'], []).append(e)

def place_round(z):
    """place z next to an already placed neighbour, on the side of z's zone line inside that neighbour"""
    for e in neighbours.get(z, []):
        n = e['b']
        if n not in pos or n in PLANE_OVER: continue
        r = by_pair.get((n, z))
        if r and r['ax'] is not None:
            cx, cy, _ = center(n)
            dx, dy = r['ax'] - cx, -(r['ay'] - cy)  # map y is south-positive; world y is north-positive
        else:
            dx, dy = 1, 0
        d = math.hypot(dx, dy) or 1
        dist = radius(n) + radius(z) + 0.6
        pos[z] = [pos[n][0] + dx / d * dist, pos[n][1] + dy / d * dist]
        return True
    return False

pending = [z for z in Z if z not in pos and z not in PLANE_OVER]
for _ in range(6):
    pending = [z for z in pending if not place_round(z)]
for z in pending:
    print('could not place', z); pos[z] = [0, 0]
for p, over in PLANE_OVER.items():
    pos[p] = [pos[over][0] + 1.0, pos[over][1] + 1.0]

# relax overlaps for non-anchored zones
movable = [z for z in Z if z not in ANCHORS and z not in PLANE_OVER]
for it in range(400):
    for z in movable:
        fx = fy = 0
        for o in Z:
            if o == z or o in PLANE_OVER: continue
            dx, dy = pos[z][0] - pos[o][0], pos[z][1] - pos[o][1]
            d = math.hypot(dx, dy) or 0.01
            minD = radius(z) + radius(o) + 0.4
            if d < minD:
                k = (minD - d) * 0.5
                fx += dx / d * k; fy += dy / d * k
        # pull toward connected neighbours
        for e in neighbours.get(z, []):
            n = e['b']
            if n in PLANE_OVER: continue
            dx, dy = pos[n][0] - pos[z][0], pos[n][1] - pos[z][1]
            d = math.hypot(dx, dy) or 0.01
            want = radius(z) + radius(n) + 0.6
            if d > want:
                fx += dx / d * (d - want) * 0.05; fy += dy / d * (d - want) * 0.05
        pos[z][0] += fx; pos[z][1] += fy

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
    zones[z] = dict(d, pos=[round(pos[z][0], 2), round(pos[z][1], 2)], r=round(radius(z), 2),
                    bounds=b, lines=meta[z]['n'], wiki=WIKI.get(z, d['long']),
                    levels=w.get('lvl', ''), zem=zem, zemPct=zempct, succor=w.get('suc', ''),
                    desc=desc, pois=w.get('pois', []), who=w.get('who', ''), floatsOver=PLANE_OVER.get(z))

json.dump(dict(zones=zones, edges=edges), open(OUT, 'w', encoding='utf-8'), separators=(',', ':'), ensure_ascii=False)
print('zones', len(zones), 'edges', len(edges), 'approx markers', sum(1 for e in edges if e.get('approx')),
      'with wiki', sum(1 for z in zones.values() if z['levels'] or z['desc']))
print('bytes', os.path.getsize(OUT))
