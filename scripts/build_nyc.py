"""Builds public/nyc/* from Overture Maps (OpenStreetMap-derived, ODbL) extracts.

Inputs: Overture parquet extracts for the NYC bbox (see scripts/fetch_overture.py) in --src.
Outputs: public/nyc/city.bin (buildings + ground meshes, quantised) and public/nyc/meta.json
(route, tall-building anchors, car lanes, trees). Run: python3 scripts/build_nyc.py --src /tmp/nyc
"""
import argparse, json, math, struct, zlib
import numpy as np, pyarrow.parquet as pq, shapely
from shapely.ops import unary_union, linemerge, nearest_points
import mapbox_earcut as earcut

ap = argparse.ArgumentParser(); ap.add_argument('--src', default='/tmp/nyc'); ap.add_argument('--out', default='public/nyc')
A = ap.parse_args()
LON0, LAT0 = -73.985, 40.758
KX = 111412.84 * math.cos(math.radians(LAT0)) - 93.5 * math.cos(3 * math.radians(LAT0))
KY = 111132.92 - 559.82 * math.cos(2 * math.radians(LAT0))
def proj(lon, lat): return (np.asarray(lon) - LON0) * KX, -(np.asarray(lat) - LAT0) * KY  # x east, z south
def tr(g):
    return shapely.transform(g, lambda c: np.column_stack(proj(c[:, 0], c[:, 1])))
rng = np.random.default_rng(26)

# ---------------- route (real streets, snapped) ----------------
ST = {
  'broadway': [(40.7052,-74.0137),(40.7077,-74.0118),(40.7093,-74.0103),(40.7105,-74.0090),(40.7116,-74.0082),(40.7140,-74.0062),(40.7168,-74.0045),(40.7192,-74.0020),(40.7236,-73.9983),(40.7254,-73.9970),(40.7302,-73.9926),(40.7322,-73.9911),(40.7356,-73.9906),(40.7375,-73.9900),(40.7413,-73.9895),(40.7450,-73.9887),(40.7497,-73.9877),(40.7525,-73.9871),(40.7557,-73.9866)],
  '42nd': [(40.7557,-73.9866),(40.7547,-73.9843),(40.7533,-73.9810)],
  '5th': [(40.7533,-73.9810),(40.7563,-73.9789),(40.7587,-73.9772),(40.7611,-73.9755),(40.7634,-73.9738),(40.7644,-73.9730)],
}
NAMES = {'broadway': ['Broadway'], '42nd': ['West 42nd Street', 'East 42nd Street'], '5th': ['5th Avenue']}
seg = pq.read_table(f'{A.src}/segments.parquet').to_pandas()
seg = seg[seg.subtype == 'road'].copy()
seg['nm'] = seg.names.apply(lambda n: n['primary'] if n is not None else None)
seg['g'] = list(tr(shapely.from_wkb(seg.geometry.values)))

def densify(pts, step=12.0):
    out = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        d = math.dist(a, b); n = max(1, int(d / step))
        out += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(1, n + 1)]
    return out

route2d = []
for key in ['broadway', '42nd', '5th']:
    lines = unary_union(list(seg[seg.nm.isin(NAMES[key]) & seg['class'].isin(['primary', 'secondary', 'tertiary'])].g))
    pts = [tuple(np.array(proj(lo, la)).ravel()) for la, lo in ST[key]]
    for p in densify(pts):
        q = nearest_points(lines, shapely.Point(p))[0]
        snapped = (q.x, q.y) if math.dist((q.x, q.y), p) < 45 else p
        if not route2d or math.dist(route2d[-1], snapped) > 4: route2d.append(snapped)
