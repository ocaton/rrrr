"""Builds src/map.json from OpenStreetMap streets and open elevation data.

    pip install numpy scipy pillow shapely
    python tools/build_map.py

Streets, buildings and places: (c) OpenStreetMap contributors, ODbL.
Elevation: Terrain Tiles on AWS (SRTM and others).
Distances are metres: x runs east, z runs south, y is up.
"""
import base64, io, json, math, random, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from shapely import affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

LAT, LON = 27.328451, 88.614286
SOUTH, WEST, NORTH, EAST = 27.3140, 88.6030, 27.3400, 88.6225
CELL = 5
ROOT = Path(__file__).resolve().parent
CACHE = ROOT / '.cache'
CACHE.mkdir(exist_ok=True)
random.seed(1975)
AGENT = {'User-Agent': 'street-game-map-builder/1.0'}

KX = 111320 * math.cos(math.radians(LAT))
KZ = 110800
to_xz = lambda lat, lon: ((lon - LON) * KX, (LAT - lat) * KZ)
X0, Z0 = to_xz(NORTH, WEST)
X1, Z1 = to_xz(SOUTH, EAST)

# ---------- Downloads ----------
def osm():
    f = CACHE / 'osm.json'
    if not f.exists():
        b = f'{SOUTH},{WEST},{NORTH},{EAST}'
        kinds = ''.join(f'way["{k}"]({b});' for k in
                        ('highway', 'building', 'natural', 'landuse', 'leisure', 'waterway', 'aerialway'))
        q = f'[out:json][timeout:60];({kinds}relation["building"]({b});node["name"]({b});node["aerialway"]({b}););out body geom;'
        for host in ('overpass.kumi.systems', 'overpass-api.de'):
            try:
                r = urllib.request.Request(f'https://{host}/api/interpreter', urllib.parse.urlencode({'data': q}).encode(), AGENT)
                f.write_bytes(urllib.request.urlopen(r, timeout=90).read())
                break
            except OSError as e:
                print(host, e, file=sys.stderr)
    return json.loads(f.read_text())['elements']

