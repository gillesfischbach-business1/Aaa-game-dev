"""Holt Straßen und Gebäude der Luxemburger Altstadt aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL 1.0)
und schreibt sie als src/osm_altstadt.js in Spielkoordinaten.

Abbildung: die echte Karte wird um 180° gedreht, damit die Corniche (Osten, über dem Grund) an das Tal des Spiels
im Westen grenzt. Spiel: x = Osten, z = Süden, Meter. Der Ausschnitt füllt die Zone ZONE (Innenseite der Ringstraßen).
Start:  py -3 tools\\osm_holen.py
"""
import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / 'assets' / 'local' / 'osm_altstadt_raw.json'   # Rohdaten-Cache (lokal)
OUT = ROOT / 'src' / 'osm_altstadt.js'
LAT0, LON0 = 49.6105, 6.1322          # echte Mitte des Ausschnitts
ZONE = (-162, -414, 246, -6)          # x0, z0, x1, z1 im Spiel
GX, GZ = (ZONE[0] + ZONE[2]) / 2, (ZONE[1] + ZONE[3]) / 2
MLAT = 111132.0
MLON = 111320.0 * math.cos(math.radians(LAT0))
HALF_X, HALF_Z = (ZONE[2] - ZONE[0]) / 2, (ZONE[3] - ZONE[1]) / 2
PAD = 40  # etwas mehr holen, Ränder werden abgeschnitten


def to_game(lat, lon):
    e = (lon - LON0) * MLON
    n = (lat - LAT0) * MLAT
    return (GX - e, GZ + n)  # 180° gedreht: Osten -> -x, Norden -> +z


def fetch():
    s = LAT0 - (HALF_Z + PAD) / MLAT
    n = LAT0 + (HALF_Z + PAD) / MLAT
    w = LON0 - (HALF_X + PAD) / MLON
    e = LON0 + (HALF_X + PAD) / MLON
    q = f"""[out:json][timeout:60];
(way["highway"]({s},{w},{n},{e});
 way["building"]({s},{w},{n},{e});
 way["leisure"~"park|garden"]({s},{w},{n},{e});
 way["place"="square"]({s},{w},{n},{e});
 way["highway"="pedestrian"]["area"="yes"]({s},{w},{n},{e});
 relation["building"]({s},{w},{n},{e}););
out body geom;"""
    data = urllib.parse.urlencode({'data': q}).encode()
    req = urllib.request.Request('https://overpass-api.de/api/interpreter', data=data, headers={'User-Agent': 'lichter-der-reise/1.0'})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.loads(r.read())


LU_RAW = ROOT / 'assets' / 'local' / 'lu_buildings_4326.json'


def fetch_lu():
    """Offizielle Gebäude (ACT, Luxemburg, offene Daten) aus dem INSPIRE-Dienst von geoportail.lu, als Ringe aus (lat, lon)."""
    if '--neu' in sys.argv or not LU_RAW.exists():
        s = LAT0 - (HALF_Z + PAD) / MLAT
        n = LAT0 + (HALF_Z + PAD) / MLAT
        w = LON0 - (HALF_X + PAD) / MLON
        e = LON0 + (HALF_X + PAD) / MLON
        q = urllib.parse.urlencode({'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': 'bu:BU.Building',
                                    'outputFormat': 'application/json', 'count': 5000, 'srsName': 'urn:ogc:def:crs:EPSG::4326',
                                    'bbox': f'{s},{w},{n},{e},urn:ogc:def:crs:EPSG::4326'})
        try:
            req = urllib.request.Request('https://wms.inspire.geoportail.lu/geoserver/bu/wfs?' + q, headers={'User-Agent': 'lichter-der-reise/1.0'})
            with urllib.request.urlopen(req, timeout=120) as r:
                LU_RAW.write_bytes(r.read())
        except Exception as ex:
            print('Geoportail nicht erreichbar, nehme OSM-Gebäude:', ex)
            return None
    data = json.loads(LU_RAW.read_text(encoding='utf-8'))
    rings = []
    for f in data.get('features', []):
        geo = f.get('geometry') or {}
        polys = geo.get('coordinates', []) if geo.get('type') == 'MultiPolygon' else [geo.get('coordinates', [])]
        for poly in polys:
            if poly:
                rings.append([(c[1], c[0]) for c in poly[0]])  # GeoJSON liefert lon, lat
    return rings