r = np.array(route2d)
k = 9; ker = np.ones(k) / k
sm = np.column_stack([np.convolve(np.pad(r[:, i], k // 2, mode='edge'), ker, mode='valid') for i in range(2)])
route_line = shapely.LineString(sm)
print('street route', len(sm), 'pts', round(route_line.length), 'm')

# ---------------- buildings ----------------
bt = pq.read_table(f'{A.src}/buildings.parquet').to_pandas()
pt = pq.read_table(f'{A.src}/parts.parquet').to_pandas()
park_pt = proj(-73.9625, 40.7855)
focus = shapely.MultiPoint([*sm[::20], park_pt])
cover = route_line.buffer(1)  # for distance
g_b = tr(shapely.from_wkb(bt.geometry.values))
cent = shapely.centroid(g_b)
d_route = shapely.distance(cent, route_line)
d_park = shapely.distance(cent, shapely.Point(park_pt))
d = np.minimum(d_route, d_park)
h = bt.height.values.astype(float)
nf = bt.num_floors.values.astype(float)
h = np.where(np.isnan(h), np.where(np.isnan(nf), np.nan, nf * 3.6), h)
area = shapely.area(g_b)
h = np.minimum(np.where(np.isnan(h), np.clip(np.sqrt(area) * 0.7, 6, 18), h), 545)
mh = np.nan_to_num(bt.min_height.values.astype(float))
keep = ((d < 900) & (area > 30)) | ((d < 2600) & (h >= 14) & (area > 60)) | ((d < 6000) & (h >= 30)) | (h >= 70)
keep &= (h > 2.5)
has_parts = set(pt.building_id.dropna())
use_parts = np.array([i in has_parts for i in bt.id.values]) & keep
print('buildings kept', keep.sum(), 'of', len(bt), '; replaced by parts', use_parts.sum())

recs = []  # (geom, h, mh, style, tall-name)
def style_for(hh, seed):
    r = seed
    if hh >= 120: return 0 if r < .42 else 7 if r < .58 else 2 if r < .8 else 5
    if hh >= 45: return 2 if r < .32 else 0 if r < .52 else 5 if r < .68 else 3 if r < .84 else 6
    return 3 if r < .38 else 4 if r < .62 else 2 if r < .8 else 6 if r < .92 else 5
seeds = rng.random(len(bt))
nm = bt.names.apply(lambda n: n['primary'] if n is not None else None).values
tall = []
for i in np.nonzero(keep & ~use_parts)[0]:
    st = style_for(h[i], seeds[i]); recs.append((g_b[i], h[i], mh[i], st, seeds[i]))
    if h[i] >= 110: c = cent[i]; tall.append({'x': round(c.x, 1), 'z': round(c.y, 1), 'h': round(h[i], 1), 'r': round(math.sqrt(area[i] / math.pi), 1), 'name': nm[i]})
bid_h = dict(zip(bt.id.values[use_parts], h[use_parts])); bid_s = dict(zip(bt.id.values[use_parts], seeds[use_parts]))
pt = pt[pt.building_id.isin(bid_h.keys())]
g_p = tr(shapely.from_wkb(pt.geometry.values))
for gp, (_, row) in zip(g_p, pt.iterrows()):
    hb = bid_h[row.building_id]; hh = row.height if not math.isnan(row.height or float('nan')) else (row.num_floors * 3.6 if row.num_floors == row.num_floors and row.num_floors else hb)
    mm = row.min_height if row.min_height == row.min_height and row.min_height is not None else 0
    hh = min(float(hh), 545.0)
    if hh <= mm + 0.5: continue
    recs.append((gp, float(hh), float(mm), style_for(hb, bid_s[row.building_id]), bid_s[row.building_id]))
pmax = {}
for gp, (_, row) in zip(g_p, pt.iterrows()):
    hh = row.height if row.height == row.height and row.height is not None else 0
    pmax[row.building_id] = max(pmax.get(row.building_id, 0), min(float(hh), 545.0))
for bidx in np.nonzero(use_parts)[0]:
    h[bidx] = max(h[bidx], pmax.get(bt.id.values[bidx], 0))
    if h[bidx] >= 110: c = cent[bidx]; tall.append({'x': round(c.x, 1), 'z': round(c.y, 1), 'h': round(h[bidx], 1), 'r': round(math.sqrt(area[bidx] / math.pi), 1), 'name': nm[bidx]})
print('building records', len(recs), 'tall', len(tall))

# ---------------- mesh writer ----------------
CH = 1000.0  # chunk size m
class Chunk:
    def __init__(s): s.pos = []; s.attr = []; s.idx = []; s.n = 0
chunks = {}
def chunk_for(x, z, layer):
    key = (layer, int(math.floor(x / CH)), int(math.floor(z / CH)))
    lst = chunks.setdefault(key, [Chunk()])
    if lst[-1].n > 60000: lst.append(Chunk())
    return key, lst[-1]

def rings_of(poly, tol):
    poly = poly.simplify(tol, preserve_topology=True)
    if poly.is_empty: return []
    out = []
    for p in (poly.geoms if poly.geom_type == 'MultiPolygon' else [poly]):
        if p.geom_type != 'Polygon' or p.area < 4: continue
        ext = np.array(p.exterior.coords)[:-1]
        holes = [np.array(r.coords)[:-1] for r in p.interiors if shapely.Polygon(r).area > 20]
        out.append((ext, holes))
    return out
def sarea(r): x, z = r[:, 0], r[:, 1]; return 0.5 * np.sum(x * np.roll(z, -1) - np.roll(x, -1) * z)

def add_building(geom, hh, mm, st, seed):
    for ext, holes in rings_of(geom, 0.6):
        if len(ext) < 3: continue
        if sarea(ext) > 0: ext = ext[::-1]
        holes = [hl[::-1] if sarea(hl) < 0 else hl for hl in holes]
        allr = [ext] + holes
        nv = sum(len(r) for r in allr)
        cx, cz = ext[:, 0].mean(), ext[:, 1].mean()
        key, c = chunk_for(cx, cz, 0)
        if c.n + nv * 2 > 65000: chunks[key].append(Chunk()); c = chunks[key][-1]
        base = c.n
        a = (st & 7) | (int(seed * 31) << 3)
        tops = []
        for ring in allr:
            m = len(ring); b0 = c.n
            for (x, z) in ring: c.pos += [x, mm, z]; c.attr.append(a)
            for (x, z) in ring: c.pos += [x, hh, z]; c.attr.append(a)
            for i in range(m):
                j = (i + 1) % m
                c.idx += [b0 + i, b0 + j, b0 + m + j, b0 + i, b0 + m + j, b0 + m + i]
            tops.append((b0 + m, m)); c.n += 2 * m
        flat = np.concatenate(allr).astype(np.float64)
        ends = np.cumsum([len(r) for r in allr]).astype(np.uint32)
        tri = earcut.triangulate_float64(flat, ends)
        lookup = np.concatenate([np.arange(t0, t0 + m) for t0, m in tops])
        tri = lookup[tri].reshape(-1, 3)
        if len(tri):
            p = np.array(c.pos).reshape(-1, 3)
            a0, b1, c1 = p[tri[0, 0]], p[tri[0, 1]], p[tri[0, 2]]
            ny = (b1[2] - a0[2]) * (c1[0] - a0[0]) - (b1[0] - a0[0]) * (c1[2] - a0[2])
            if ny < 0: tri = tri[:, [0, 2, 1]]
            c.idx += tri.ravel().tolist()

for rec in recs: add_building(*rec)

# ---------------- ground layers ----------------
def add_flat(geom, layer, tol=0.8):
    for ext, holes in rings_of(geom, tol):
        allr = [ext] + holes; nv = sum(len(r) for r in allr)
        if nv > 60000: continue
        cx, cz = ext[:, 0].mean(), ext[:, 1].mean()
        key, c = chunk_for(cx, cz, layer)
        if c.n + nv > 65000: chunks[key].append(Chunk()); c = chunks[key][-1]
        b0 = c.n
        for r in allr:
            for (x, z) in r: c.pos += [x, 0, z]; c.attr.append(layer)
        c.n += nv
        tri = earcut.triangulate_float64(np.concatenate(allr).astype(np.float64), np.cumsum([len(r) for r in allr]).astype(np.uint32)).reshape(-1, 3)
        if len(tri):
            p = np.array(c.pos[b0 * 3:]).reshape(-1, 3)
            a0, b1, c1 = p[tri[0, 0]], p[tri[0, 1]], p[tri[0, 2]]
            ny = (b1[2] - a0[2]) * (c1[0] - a0[0]) - (b1[0] - a0[0]) * (c1[2] - a0[2])
            if ny < 0: tri = tri[:, [0, 2, 1]]
            c.idx += (tri + b0).ravel().tolist()

BOX = shapely.box(*proj(-74.075, 40.86), *proj(-73.885, 40.655)).envelope
near = shapely.MultiPoint(sm[::10]).buffer(3200).union(shapely.Point(park_pt).buffer(3200))
# water (layer 1)
wt = pq.read_table(f'{A.src}/water.parquet').to_pandas()
wg = tr(shapely.from_wkb(wt.geometry.values))
water = unary_union([g for g, s in zip(wg, wt.subtype) if g.geom_type in ('Polygon', 'MultiPolygon')]).intersection(BOX)
wtiles = [shapely.box(x, z, x + 2000, z + 2000) for x in range(-9000, 9000, 2000) for z in range(-13000, 13000, 2000)]
for t in wtiles:
    if not water.intersects(t): continue
    for piece in shapely.get_parts(water.intersection(t)): add_flat(piece, 1, 2.0)
# parks and green (layer 2)
lu = pq.read_table(f'{A.src}/landuse.parquet').to_pandas(); ln = pq.read_table(f'{A.src}/land.parquet').to_pandas()
green_lu = {'park', 'grass', 'garden', 'pitch', 'recreation_ground', 'playground', 'golf_course', 'cemetery', 'village_green', 'meadow', 'dog_park'}
gl = [g for g, c in zip(tr(shapely.from_wkb(lu.geometry.values)), lu['class']) if c in green_lu]
woods = [g for g, s in zip(tr(shapely.from_wkb(ln.geometry.values)), ln.subtype) if s in ('forest', 'grass', 'shrub', 'wetland')]
green = unary_union([g for g in gl + woods if g.geom_type in ('Polygon', 'MultiPolygon')]).intersection(near)
for t in tiles:
    if not green.intersects(t): continue
    for piece in shapely.get_parts(green.intersection(t)): add_flat(piece, 2, 1.0)
# roads (layer 3 asphalt) and walks (layer 4)
W = {'motorway': 9, 'trunk': 8, 'primary': 9.5, 'secondary': 7.5, 'tertiary': 6.5, 'residential': 5.5, 'unclassified': 5, 'service': 3}
WW = {'footway': 1.6, 'pedestrian': 3, 'path': 1.2, 'cycleway': 1.2, 'steps': 1.2, 'living_street': 3}
sg = seg[seg['class'].isin(list(W) + list(WW))]
sg = sg[shapely.intersects(np.array(list(sg.g)), near)]
road = unary_union([g.buffer(W[c], cap_style='flat', quad_segs=2) for g, c in zip(sg.g, sg['class']) if c in W])
walk = unary_union([g.buffer(WW[c], cap_style='flat', quad_segs=2) for g, c in zip(sg.g, sg['class']) if c in WW]).difference(road)
for layer, geom in ((3, road), (4, walk)):
    for t in tiles:
        if not geom.intersects(t): continue
        for piece in shapely.get_parts(geom.intersection(t)): add_flat(piece, layer, 0.5)

# ---------------- write city.bin ----------------
# header: JSON (chunk list) ; each chunk: origin (x,z), counts; data: Int16 pos (x*4, y*10, z*4 rel origin), Uint8 attr, Uint16 idx
parts_out = []; blobs = []; off = 0
for (layer, cx, cz), lst in sorted(chunks.items()):
    for c in lst:
        if not c.idx: continue
        p = np.array(c.pos, dtype=np.float64).reshape(-1, 3)
        ox, oz = (cx + 0.5) * CH, (cz + 0.5) * CH
        q = np.column_stack([np.round((p[:, 0] - ox) * 4), np.round(p[:, 1] * 10), np.round((p[:, 2] - oz) * 4)])
        if np.abs(q).max() >= 32767:
            print('overflow layer', layer, np.abs(q).max(axis=0)); q = np.clip(q, -32767, 32767)
        pb = q.astype('<i2').tobytes(); ab = np.array(c.attr, dtype=np.uint8).tobytes(); ib = np.array(c.idx, dtype='<u2').tobytes()
        pad = lambda b: b + b'\0' * ((-len(b)) % 4)
        pb, ab = pad(pb), pad(ab)
        parts_out.append({'layer': layer, 'ox': ox, 'oz': oz, 'nv': c.n, 'ni': len(c.idx), 'p': off, 'a': off + len(pb), 'i': off + len(pb) + len(ab)})
        blob = pb + ab + pad(ib); blobs.append(blob); off += len(blob)
import os; os.makedirs(A.out, exist_ok=True)
data = b''.join(blobs)
open(f'{A.out}/city.bin', 'wb').write(data)
print('city.bin', round(len(data) / 1e6, 1), 'MB; gzip', round(len(zlib.compress(data, 6)) / 1e6, 1), 'MB; chunks', len(parts_out))

# ---------------- trees ----------------
tr_pts = [(g.x, g.y) for g, s in zip(tr(shapely.from_wkb(ln.geometry.values)), ln.subtype) if s == 'tree' and g.geom_type == 'Point']
tr_pts = [p for p in tr_pts if near.contains(shapely.Point(p))]
for g in shapely.get_parts(green):
    if g.area < 400: continue
    n = int(g.area / 260); minx, minz, maxx, maxz = g.bounds
    cand = np.column_stack([rng.uniform(minx, maxx, n * 2), rng.uniform(minz, maxz, n * 2)])
    inside = shapely.contains_xy(g, cand[:, 0], cand[:, 1])
    tr_pts += [tuple(c) for c in cand[inside][:n]]
# keep trees off roads
tp = np.array(tr_pts); onroad = shapely.contains_xy(road, tp[:, 0], tp[:, 1]); tp = tp[~onroad]
print('trees', len(tp))

# ---------------- car lanes ----------------
lane_cls = {'primary': (9.5, 3), 'secondary': (7.5, 2), 'tertiary': (6.5, 1), 'residential': (5.5, 1)}
lanes = []
near2 = shapely.MultiPoint(sm[::10]).buffer(1800).union(shapely.Point(park_pt).buffer(1500))
for g, c in zip(seg.g, seg['class']):
    if c not in lane_cls or not g.intersects(near2) or g.length < 30: continue
    co = np.array(g.simplify(1.5).coords)
    lanes.append({'c': c, 'p': np.round(co, 1).ravel().tolist()})
print('lanes', len(lanes))

meta = {
  'route': np.round(sm, 1).ravel().tolist(), 'park': [round(park_pt[0], 1), round(park_pt[1], 1)],
  'stations': {k: [list(np.round(np.array(proj(lo, la)).ravel(), 1)) for la, lo in v] for k, v in ST.items()},
  'tall': sorted(tall, key=lambda t: -t['h'])[:400], 'chunks': parts_out,
  'trees': np.round(tp, 1).ravel().tolist(), 'lanes': lanes,
  'sun': {'az': 62, 'el': 7},
  'attribution': 'Map data: Overture Maps Foundation, OpenStreetMap contributors (ODbL)',
}
def _clean(o):
    if isinstance(o, float) and o != o: return None
    if isinstance(o, dict): return {k: _clean(v) for k, v in o.items()}
    if isinstance(o, list): return [_clean(v) for v in o]
    return o
json.dump(_clean(meta), open(f'{A.out}/meta.json', 'w'), separators=(',', ':'), allow_nan=False)
print('meta.json', round(os.path.getsize(f'{A.out}/meta.json') / 1e6, 2), 'MB')
