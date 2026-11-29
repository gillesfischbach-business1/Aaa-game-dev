"""Holt Mapillary-Fotos (CC BY-SA 4.0) der echten Orte, die in der Story vorkommen.

Braucht nur Python, keine Zusatzpakete. Der Zugangsschlüssel steht in assets/local/mapillary_token.txt
(in .gitignore, wird nie hochgeladen). Die Bilder landen in assets/local/sv/<ort>.jpg, die Fotografen-Nennung
in assets/local/sv/credits.js; das Spiel zeigt beides in den Story-Karten.
Start:  py -3 tools\\mapillary_holen.py   (oder "Mapillary-Fotos holen.bat")
"""
import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'local' / 'sv'
TOKEN_FILE = ROOT / 'assets' / 'local' / 'mapillary_token.txt'
API = 'https://graph.mapillary.com/images'
# key: (Suchmitte lat, lon), (Blickziel lat, lon)
PLACES = {
    'hochofen':   ((49.5012, 5.9452), (49.5016, 5.9452)),  # Hochöfen Belval
    'bruecke':    ((49.6074, 6.1275), (49.6077, 6.1275)),  # Pont Adolphe
    'grund':      ((49.6107, 6.1350), (49.6100, 6.1375)),  # Corniche, Blick in den Grund
    'kathedrale': ((49.6093, 6.1320), (49.6099, 6.1314)),  # Kathedrale Notre-Dame
    'bahnhof':    ((51.4428, 5.4790), (51.4434, 5.4797)),  # Bahnhof Eindhoven
    'kanal':      ((51.4447, 5.4990), (51.4452, 5.5000)),  # Eindhovens Kanaal
    'glow':       ((51.4390, 5.4768), (51.4386, 5.4775)),  # 18 Septemberplein
    'lichtturm':  ((51.4400, 5.4720), (51.4396, 5.4728)),  # Lichttoren
    'autobahn':   ((51.4185, 5.4250), (51.4200, 5.4270)),  # A2 bei Eindhoven
}


def bearing(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    y = math.sin(lo2 - lo1) * math.cos(la2)
    x = math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(lo2 - lo1)
    return math.degrees(math.atan2(y, x)) % 360


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'lichter-der-reise/1.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def candidates(token, centre, look, radius=0.0025, n=8):
    """Die n besten Kandidaten (für die Auswahl von Hand: --kandidaten)."""
    lat, lon = centre
    bbox = f'{lon - radius * 1.5},{lat - radius},{lon + radius * 1.5},{lat + radius}'
    q = urllib.parse.urlencode({'access_token': token, 'bbox': bbox, 'limit': 200,
                                'fields': 'id,thumb_256_url,captured_at,compass_angle,computed_compass_angle,geometry,computed_geometry,creator,is_pano,camera_type'})
    out = []
    for im in json.loads(get(f'{API}?{q}')).get('data', []):
        geo = (im.get('computed_geometry') or im.get('geometry') or {}).get('coordinates')
        ang = im.get('computed_compass_angle', im.get('compass_angle'))
        if im.get('is_pano') or not geo or ang is None or not im.get('thumb_256_url'):
            continue
        pos = (geo[1], geo[0])
        off = abs((bearing(pos, look) - ang + 540) % 360 - 180)
        dist = math.hypot((pos[0] - look[0]) * 111000, (pos[1] - look[1]) * 70000)
        if off < 45 and dist > 25:
            out.append((off + abs(dist - 120) * 0.1, im))
    out.sort(key=lambda t: t[0])
    seen, res = set(), []
    for _, im in out:  # one photo per photographer sequence position, for variety
        k = (im.get('creator') or {}).get('username', '?')
        if sum(1 for r in res if (r.get('creator') or {}).get('username') == k) >= 3:
            continue
        res.append(im)
        if len(res) >= n:
            break
    return res


def pick(token, key, image_id):
    q = urllib.parse.urlencode({'access_token': token, 'fields': 'id,thumb_1024_url,creator'})
    im = json.loads(get(f'https://graph.mapillary.com/{image_id}?{q}'))
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f'{key}.jpg').write_bytes(get(im['thumb_1024_url']))
    cf = OUT / 'credits.js'
    credits = {}
    if cf.exists():
        credits = json.loads(cf.read_text(encoding='utf-8').split('=', 1)[1].rstrip().rstrip(';'))
    credits[key] = {'by': (im.get('creator') or {}).get('username') or 'unbekannt', 'id': im['id']}
    cf.write_text('window.SV_CREDITS=' + json.dumps(credits, ensure_ascii=False) + ';\n', encoding='utf-8')
    print(f'{key}: Foto {image_id} von {credits[key]["by"]} gespeichert')