def inside(p, m=0):
    return ZONE[0] - m <= p[0] <= ZONE[2] + m and ZONE[1] - m <= p[1] <= ZONE[3] + m


def clip_line(pts):
    """Teilt eine Linie in Stücke innerhalb der Zone (Punkte am Rand werden auf den Rand gesetzt)."""
    out, cur = [], []
    for i, p in enumerate(pts):
        if inside(p):
            if not cur and i > 0:
                cur.append(edge_point(pts[i - 1], p))
            cur.append(p)
        else:
            if cur:
                cur.append(edge_point(p, cur[-1]))
                out.append(cur)
                cur = []
    if len(cur) > 1:
        out.append(cur)
    return [c for c in out if len(c) > 1]


def edge_point(outside, ins):
    """Schnittpunkt der Strecke outside->ins mit dem Zonenrand (Bisektion)."""
    a, b = outside, ins
    for _ in range(30):
        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if inside(m):
            b = m
        else:
            a = m
    return b


WIDTH = {'primary': 11, 'secondary': 10, 'tertiary': 9, 'residential': 8, 'unclassified': 8, 'living_street': 7,
         'pedestrian': 7, 'service': 5.5, 'footway': 3.5, 'steps': 3, 'path': 3, 'cycleway': 3}
DRIVE = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian', 'service'}