def tile(z, x, y):
    f = CACHE / f'{z}_{x}_{y}.png'
    if not f.exists():
        r = urllib.request.Request(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', headers=AGENT)
        f.write_bytes(urllib.request.urlopen(r, timeout=30).read())
    a = np.asarray(Image.open(f).convert('RGB')).astype(float)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

class Heights:
    """Elevation in metres for a lat/lon box at one tile zoom."""
    def __init__(self, z, s, w, n, e, blur=0):
        self.z = z
        px, py = self.pixel(np.array([n, s]), np.array([w, e]))
        self.tx, self.ty = int(px[0] // 256), int(py[0] // 256)
        xs, ys = range(self.tx, int(px[1] // 256) + 1), range(self.ty, int(py[1] // 256) + 1)
        with ThreadPoolExecutor(8) as ex:
            tiles = list(ex.map(lambda p: tile(z, *p), [(x, y) for y in ys for x in xs]))
        rows = [np.hstack(tiles[i * len(xs):(i + 1) * len(xs)]) for i in range(len(ys))]
        self.a = gaussian_filter(np.vstack(rows), blur) if blur else np.vstack(rows)
    def pixel(self, lat, lon):
        n = 256 * 2 ** self.z
        return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n
    def at(self, x, z):
        px, py = self.pixel(LAT - np.asarray(z) / KZ, LON + np.asarray(x) / KX)
        return map_coordinates(self.a, [py - self.ty * 256 - .5, px - self.tx * 256 - .5], order=1, mode='nearest')

elements = osm()
near = Heights(15, SOUTH - .004, WEST - .004, NORTH + .004, EAST + .004, blur=3.5)

# ---------- Streets ----------
WIDTH = {'trunk': 9.5, 'primary': 9.5, 'secondary': 9, 'tertiary': 8, 'unclassified': 7, 'residential': 6.5,
         'living_street': 6.5, 'service': 5.5, 'pedestrian': 10, 'footway': 3.4, 'path': 3.2, 'steps': 3.4, 'trail': 3}
FOOT = {'footway', 'path', 'steps', 'trail'}
MALL, MALL_WIDTH = 'Mahatma Gandhi Marg', 19  # mapped buildings on either side stand about 20 m apart
MALL_SOUTH = 1436359674  # its southern half has no name on the map
wide = lambda w: MALL_WIDTH if w['n'] == MALL else WIDTH[w['k']]
verts, ids, ways, plazas = [], {}, [], []
def vertex(x, z, key=None):
    if key is not None and key in ids: return ids[key]
    verts.append([x, z])
    if key is not None: ids[key] = len(verts) - 1
    return len(verts) - 1
inside = lambda x, z: X0 + 2 < x < X1 - 2 and Z0 + 2 < z < Z1 - 2

for e in elements:
    t = e.get('tags', {})
    kind = t.get('highway')
    if e['type'] != 'way' or kind not in WIDTH or kind == 'trail': continue
    pts = [to_xz(p['lat'], p['lon']) for p in e['geometry']]
    if t.get('area') == 'yes':
        plazas.append(pts)
        continue
    run = []
    runs = [run]
    for i, (x, z) in enumerate(pts):
        if i:
            px, pz = pts[i - 1]
            n = math.ceil(math.hypot(x - px, z - pz) / 5)
            for k in range(1, n):
                qx, qz = px + (x - px) * k / n, pz + (z - pz) * k / n
                if inside(qx, qz): run.append(vertex(qx, qz))
                elif run: run = []; runs.append(run)
        if inside(x, z): run.append(vertex(x, z, e['nodes'][i]))
        elif run: run = []; runs.append(run)
    for r in runs:
        if len(r) > 1: ways.append({'k': kind, 'n': MALL if e['id'] == MALL_SOUTH else t.get('name', ''), 'v': r, 'one': t.get('oneway') == 'yes', **({'south': True} if e['id'] == MALL_SOUTH else {})})

P = np.array(verts)
def neighbours(select):
    nb = [set() for _ in verts]
    for w in ways:
        if select(w):
            for a, b in zip(w['v'], w['v'][1:]): nb[a].add(b); nb[b].add(a)
    return nb
nb_all = neighbours(lambda w: True)
nb_drive = neighbours(lambda w: w['k'] not in FOOT)
ends = {w['v'][0] for w in ways} | {w['v'][-1] for w in ways}
for _ in range(3):  # ease the corners
    Q = P.copy()
    for i, nb in enumerate(nb_all):
        if len(nb) == 2 and i not in ends:
            a, b = nb
            Q[i] = P[i] * .5 + (P[a] + P[b]) * .25
    P = Q

# Even out the gradient along each street, streets first, then paths and steps that join them.
H0 = near.at(P[:, 0], P[:, 1])
H = H0.copy()
drive = {i for i, nb in enumerate(nb_drive) if nb}
def relax(indices, nbs, pull, rounds):
    global H
    idx = np.array(sorted(indices))
    lists = [np.fromiter(nbs[i], int) for i in idx]
    for _ in range(rounds):
        H[idx] = [H0[i] * pull + (1 - pull) * H[l].mean() for i, l in zip(idx, lists)]
relax(drive, nb_drive, .02, 250)
relax({i for i, nb in enumerate(nb_all) if nb} - drive, nb_all, .06, 120)

# ---------- Buildings ----------
def poly(geom):
    p = Polygon([to_xz(q['lat'], q['lon']) for q in geom])
    p = p if p.is_valid else p.buffer(0)
    return max(p.geoms, key=lambda g: g.area) if p.geom_type == 'MultiPolygon' else p
real = []
for e in elements:
    t = e.get('tags', {})
    if 'building' not in t: continue
    geoms = [e['geometry']] if e['type'] == 'way' else [m['geometry'] for m in e.get('members', []) if m.get('role') == 'outer' and len(m.get('geometry', [])) > 3]
    for g in geoms:
        p = poly(g)
        if p.area > 12 and inside(p.centroid.x, p.centroid.y): real.append((p, t))

# Settle MG Marg midway between the real buildings that face it.
real_all = STRtree([p for p, _ in real])
for w in ways:
    if w['n'] != MALL or w.get('south'): continue
    v, shift = w['v'], np.zeros((len(w['v']), 2))
    for i in range(1, len(v) - 1):
        d = P[v[i + 1]] - P[v[i - 1]]
        side = np.array([d[1], -d[0]]) / (np.hypot(*d) or 1)
        gap = []
        for s in (1, -1):
            ray = LineString([P[v[i]], P[v[i]] + side * s * 15])
            hits = [real[k][0].distance(Point(P[v[i]])) for k in real_all.query(ray, predicate='intersects')]
            gap.append(min(hits, default=11))
        shift[i] = side * np.clip((gap[0] - gap[1]) / 2, -4, 4)
    for _ in range(12): shift[1:-1] = (shift[:-2] + shift[1:-1] * 2 + shift[2:]) / 4
    P[v] += shift
# The southern half runs under a road's retaining wall. Keep the wall side fixed, nudge the road
# away a little, and open the walkway out towards the buildings on the other side.
slim = set()
for w in ways:
    if not w.pop('south', False): continue
    v, before = w['v'], P.copy()
    beside = {j for o in ways if o is not w and o['k'] not in FOOT and o['n'] != MALL for j in o['v'] if j not in v}
    beside = np.array(sorted(j for j in beside if np.hypot(*(before[v] - before[j]).T).min() < 14))
    shift = np.zeros((len(v), 2))
    for i in range(1, len(v) - 1):
        near_road = beside[np.hypot(*(before[beside] - before[v[i]]).T).argmin()]
        d = before[v[i + 1]] - before[v[i - 1]]
        out = np.array([d[1], -d[0]]) / (np.hypot(*d) or 1)
        if out @ (before[near_road] - before[v[i]]) > 0: out = -out
        ray = LineString([before[v[i]], before[v[i]] + out * 14])
        gap = min([real[k][0].distance(Point(before[v[i]])) for k in real_all.query(ray, predicate='intersects')], default=14)
        shift[i] = out * (min(gap, 14) - 4.5) / 2
    for _ in range(6): shift[1:-1] = (shift[:-2] + shift[1:-1] * 2 + shift[2:]) / 4
    P[v] += shift
    for j in beside:
        k = v[int(np.hypot(*(before[v] - before[j]).T).argmin())]
        d = before[j] - before[k]; l = np.hypot(*d)
        if l < 9.5: P[j] += d / l * 1.5 * min(1, (9.5 - l) / 2); slim.add(int(j))

# Dirt trails: made-up short cuts straight down the slope wherever streets loop the long way round.
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
edges = np.array([(a, b) for a, nb in enumerate(nb_all) for b in nb])
length = np.hypot(*(P[edges[:, 0]] - P[edges[:, 1]]).T) + .01
graph = coo_matrix((length, edges.T), shape=(len(P), len(P))).tocsr()
way_lines = [LineString(P[w['v']]) for w in ways]
way_tree, solid, fields = STRtree(way_lines), STRtree([p.buffer(2) for p, _ in real]), unary_union([poly(e['geometry']) for e in elements if e['type'] == 'way' and e.get('tags', {}).get('leisure') in ('stadium', 'pitch', 'playground') and len(e['geometry']) > 3] + [Point(-884, 1386).buffer(14)])
on_net = np.array([i for i, nb in enumerate(nb_all) if nb])
starts, net_kd, options = on_net[::3], cKDTree(P[on_net]), []
for part_ in np.array_split(starts, 12):
    far = dijkstra(graph, indices=part_, limit=700)
    for r, a in enumerate(part_):
        for b in on_net[net_kd.query_ball_point(P[a], 80)]:
            flat_d, drop = float(np.hypot(*(P[a] - P[b]))), H[a] - H[b]
            if flat_d < 18 or drop < 5 or not .16 < drop / flat_d < .6: continue
            saved = min(far[r, b], 700) - flat_d
            if saved > 90 and saved > flat_d * 1.8: options.append((saved - flat_d * .6, int(a), int(b), flat_d))
options.sort(reverse=True)
trails, mids, tips = 0, [], []
for score, a, b, flat_d in options:
    if trails >= 150: break
    mid = (P[a] + P[b]) / 2
    if any(np.hypot(*(mid - m)) < 32 for m in mids) or any(np.hypot(*(P[q] - t)) < 16 for q in (a, b) for t in tips): continue
    d = (P[b] - P[a]) / flat_d; side = np.array([d[1], -d[0]])
    n = max(4, round(flat_d / 5)); sway = random.choice((-1, 1)) * min(3.2, flat_d * .07)
    pts = [P[a] + (P[b] - P[a]) * k / n + side * math.sin(k / n * math.pi * 2) * sway for k in range(n + 1)]
    line = LineString(pts)
    if len(solid.query(line, predicate='intersects')) or line.intersects(fields): continue
    inner = LineString(pts[1:-1]) if n > 3 else line
    if len(way_tree.query(inner, predicate='dwithin', distance=2.2)): continue
    hs = np.linspace(H[a], H[b], n + 1); q = np.array(pts)
    if np.abs(near.at(q[:, 0], q[:, 1]) - hs).max() > 5: continue
    ids_ = [a] + list(range(len(P), len(P) + n - 1)) + [b]
    P = np.vstack([P, q[1:-1]]); H = np.append(H, hs[1:-1]); H0 = np.append(H0, hs[1:-1])
    ways.append({'k': 'trail', 'n': '', 'v': ids_, 'one': False})
    mids.append(mid); tips += [P[a], P[b]]; trails += 1
verts = P.tolist()
nb_all = neighbours(lambda w: True)
nb_drive = neighbours(lambda w: w['k'] not in FOOT)
print(trails, 'trails from', len(options), 'options')

drive_lines = [LineString(P[w['v']]) for w in ways if w['k'] not in FOOT]
line_tree = STRtree(drive_lines)
def road_gap(p): return p.distance(drive_lines[line_tree.nearest(p)])
# Cut buildings back wherever a street, path or stairway needs room to ride through.
corridors = [LineString(P[w['v']]).buffer(1.75 if w['k'] in FOOT else 6.5 if w['n'] == MALL else 2.8, cap_style='flat') for w in ways]
corridor_tree = STRtree(corridors)
kept, dropped = [], 0
for p, t in real:
    was = p.area
    for i in corridor_tree.query(p, predicate='intersects'):
        p = p.difference(corridors[i])
        if p.geom_type != 'Polygon': p = max(p.geoms, key=lambda g: g.area) if not p.is_empty else Polygon()
        if p.is_empty: break
    p = p.buffer(-.15).buffer(.15) if not p.is_empty else p
    if p.geom_type == 'MultiPolygon': p = max(p.geoms, key=lambda g: g.area)
    if p.area > 10 and p.area > was * .2: kept.append((Polygon(p.exterior), t, 0))
    else: dropped += 1

open_ground = {}
for e in elements:
    t = e.get('tags', {})
    k = t.get('leisure') or {'recreation_ground': 'park'}.get(t.get('landuse'))
    if e['type'] == 'way' and k in ('stadium', 'pitch', 'park', 'playground') and len(e['geometry']) > 3:
        open_ground.setdefault(k, []).append(poly(e['geometry']))
# Plots for the landmarks modelled by hand: x, z, clear radius. Keep in step with src/landmarks.js.
PLOTS = {'chorten': (-884, 1386, 14)}
clear = [Point(x, z).buffer(r) for x, z, r in PLOTS.values()] + [p for v in open_ground.values() for p in v] + [Polygon(p) for p in plazas if len(p) > 3]

# Where the map has streets but no outlines yet, add plausible neighbours.
tree_pts = [p for p, _, _ in kept]
blocked = unary_union([LineString(P[w['v']]).buffer(wide(w) / 2 + (.5 if w['k'] in FOOT else 1)) for w in ways] + clear).buffer(0)
from shapely.prepared import prep
blocked_p = prep(blocked)
real_tree = STRtree(tree_pts)
added = []
for w in sorted(ways, key=lambda w: w.get('n') != 'Mahatma Gandhi Marg'):  # the main shopping street gets first pick
    line, mall = LineString(P[w['v']]), w.get('n') == 'Mahatma Gandhi Marg'
    if (w['k'] == 'pedestrian' and not mall) or line.length < 20: continue
    for side in (-1, 1):
        s = random.uniform(4, 10)
        while s < line.length - 4:
            broad, deep = random.uniform(8, 13), random.uniform(8, 11)
            a, b = line.interpolate(s - 1), line.interpolate(s + 1)
            ang = math.atan2(b.y - a.y, b.x - a.x)
            off = wide(w) / 2 + (1.1 if mall else 1.6) + deep / 2
            cx, cz = (a.x + b.x) / 2 - math.sin(ang) * off * side, (a.y + b.y) / 2 + math.cos(ang) * off * side
            s += broad + (random.uniform(.2, 1.2) if mall else random.uniform(1, 9))
            if random.random() < (.04 if mall else .55 if w['k'] in ('trunk', 'primary') else .4) or not inside(cx, cz): continue
            e, w_, s_, n_ = near.at([cx + 8, cx - 8, cx, cx], [cz, cz, cz + 8, cz - 8])
            if not mall and abs(e - w_) + abs(s_ - n_) > 19: continue  # too steep to build on
            q = affinity.rotate(box(cx - broad / 2, cz - deep / 2, cx + broad / 2, cz + deep / 2), ang, use_radians=True)
            if blocked_p.intersects(q) or len(real_tree.query(q, predicate='dwithin', distance=.2 if mall else 1.2)): continue
            if any(abs(o.centroid.x - cx) < 24 and abs(o.centroid.y - cz) < 24 and q.distance(o) < (.15 if mall else 1.2) for o in added): continue
            added.append(q)
# Gangtok climbs its hillsides in layers, so put a looser second and third row behind the first.
fresh = len(added)
for w in ways:
    line = LineString(P[w['v']])
    if w['k'] in ('pedestrian', 'trunk') or line.length < 20: continue
    for side, row in ((-1, 14), (1, 14), (-1, 27), (1, 27)):
        s = random.uniform(4, 16)
        while s < line.length - 4:
            broad, deep = random.uniform(7, 12), random.uniform(7, 10)
            a, b = line.interpolate(s - 1), line.interpolate(s + 1)
            ang = math.atan2(b.y - a.y, b.x - a.x)
            off = WIDTH[w['k']] / 2 + row + random.uniform(-1, 2)
            cx, cz = (a.x + b.x) / 2 - math.sin(ang) * off * side, (a.y + b.y) / 2 + math.cos(ang) * off * side
            s += broad + random.uniform(3, 15)
            if random.random() < .35 or not inside(cx, cz): continue
            e, w_, s_, n_ = near.at([cx + 8, cx - 8, cx, cx], [cz, cz, cz + 8, cz - 8])
            if abs(e - w_) + abs(s_ - n_) > 17: continue
            q = affinity.rotate(box(cx - broad / 2, cz - deep / 2, cx + broad / 2, cz + deep / 2), ang + random.uniform(-.12, .12), use_radians=True)
            if blocked_p.intersects(q) or len(real_tree.query(q, predicate='dwithin', distance=1.8)): continue
            if any(abs(o.centroid.x - cx) < 22 and abs(o.centroid.y - cz) < 22 and q.distance(o) < 1.8 for o in added): continue
            added.append(q)
kept += [(p, {}, 1) for p in added]

# Pinch each street where a building stands close to it.
all_polys = [p for p, _, _ in kept]
btree = STRtree(all_polys)
W = np.zeros(len(P))
for w in ways:
    for i in w['v']:
        d = all_polys[btree.nearest(Point(P[i]))].distance(Point(P[i]))
        room = min(wide(w), 2 * d - .5)
        if w['n'] == MALL:  # don't hang over a street on another level
            for o in ways:
                if o is w or o['k'] in FOOT or o['n'] == MALL: continue
                q = P[o['v']]; e = np.hypot(*(q - P[i]).T); k = int(e.argmin())
                if e[k] < 16 and abs(H[o['v'][k]] - H[i]) > .6: room = min(room, 2 * (e[k] - (6 if int(o['v'][k]) in slim else WIDTH[o['k']]) / 2 - .4))
        W[i] = max(W[i], max(3 if w['k'] in FOOT else 4.8, room))
for j in slim: W[j] = min(W[j], 6)
for _ in range(4): W = np.array([min(W[i], .5 * W[i] + .5 * np.mean([W[j] for j in nb])) if (nb := nb_all[i]) else W[i] for i in range(len(P))])

# ---------- Ground ----------
nx, nz = int((X1 - X0) // CELL) + 1, int((Z1 - Z0) // CELL) + 1
gx, gz = np.meshgrid(X0 + np.arange(nx) * CELL, Z0 + np.arange(nz) * CELL)
G = near.at(gx, gz)
flats = []
for k in ('stadium', 'pitch'):
    for p in open_ground.get(k, []):
        if k == 'pitch' and any(s.contains(p.centroid) for s in open_ground.get('stadium', [])): continue
        level = float(np.median(near.at(*np.array(p.exterior.coords).T)))
        flats.append((p, level))
        for j, i in np.ndindex(G.shape):
            d = p.distance(Point(gx[j, i], gz[j, i])) if abs(gx[j, i] - p.centroid.x) < 160 and abs(gz[j, i] - p.centroid.y) < 160 else 99
            if d < 18: G[j, i] = level + (G[j, i] - level) * (d / 18) ** 2
grid = np.c_[gx.ravel(), gz.ravel()]
flat = G.ravel()
active = sorted({i for i, nb in enumerate(nb_all) if nb})
AP, AH, AW = P[active], H[active], W[active]
kd = cKDTree(AP)
for q, hits in enumerate(kd.query_ball_point(grid, 22)):
    if not hits: continue
    hits = np.array(hits)
    d = np.hypot(*(AP[hits] - grid[q]).T) - AW[hits] / 2
    under = d < 4.2
    if under.any():
        flat[q] = AH[hits][under].min() - .4
    else:
        wt = 1 / (d ** 2 + 1)
        t = min(1, max(0, (d.min() - 4.2) / 11)); t = t * t * (3 - 2 * t)
        flat[q] = (AH[hits] * wt).sum() / wt.sum() * (1 - t) + flat[q] * t
G = flat.reshape(G.shape)
ground = lambda x, z: map_coordinates(G, [(np.atleast_1d(z) - Z0) / CELL, (np.atleast_1d(x) - X0) / CELL], order=1, mode='nearest')
BASE = float(np.floor(G.min()))

# ---------- The hills around, out to Kangchenjunga ----------
SPOKES, RINGS, R0, R1 = 224, 104, 600, 72000
mid = Heights(13, LAT - .06, LON - .065, LAT + .06, LON + .065, blur=3)
far = Heights(10, LAT - .67, LON - .75, LAT + .67, LON + .75)
hills = []
for r in range(RINGS):
    rad = R0 * (R1 / R0) ** (r / (RINGS - 1))
    a = np.arange(SPOKES) / SPOKES * 2 * math.pi
    x, z = np.cos(a) * rad, np.sin(a) * rad
    if rad < 5800: h = mid.at(x, z)
    else:  # far ridges are sampled sparsely, so lean towards the peaks or they get missed
        da, dr = math.pi / SPOKES, (R1 / R0) ** (.5 / (RINGS - 1))
        s = np.array([far.at(np.cos(a + da * u) * rad * dr ** v, np.sin(a + da * u) * rad * dr ** v)
                      for u in np.linspace(-1, 1, 9) for v in np.linspace(-1, 1, 9)])
        h = s.mean(0) * .35 + s.max(0) * .65
    hills.append(h - rad * rad / (2 * 6371000) * .87)

# ---------- Places ----------
SIGNS = {'amenity': {'restaurant', 'cafe', 'fast_food', 'police', 'monastery', 'place_of_worship', 'school', 'bus_station', 'taxi', 'fuel', 'fire_station', 'library', 'bank'},
         'tourism': {'hotel', 'hostel', 'attraction', 'information'}, 'shop': {'books', 'bakery', 'supermarket', 'bicycle', 'outdoor', 'travel_agency'}}
places, seen = [], set()
for e in elements:
    t = e.get('tags', {})
    if e['type'] != 'node' or 'name' not in t: continue
    name = (t.get('name:en') or t['name']).split(' (')[0].strip()
    if len(name) > 30 or not name.isascii() or name.lower() in seen: continue
    kind = next((t[k] for k, v in SIGNS.items() if t.get(k) in v), None)
    x, z = to_xz(e['lat'], e['lon'])
    if kind and inside(x, z):
        seen.add(name.lower())
        places.append([name[0].upper() + name[1:], kind, round(x, 1), round(z, 1)])
r1 = lambda a: [round(float(v), 1) for v in a]
cable = [[r1(to_xz(p['lat'], p['lon'])) for p in e['geometry']] for e in elements if e['type'] == 'way' and e.get('tags', {}).get('aerialway') == 'cable_car']

out_b = []
street_kd = cKDTree(AP)
for p, t, made in kept:
    p = p.simplify(.35)
    ring = np.array(p.exterior.coords)[:-1]
    if Polygon(ring).exterior.is_ccw: ring = ring[::-1]
    g = ground(ring[:, 0], ring[:, 1])
    lo, hi = float(g.min()), float(g.max())
    # Ground floors open at street level, not at the highest corner of the plot.
    near_v = [i for i in street_kd.query_ball_point([p.centroid.x, p.centroid.y], 30) if p.distance(Point(AP[i])) < AW[i] / 2 + 4]
    if near_v:
        v = min(near_v, key=lambda i: p.distance(Point(AP[i])) - AW[i] / 2)
        hi = max(lo, float(AH[v]) + .1)
    out_b.append({'p': r1(ring.ravel()), 'lo': round(lo - BASE, 1), 'hi': round(hi - BASE, 1), 'm': made,
                  **({'n': t['name']} if t.get('name') else {}), **({'t': t['building']} if t.get('building', 'yes') != 'yes' else {})})

b64 = lambda a: base64.b64encode(np.round(a).astype('<i2').tobytes()).decode()
data = {
    'grid': {'x0': round(X0, 2), 'z0': round(Z0, 2), 'nx': nx, 'nz': nz, 'cell': CELL, 'base': BASE, 'h': b64((G - BASE) * 20)},
    'hills': {'spokes': SPOKES, 'rings': RINGS, 'r0': R0, 'r1': R1, 'h': b64(np.array(hills))},
    'v': [[round(float(P[i][0]), 1), round(float(P[i][1]), 1), round(float(H[i] - BASE), 2), round(float(W[i]), 1)] for i in range(len(P))],
    'ways': [{k: v for k, v in w.items() if v} for w in ways],
    'buildings': out_b, 'places': places, 'cable': cable,
    'flats': [{'p': r1(np.array(p.exterior.coords).ravel()), 'h': round(l - BASE, 2)} for p, l in flats],
    'parks': [r1(np.array(p.exterior.coords).ravel()) for k in ('park', 'playground') for p in open_ground.get(k, [])],
    'plazas': [r1([c for q in p for c in q]) for p in plazas],
}
f = ROOT.parent / 'src' / 'map.json'
f.write_text(json.dumps(data, separators=(',', ':')))
steep = [abs(H[a] - H[b]) / max(.5, np.hypot(*(P[a] - P[b]))) for a in drive for b in nb_drive[a]]
print(f'{f.stat().st_size // 1024} KB, grid {nx}x{nz}, base {BASE}, top {G.max():.0f}; {len(ways)} ways, {len(P)} vertices; '
      f'buildings {len(real)} mapped ({dropped} dropped) + {len(added)} added; {len(places)} places; '
      f'street gradient median {np.median(steep):.2f} p95 {np.percentile(steep, 95):.2f} max {max(steep):.2f}; hills max {max(h.max() for h in hills):.0f}')