def best_image(token, centre, look, radius=0.0012):
    lat, lon = centre
    bbox = f'{lon - radius * 1.5},{lat - radius},{lon + radius * 1.5},{lat + radius}'
    q = urllib.parse.urlencode({'access_token': token, 'bbox': bbox, 'limit': 60,
                                'fields': 'id,thumb_1024_url,captured_at,compass_angle,computed_compass_angle,geometry,computed_geometry,creator,is_pano'})
    data = json.loads(get(f'{API}?{q}')).get('data', [])
    best, score = None, 1e9
    for im in data:
        if im.get('is_pano') or not im.get('thumb_1024_url'):
            continue
        geo = (im.get('computed_geometry') or im.get('geometry') or {}).get('coordinates')
        if not geo:
            continue
        pos = (geo[1], geo[0])
        ang = im.get('computed_compass_angle', im.get('compass_angle'))
        if ang is None:
            continue
        off = abs((bearing(pos, look) - ang + 540) % 360 - 180)  # how far the camera looks away from the target
        dist = math.hypot((pos[0] - look[0]) * 111000, (pos[1] - look[1]) * 70000)
        age = (2030 - (im.get('captured_at', 0) / 3.15576e10 + 1970)) * 2  # newer photos slightly preferred
        s = off * 2 + abs(dist - 60) * 0.3 + age
        if off < 60 and s < score:
            best, score = im, s
    return best


def main():
    if not TOKEN_FILE.exists():
        print('Zugangsschlüssel fehlt:', TOKEN_FILE)
        return 1
    token = TOKEN_FILE.read_text(encoding='utf-8').strip()
    if len(sys.argv) > 2 and sys.argv[1] == '--kandidaten':  # --kandidaten <ordner>: Vorschaubilder zum Aussuchen
        d = Path(sys.argv[2]); d.mkdir(parents=True, exist_ok=True)
        for key, (centre, look) in PLACES.items():
            for i, im in enumerate(candidates(token, centre, look)):
                (d / f'{key}_{i}_{im["id"]}.jpg').write_bytes(get(im['thumb_256_url']))
        return 0
    if len(sys.argv) > 1 and sys.argv[1] == '--waehlen':  # --waehlen ort=bild_id ...
        for a in sys.argv[2:]:
            k, v = a.split('=')
            pick(token, k, v)
        return 0
    OUT.mkdir(parents=True, exist_ok=True)
    credits, ok = {}, 0
    for key, (centre, look) in PLACES.items():
        try:
            im = best_image(token, centre, look) or best_image(token, centre, look, radius=0.003)
            if not im:
                print(f'{key}: kein passendes Foto gefunden')
                continue
            (OUT / f'{key}.jpg').write_bytes(get(im['thumb_1024_url']))
            who = (im.get('creator') or {}).get('username') or 'unbekannt'
            credits[key] = {'by': who, 'id': im['id']}
            print(f'{key}: gespeichert (Foto von {who})')
            ok += 1
        except Exception as e:  # ein Ort darf scheitern, die anderen laufen weiter
            print(f'{key}: Fehler: {e}')
    (OUT / 'credits.js').write_text('window.SV_CREDITS=' + json.dumps(credits, ensure_ascii=False) + ';\n', encoding='utf-8')
    print(f'{ok} von {len(PLACES)} Fotos in {OUT}')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