def main():
    if '--neu' in sys.argv or not RAW.exists():
        RAW.parent.mkdir(parents=True, exist_ok=True)
        RAW.write_text(json.dumps(fetch()), encoding='utf-8')
    raw = json.loads(RAW.read_text(encoding='utf-8'))
    roads, buildings, areas, names = [], [], [], {}
    els = []
    for el in raw.get('elements', []):  # Mehrteilige Gebäude (z. B. die Kathedrale): jede äußere Umrisslinie als eigenes Gebäude
        if el.get('type') == 'relation':
            for m in el.get('members', []):
                if m.get('role') == 'outer' and m.get('geometry'):
                    els.append({'tags': el.get('tags', {}), 'geometry': m['geometry']})
        else:
            els.append(el)
    for el in els:
        t = el.get('tags', {})
        g = [to_game(p['lat'], p['lon']) for p in el.get('geometry', [])]
        if len(g) < 2:
            continue
        r1 = lambda p: [round(p[0], 1), round(p[1], 1)]
        if 'building' in t:
            if not all(inside(p, 2) for p in g):
                continue
            lv = t.get('building:levels')
            h = t.get('height')
            try:
                hh = float(h) if h else (float(lv) * 3.3 + 1.5 if lv else 0)
            except ValueError:
                hh = 0
            kind = 'church' if t.get('building') in ('cathedral', 'church', 'chapel') or t.get('amenity') == 'place_of_worship' else ''
            b = {'p': [r1(p) for p in g[:-1] if True], 'h': round(hh, 1)}
            if kind:
                b['k'] = kind
            if t.get('name') and (kind or any(w in t['name'] for w in ('Palais', 'Hôtel de Ville', 'Chambre des', 'Musée', 'Museum', 'Notre-Dame', 'Trinité', 'Bibliothèque', 'Cercle'))):
                b['n'] = t['name']  # nur Wahrzeichen, keine Geschäftsnamen
            buildings.append(b)
        elif t.get('highway') in WIDTH and t.get('area') != 'yes' and t.get('tunnel') in (None, 'no') and not t.get('layer', '0').startswith('-'):
            for part in clip_line(g):
                roads.append({'p': [r1(p) for p in part], 'w': WIDTH[t['highway']], 'c': 1 if t['highway'] in DRIVE else 0,
                              **({'n': t['name']} if t.get('name') else {})})
        elif t.get('leisure') in ('park', 'garden') or t.get('place') == 'square' or (t.get('highway') == 'pedestrian' and t.get('area') == 'yes'):
            if all(inside(p, 30) for p in g):
                areas.append({'p': [r1(p) for p in g[:-1]], 'k': 'park' if t.get('leisure') else 'square', **({'n': t['name']} if t.get('name') else {})})
    # Offizielle Gebäudeumrisse des Katasteramts (ACT, geoportail.lu, INSPIRE BU.Building) ersetzen die OSM-Gebäude;
    # Höhe, Name und Kirchen-Kennzeichen werden vom OSM-Gebäude an derselben Stelle übernommen.
    lu = fetch_lu()
    if lu:
        def cen(P):
            return (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))
        def pip(x, z, P):
            c = False
            j = len(P) - 1
            for i in range(len(P)):
                a, b = P[i], P[j]
                if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]:
                    c = not c
                j = i
            return c
        osm_b = buildings
        buildings = []
        for ring in lu:
            g = [to_game(lat, lon) for lat, lon in ring]
            if len(g) < 4 or not all(inside(p, 2) for p in g):
                continue
            P = [r1(p) for p in g[:-1]]
            b = {'p': P, 'h': 0}
            cx, cz = cen(P)
            for o in osm_b:
                ox, oz = cen(o['p'])
                if pip(ox, oz, P) or pip(cx, cz, o['p']):
                    b['h'] = max(b['h'], o.get('h', 0))
                    for k in ('k', 'n'):
                        if o.get(k) and k not in b:
                            b[k] = o[k]
            buildings.append(b)
        print(f'Gebäude: {len(buildings)} offizielle Umrisse (statt {len(osm_b)} aus OSM)')
    # Die Kathedrale ist in OSM nur als Gebäudeteile erfasst: das größte Gebäude am Parvis de la Cathédrale ist sie
    parvis = None
    for el in els:
        if el.get('tags', {}).get('name', '').startswith('Parvis de la Cath') and el.get('geometry'):
            g = [to_game(p['lat'], p['lon']) for p in el['geometry']]
            parvis = (sum(p[0] for p in g) / len(g), sum(p[1] for p in g) / len(g))
    if parvis:
        def area(P):
            return abs(sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P)))) / 2
        near = [b for b in buildings if math.hypot(sum(p[0] for p in b['p']) / len(b['p']) - parvis[0], sum(p[1] for p in b['p']) / len(b['p']) - parvis[1]) < 70]
        if near:
            cat = max(near, key=lambda b: area(b['p']))
            cat['k'] = 'church'
            cat['n'] = 'Kathedrale Notre-Dame'
            cat['h'] = max(cat.get('h', 0), 22)
    for b in buildings:
        if b.get('n'):
            xs = [p[0] for p in b['p']]; zs = [p[1] for p in b['p']]
            names[b['n']] = [round(sum(xs) / len(xs), 1), round(sum(zs) / len(zs), 1)]
    data = {'zone': ZONE, 'roads': roads, 'buildings': buildings, 'areas': areas, 'names': names}
    OUT.write_text('/* Luxemburger Altstadt aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL 1.0), erzeugt von tools/osm_holen.py */\n'
                   'const OSM_ALTSTADT=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n', encoding='utf-8')
    print(f'{len(roads)} Straßenstücke, {len(buildings)} Gebäude, {len(areas)} Plätze/Parks, {OUT.stat().st_size // 1024} KB')
    for k in sorted(names):
        print('  ', k, names[k])
    return 0


if __name__ == '__main__':
    sys.exit(main())
