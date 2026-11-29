"""Holt Google-Street-View-Fotos der echten Orte, die im Spiel vorkommen, nur für die private Nutzung auf diesem PC.

Die Bilder landen in assets/local/sv/ (in .gitignore, werden nie hochgeladen). Das Spiel zeigt sie in den
Story-Karten, wenn sie vorhanden sind; fehlen sie, läuft alles wie vorher.
Benutzt das Paket "streetview" (github.com/robolyst/streetview). Start: "Streetview-Bilder holen.bat".
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from streetview import get_panorama, search_panoramas

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'local' / 'sv'
# key: (Kamera lat, lon), (Blickziel lat, lon), Neigung nach oben in Grad
PLACES = {
    'hochofen':   ((49.5005, 5.9480), (49.5016, 5.9462), 12),  # Hochöfen Belval
    'bruecke':    ((49.6070, 6.1255), (49.6083, 6.1272), 4),   # Pont Adolphe
    'grund':      ((49.6107, 6.1350), (49.6100, 6.1375), -4),  # Corniche, Blick in den Grund
    'kathedrale': ((49.6093, 6.1320), (49.6099, 6.1314), 14),  # Kathedrale Notre-Dame
    'bahnhof':    ((51.4428, 5.4790), (51.4434, 5.4797), 6),   # Bahnhof Eindhoven
    'kanal':      ((51.4447, 5.4990), (51.4452, 5.5000), 0),   # Eindhovens Kanaal
    'glow':       ((51.4390, 5.4768), (51.4386, 5.4775), 4),   # 18 Septemberplein
    'lichtturm':  ((51.4400, 5.4720), (51.4396, 5.4728), 16),  # Lichttoren
    'autobahn':   ((51.4185, 5.4250), (51.4200, 5.4270), 0),   # A2 bei Eindhoven
}


def bearing(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    y = math.sin(lo2 - lo1) * math.cos(la2)
    x = math.cos(la1) * math.sin(la2) - math.sin(la1) * math.cos(la2) * math.cos(lo2 - lo1)
    return math.degrees(math.atan2(y, x)) % 360


def view(pano, yaw_deg, pitch_deg, w=1280, h=720, fov=78):
    """Perspektivischer Ausschnitt aus dem Rundum-Panorama (Bildmitte des Panoramas = Fahrtrichtung)."""
    src = np.asarray(pano.convert('RGB'))
    H, W = src.shape[:2]
    t = math.tan(math.radians(fov) / 2)
    xs = np.linspace(-t, t, w)
    ys = np.linspace(t * h / w, -t * h / w, h)
    x, y = np.meshgrid(xs, ys)
    z = np.ones_like(x)
    p = math.radians(pitch_deg)
    y2 = y * math.cos(p) + z * math.sin(p)
    z2 = -y * math.sin(p) + z * math.cos(p)
    lon = math.radians(yaw_deg) + np.arctan2(x, z2)
    lat = np.arctan2(y2, np.hypot(x, z2))
    u = ((lon / (2 * math.pi) + 0.5) % 1.0) * (W - 1)
    v = np.clip((0.5 - lat / math.pi) * (H - 1), 0, H - 1)
    return Image.fromarray(src[v.astype(int), u.astype(int)])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ok = 0
    for key, (cam, look, pitch) in PLACES.items():
        try:
            panos = search_panoramas(lat=cam[0], lon=cam[1])
            if not panos:
                print(f'{key}: kein Panorama gefunden')
                continue
            p = panos[0]
            img = get_panorama(pano_id=p.pano_id)
            yaw = (bearing((p.lat, p.lon), look) - (p.heading or 0) * (180 / math.pi if abs(p.heading or 0) < 7 else 1) + 540) % 360 - 180
            view(img, yaw, pitch).save(OUT / f'{key}.jpg', 'JPEG', quality=86)
            print(f'{key}: gespeichert ({p.date or "Datum unbekannt"})')
            ok += 1
        except Exception as e:  # ein Ort darf scheitern, die anderen laufen weiter
            print(f'{key}: Fehler: {e}')
    print(f'{ok} von {len(PLACES)} Bildern in {OUT}')
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main())
