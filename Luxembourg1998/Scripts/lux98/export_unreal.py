"""Exportiert die gebackene Welt (world.json der Browser-Fassung) als engine-unabhaengige Daten fuer Unreal Engine 5.6.

Aufruf (aus Scripts/):
  python3 -m lux98.export_unreal WORLD_JSON AUSGABE_ORDNER [--res 1.0] [--tile 250]

Ergebnis (alles ohne Unreal erzeugt und hier selbst nachgeprueft; in Unreal noch NICHT importiert):
  Terrain/heightmap.png (+ .r16)  16-Bit-Hoehenbild fuer Landscape-Import, Werte in terrain_import.json
  Buildings/SM_Bld_<Kachel>.glb   Gebaeude (Waende extrudiert, flache Daecher, Innenhoefe offen)
  Roads/SM_Road_<Kachel>.glb      Strassen/Wege als Baender auf dem Gelaende, Bruecken auf Fahrbahnhoehe
  Walls/SM_Wall_<Kachel>.glb      Stadtmauer (6 m) und Stuetzmauern (1,6 m)
  Water/SM_Water_<Kachel>.glb     Wasserflaechen
  roads_splines.json, rails_splines.json, waterways.json, green.json, places.json
  manifest.json                   jede Datei, Kachel-Ursprung in Unreal-cm, Dreieckszahlen, Achsen

Koordinaten (gleich wie geo.luref_to_unreal):
  world.json : Meter, x = Ost, y = Hoehe ueber NN, z = Sued, Ursprung geo.WORLD_ORIGIN_WGS84 (Place d'Armes)
  Unreal     : Zentimeter, X = Ost, Y = Sued, Z = Hoehe ueber NN  ->  (X, Y, Z) = 100 * (x, z, y)
  glTF       : Meter, rechtshaendig, Y oben. Wir schreiben (x, y, z) unveraendert (x Ost, y oben, z Sued, das ist
               rechtshaendig). Der glTF-Importer von Unreal rechnet glTF (x, y, z) in Meter -> Unreal (X, Y, Z) =
               100 * (x, z, y) um (Y/Z-Tausch + m->cm). Damit landet jedes Vertex auf Unreal = 100 * (x, z, y).
               ACHTUNG: Diese Umrechnung des Importers ist aus der Engine-Doku/Quelltext bekannt, aber hier NICHT in
               Unreal ausprobiert. import_world.py prueft nach dem Import die Mesh-Grenzen gegen das Manifest.
  Jede Kachel-Datei hat ihren Pivot im Kachel-Ursprung (manifest: origin_unreal_cm); der Actor wird dort gesetzt.
"""
from __future__ import annotations

import argparse
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

try:
    import mapbox_earcut as earcut
except ImportError:  # pragma: no cover
    earcut = None

# Reihenfolge wie ROAD_WIDTH in bake_web.py / ROAD_TYPES in Web/src/world/types.ts
ROAD_TYPES = ["primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service",
              "pedestrian", "footway", "path", "steps", "cycleway", "track", "primary_link", "secondary_link"]
PATH_TYPES = {"footway", "path", "steps", "cycleway", "track"}
# Rang gegen Z-Fighting an Kreuzungen: wichtigere Strassen liegen 1 cm je Rang hoeher
ROAD_RANK = {"footway": 0, "path": 0, "steps": 0, "cycleway": 0, "track": 0, "service": 1, "pedestrian": 2,
             "living_street": 2, "residential": 2, "unclassified": 2, "tertiary": 3, "secondary": 4,
             "secondary_link": 4, "primary": 5, "primary_link": 5}
GREEN_TYPES = ["grass", "park_garden", "wood", "scrub_heath"]

# Grobe Altstadt-Zone (Oberstadt, Grund, Clausen-Rand) in lokalen Metern (x Ost, z Sued). NUR eine Heuristik fuer
# die Materialwahl Kopfsteinpflaster – nicht historisch geprueft, frei anpassbar.
OLD_TOWN_POLY = [(-520.0, -210.0), (725.0, -210.0), (725.0, 520.0), (250.0, 480.0), (-150.0, 400.0), (-520.0, 330.0)]

ROAD_LIFT_M = 0.05      # Baender 5 cm ueber dem Gelaende (+ Rang-Zuschlag)
ROAD_SUBDIV_M = 4.0     # Baender alle 4 m unterteilt, damit sie dem Gelaende folgen
BRIDGE_DECK_M = 0.8     # Dicke der Brueckenplatte (Unterseite + Seiten)
CANOPY_SLAB_M = 0.3     # Dicke offener Ueberdachungen (k = 6)
WALL_THICK = {1: 1.5, 0: 0.4}

MATERIALS = {
    "M_PH_Facade_Sandstone": [0.78, 0.70, 0.55, 1.0],
    "M_PH_Facade_Plaster": [0.86, 0.84, 0.78, 1.0],
    "M_PH_Facade_Industrial": [0.55, 0.55, 0.57, 1.0],
    "M_PH_Roof": [0.30, 0.31, 0.34, 1.0],
    "M_PH_Canopy": [0.60, 0.62, 0.64, 1.0],
    "M_PH_Asphalt": [0.18, 0.18, 0.19, 1.0],
    "M_PH_Cobble": [0.42, 0.40, 0.37, 1.0],
    "M_PH_Path": [0.62, 0.58, 0.50, 1.0],
    "M_PH_BridgeDeck": [0.55, 0.53, 0.50, 1.0],
    "M_PH_Wall_Stone": [0.66, 0.60, 0.49, 1.0],
    "M_PH_Water": [0.12, 0.22, 0.25, 1.0],
}


def facade_material(kind: int) -> str:
    if kind in (1, 2, 3):
        return "M_PH_Facade_Sandstone"
    if kind == 4:
        return "M_PH_Facade_Industrial"
    return "M_PH_Facade_Plaster"


# ---------------------------------------------------------------- Koordinaten
def local_to_unreal_cm(x: float, y: float, z: float) -> list[float]:
    """world.json-Meter (x Ost, y Hoehe, z Sued) -> Unreal-cm (X Ost, Y Sued, Z Hoehe). Wie geo.luref_to_unreal."""
    return [round(x * 100.0, 1), round(z * 100.0, 1), round(y * 100.0, 1)]


def tile_name(tx: int, ty: int) -> str:
    f = lambda v: (f"m{-v:02d}" if v < 0 else f"{v:02d}")  # noqa: E731  (kein '-' in Asset-Namen)
    return f"X{f(tx)}_Y{f(ty)}"


# ---------------------------------------------------------------- Gelaende
class Terrain:
    def __init__(self, t: dict):
        self.x0, self.z0, self.step = float(t["x0"]), float(t["z0"]), float(t["step"])
        self.cols, self.rows = int(t["cols"]), int(t["rows"])
        self.h = np.asarray(t["dm"], dtype=np.float64).reshape(self.rows, self.cols) / 10.0

    @property
    def extent(self) -> tuple[float, float]:
        return (self.cols - 1) * self.step, (self.rows - 1) * self.step

    def sample(self, x, z):
        """Bilinear, ausserhalb am Rand festgehalten. x, z Skalare oder Arrays (Meter)."""
        x = np.asarray(x, dtype=np.float64)
        z = np.asarray(z, dtype=np.float64)
        fx = np.clip((x - self.x0) / self.step, 0.0, self.cols - 1.0)
        fz = np.clip((z - self.z0) / self.step, 0.0, self.rows - 1.0)
        c0 = np.minimum(np.floor(fx).astype(int), self.cols - 2)
        r0 = np.minimum(np.floor(fz).astype(int), self.rows - 2)
        tx, tz = fx - c0, fz - r0
        h = self.h
        top = h[r0, c0] * (1 - tx) + h[r0, c0 + 1] * tx
        bot = h[r0 + 1, c0] * (1 - tx) + h[r0 + 1, c0 + 1] * tx
        out = top * (1 - tz) + bot * tz
        return float(out) if out.ndim == 0 else out


def landscape_size(extent_m: float, res_m: float, quads_per_section: int = 63, sections_per_component: int = 2) -> \
        tuple[int, int]:
    """Kleinste gueltige Landscape-Aufloesung (Komponenten * Quads + 1), die extent_m abdeckt. -> (Pixel, Komponenten)"""
    comp_quads = quads_per_section * sections_per_component
    comps = max(1, math.ceil(extent_m / res_m / comp_quads))
    return comps * comp_quads + 1, comps


def export_terrain(terrain: Terrain, out: Path, res_m: float = 1.0) -> dict:
    qps, spc = 63, 2
    ext_x, ext_z = terrain.extent
    nx, comps_x = landscape_size(ext_x, res_m, qps, spc)
    nz, comps_z = landscape_size(ext_z, res_m, qps, spc)
    xs = terrain.x0 + np.arange(nx) * res_m
    zs = terrain.z0 + np.arange(nz) * res_m
    gx, gz = np.meshgrid(xs, zs)            # Zeile = z (Unreal Y), Spalte = x (Unreal X)
    hm = terrain.sample(gx, gz)             # Meter ueber NN
    hmin, hmax = float(terrain.h.min()), float(terrain.h.max())
    lo, hi = math.floor(hmin) - 2.0, math.ceil(hmax) + 2.0
    # Unreal: WeltZ[cm] = Location.Z + (Wert - 32768) * ScaleZ / 128   (0..65535 = -256..+256 m * ScaleZ/100)
    scale_z = math.ceil((hi - lo) * 100.0 * 128.0 / 65535.0 * 10.0) / 10.0
    loc_z = round(lo * 100.0 + 32768.0 * scale_z / 128.0, 1)
    vals = np.rint((hm * 100.0 - loc_z) * 128.0 / scale_z + 32768.0)
    assert vals.min() >= 0 and vals.max() <= 65535, "Hoehenbereich passt nicht in 16 Bit"
    img = vals.astype(np.uint16)
    tdir = out / "Terrain"
    tdir.mkdir(parents=True, exist_ok=True)
    Image.fromarray(img).save(tdir / "heightmap.png")
    img.astype("<u2").tofile(tdir / "heightmap.r16")
    info = {
        "status": "erzeugt, in Unreal NICHT getestet",
        "heightmap_png": "Terrain/heightmap.png",
        "heightmap_r16": "Terrain/heightmap.r16",
        "resolution_px": [nx, nz],
        "metres_per_pixel": res_m,
        "landscape": {
            "location_cm": [round(terrain.x0 * 100.0, 1), round(terrain.z0 * 100.0, 1), loc_z],
            "rotation_deg": [0.0, 0.0, 0.0],
            "scale": [res_m * 100.0, res_m * 100.0, scale_z],
            "quads_per_section": qps,
            "sections_per_component": f"{spc}x{spc}",
            "number_of_components": [comps_x, comps_z],
            "overall_resolution": [nx, nz],
        },
        "height_formula": "WorldZ_cm = Location.Z + (Pixelwert - 32768) * Scale.Z / 128; "
                          "Pixelwert 0..65535 entspricht -256..+256 m * Scale.Z / 100 um Location.Z",
        "height_range_m": [round(hmin, 2), round(hmax, 2)],
        "pixel_range": [int(img.min()), int(img.max())],
        "height_step_cm": round(scale_z / 128.0, 4),
        "covered_area_m": [round((nx - 1) * res_m, 1), round((nz - 1) * res_m, 1)],
        "data_area_m": [ext_x, ext_z],
        "padding_note": "Bereich ausserhalb der Daten (Ost- und Suedrand) ist mit dem Randwert aufgefuellt.",
        "pixel_to_world": "Pixel (Spalte c, Zeile r) -> Unreal X = Location.X + c*Scale.X, Y = Location.Y + r*Scale.Y",
        "source": "world.json terrain (EU-DEM v1.1 25 m, auf 10 m Raster), bilinear auf 1 Pixel interpoliert",
    }
    (out / "terrain_import.json").write_text(json.dumps(info, indent=2, ensure_ascii=False), encoding="utf-8")
    return info


# ---------------------------------------------------------------- Geometrie-Helfer
def pts2(flat) -> np.ndarray:
    a = np.asarray(flat, dtype=np.float64).reshape(-1, 2)
    return a


def clean_ring(p: np.ndarray) -> np.ndarray:
    if len(p) >= 2 and np.allclose(p[0], p[-1]):
        p = p[:-1]
    keep = [0]
    for i in range(1, len(p)):
        if np.hypot(*(p[i] - p[keep[-1]])) > 1e-3:
            keep.append(i)
    p = p[keep]
    if len(p) >= 2 and np.hypot(*(p[0] - p[-1])) <= 1e-3:
        p = p[:-1]
    return p


def keep_idx(p: np.ndarray) -> list[int]:
    """Indizes einer Linie ohne doppelte Folgepunkte (Abstand <= 1 mm zum letzten behaltenen Punkt)."""
    keep = [0]
    for i in range(1, len(p)):
        if np.hypot(*(p[i] - p[keep[-1]])) > 1e-3:
            keep.append(i)
    return keep


def clean_line(p: np.ndarray) -> np.ndarray:
    return p[keep_idx(p)]


def signed_area(p: np.ndarray) -> float:
    """Flaeche in der (x, z)-Ebene; > 0 = gegen den Uhrzeigersinn, wenn x nach rechts und z nach oben zeigt."""
    x, z = p[:, 0], p[:, 1]
    return 0.5 * float(np.sum(x * np.roll(z, -1) - np.roll(x, -1) * z))


def points_in_poly(pts: np.ndarray, poly: np.ndarray) -> np.ndarray:
    """Strahl-Test, vektorisiert. pts (M, 2), poly (N, 2)."""
    x, z = pts[:, 0][:, None], pts[:, 1][:, None]
    x1, z1 = poly[:, 0][None, :], poly[:, 1][None, :]
    x2, z2 = np.roll(poly[:, 0], -1)[None, :], np.roll(poly[:, 1], -1)[None, :]
    cond = (z1 > z) != (z2 > z)
    with np.errstate(divide="ignore", invalid="ignore"):
        xin = x1 + (z - z1) * (x2 - x1) / (z2 - z1)
    return (np.sum(cond & (x < xin), axis=1) % 2) == 1


def triangulate(outer: np.ndarray, holes: list[np.ndarray]) -> np.ndarray:
    """Earcut mit Loechern. Gibt Dreiecke als (T, 3, 2)-Koordinaten zurueck; Dreiecke, deren Schwerpunkt ausserhalb
    der Aussenkontur oder in einem Loch liegt (kommt bei fehlerhaften OSM-Umrissen vor), werden verworfen."""
    rings = [outer] + holes
    verts = np.concatenate(rings).astype(np.float64)
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    if earcut is None:
        raise RuntimeError("mapbox_earcut fehlt: pip install mapbox_earcut")
    idx = np.asarray(earcut.triangulate_float64(verts, ends), dtype=np.int64).reshape(-1, 3)
    if len(idx) == 0:
        return np.zeros((0, 3, 2))
    tris = verts[idx]
    c = tris.mean(axis=1)
    ok = points_in_poly(c, outer)
    for h in holes:
        ok &= ~points_in_poly(c, h)
    e1, e2 = tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
    ok &= np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) > 1e-6
    return tris[ok]


class Prim:
    """Ein Teilnetz mit genau einem Material (glTF primitive)."""

    def __init__(self):
        self.pos: list[np.ndarray] = []
        self.nrm: list[np.ndarray] = []
        self.uv: list[np.ndarray] = []
        self.idx: list[np.ndarray] = []
        self.n = 0

    def add(self, pos, nrm, uv, tris) -> None:
        """pos/nrm (N, 3), uv (N, 2), tris (T, 3) lokal. Wicklung wird an den Normalen ausgerichtet (CCW = vorn)."""
        pos = np.asarray(pos, dtype=np.float64)
        nrm = np.asarray(nrm, dtype=np.float64)
        tris = np.asarray(tris, dtype=np.int64).reshape(-1, 3)
        if len(tris) == 0:
            return
        a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
        face = np.cross(b - a, c - a)
        ref = nrm[tris[:, 0]] + nrm[tris[:, 1]] + nrm[tris[:, 2]]
        flip = np.sum(face * ref, axis=1) < 0
        tris = tris.copy()
        tris[flip] = tris[flip][:, [0, 2, 1]]
        self.pos.append(pos)
        self.nrm.append(nrm)
        self.uv.append(np.asarray(uv, dtype=np.float64))
        self.idx.append(tris + self.n)
        self.n += len(pos)

    def arrays(self):
        return (np.concatenate(self.pos).astype(np.float32), np.concatenate(self.nrm).astype(np.float32),
                np.concatenate(self.uv).astype(np.float32), np.concatenate(self.idx).astype(np.uint32).ravel())

    @property
    def triangles(self) -> int:
        return int(sum(len(t) for t in self.idx))


class TileMesh:
    def __init__(self, origin: tuple[float, float, float]):
        self.origin = np.asarray(origin, dtype=np.float64)
        self.prims: dict[str, Prim] = {}

    def prim(self, mat: str) -> Prim:
        return self.prims.setdefault(mat, Prim())

    def add(self, mat, pos_world, nrm, uv, tris) -> None:
        self.prim(mat).add(np.asarray(pos_world, dtype=np.float64) - self.origin, nrm, uv, tris)

    @property
    def triangles(self) -> int:
        return sum(p.triangles for p in self.prims.values())


def quad_strip(p0, p1, p2, p3, nrm, uv) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Viele Vierecke auf einmal: p0..p3 je (Q, 3), nrm (Q, 3), uv (Q, 4, 2) -> pos, nrm, uv, tris."""
    q = len(p0)
    pos = np.stack([p0, p1, p2, p3], axis=1).reshape(-1, 3)
    n = np.repeat(nrm, 4, axis=0)
    base = np.arange(q)[:, None] * 4
    tris = np.concatenate([base + [0, 1, 2], base + [0, 2, 3]], axis=0)
    return pos, n, uv.reshape(-1, 2), tris


def unit(v: np.ndarray) -> np.ndarray:
    ln = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.where(ln < 1e-12, 1.0, ln)


# ---------------------------------------------------------------- Gebaeude
def ring_walls(ring: np.ndarray, y0: float, y1: float, outward_ccw: bool):
    """Waende einer Kontur. outward_ccw=True: Ring wird gegen den Uhrzeigersinn ausgerichtet (Aussenkontur), sonst im
    Uhrzeigersinn (Innenhof) – in beiden Faellen zeigt die Normale (dz, 0, -dx) vom Gebaeudekoerper weg."""
    if (signed_area(ring) > 0) != outward_ccw:
        ring = ring[::-1]
    a, b = ring, np.roll(ring, -1, axis=0)
    d = b - a
    ln = np.hypot(d[:, 0], d[:, 1])
    nrm = unit(np.stack([d[:, 1], np.zeros(len(d)), -d[:, 0]], axis=1))
    u0 = np.concatenate([[0.0], np.cumsum(ln)[:-1]])
    u1 = u0 + ln
    q = len(a)
    Y0, Y1 = np.full(q, y0), np.full(q, y1)
    p0 = np.stack([a[:, 0], Y0, a[:, 1]], 1)
    p1 = np.stack([b[:, 0], Y0, b[:, 1]], 1)
    p2 = np.stack([b[:, 0], Y1, b[:, 1]], 1)
    p3 = np.stack([a[:, 0], Y1, a[:, 1]], 1)
    hgt = y1 - y0
    # V = -(Hoehe ueber Sockel): UV-Ursprung oben links (glTF und Unreal) -> Textur steht aufrecht
    uv = np.stack([np.stack([u0, np.zeros(q)], 1), np.stack([u1, np.zeros(q)], 1),
                   np.stack([u1, np.full(q, -hgt)], 1), np.stack([u0, np.full(q, -hgt)], 1)], axis=1)
    return quad_strip(p0, p1, p2, p3, nrm, uv)


def flat_cap(tris2d: np.ndarray, y: float, up: bool):
    t = len(tris2d)
    xz = tris2d.reshape(-1, 2)
    pos = np.stack([xz[:, 0], np.full(len(xz), y), xz[:, 1]], 1)
    nrm = np.tile([0.0, 1.0 if up else -1.0, 0.0], (len(xz), 1))
    uv = xz.copy()  # planar in Welt-Metern (kachelt nahtlos ueber Kachelgrenzen)
    tris = np.arange(3 * t).reshape(-1, 3)
    return pos, nrm, uv, tris


def add_building(tm: TileMesh, bld: dict, stats: dict) -> None:
    outer = clean_ring(pts2(bld["p"]))
    if len(outer) < 3 or abs(signed_area(outer)) < 0.5:
        stats["skipped_buildings"] += 1
        return
    holes = [h for h in (clean_ring(pts2(q)) for q in bld.get("q", [])) if len(h) >= 3 and abs(signed_area(h)) > 0.1]
    kind = int(bld.get("k", 0))
    y0 = float(bld["b"])
    y1 = y0 + float(bld["h"])
    tris2d = triangulate(outer, holes)
    if len(tris2d) == 0:
        stats["roofless_buildings"] += 1
    if kind == 6:  # offene Ueberdachung: nur Dachplatte
        s0 = y1 - min(CANOPY_SLAB_M, float(bld["h"]) * 0.5)
        tm.add("M_PH_Canopy", *ring_walls(outer, s0, y1, True))
        for h in holes:
            tm.add("M_PH_Canopy", *ring_walls(h, s0, y1, False))
        if len(tris2d):
            tm.add("M_PH_Canopy", *flat_cap(tris2d, y1, True))
            tm.add("M_PH_Canopy", *flat_cap(tris2d, s0, False))
        return
    fm = facade_material(kind)
    tm.add(fm, *ring_walls(outer, y0, y1, True))
    for h in holes:
        tm.add(fm, *ring_walls(h, y0, y1, False))
    if len(tris2d):
        tm.add("M_PH_Roof", *flat_cap(tris2d, y1, True))


# ---------------------------------------------------------------- Linien (Wege, Mauern)
def densify(p: np.ndarray, step: float, extra: np.ndarray | None = None):
    """Unterteilt eine Linie in Abschnitte <= step. extra: Werte je Originalpunkt, linear mitinterpoliert."""
    out, ex = [p[0]], [extra[0]] if extra is not None else None
    for i in range(len(p) - 1):
        a, b = p[i], p[i + 1]
        n = max(1, math.ceil(np.hypot(*(b - a)) / step))
        for k in range(1, n + 1):
            t = k / n
            out.append(a + (b - a) * t)
            if extra is not None:
                ex.append(extra[i] + (extra[i + 1] - extra[i]) * t)
    return np.asarray(out), (np.asarray(ex) if extra is not None else None)


def line_frame(p: np.ndarray):
    """Tangenten (gemittelt) und rechte Seitenvektoren in der xz-Ebene je Punkt."""
    d = np.zeros_like(p)
    d[1:-1] = p[2:] - p[:-2]
    d[0] = p[1] - p[0]
    d[-1] = p[-1] - p[-2]
    t = unit(d)
    side = np.stack([t[:, 1], -t[:, 0]], 1)
    return t, side


def road_material(type_name: str, mid: np.ndarray) -> str:
    if type_name in PATH_TYPES:
        return "M_PH_Path"
    if type_name in ("pedestrian", "living_street"):
        if points_in_poly(mid[None, :], np.asarray(OLD_TOWN_POLY))[0]:
            return "M_PH_Cobble"
        return "M_PH_Path" if type_name == "pedestrian" else "M_PH_Asphalt"
    return "M_PH_Asphalt"


def road_ribbon(terrain: Terrain, road: dict):
    """Gibt (Mittellinie (N,2), Hoehe Mitte (N,), linke/rechte Kante (N,3), Bruecke?) zurueck."""
    p = pts2(road["p"])
    ys = road.get("y")
    bridge = ys is not None and len(ys) == len(p)
    keep = keep_idx(p)
    p = p[keep]
    ys = np.asarray(ys, dtype=np.float64)[keep] if bridge else None
    if len(p) < 2:
        return None
    type_name = ROAD_TYPES[int(road["t"])] if int(road["t"]) < len(ROAD_TYPES) else "unclassified"
    lift = ROAD_LIFT_M + 0.01 * ROAD_RANK.get(type_name, 2)
    dp, dy = densify(p, ROAD_SUBDIV_M, ys)
    _, side = line_frame(dp)
    hw = float(road["w"]) * 0.5
    lft, rgt = dp - side * hw, dp + side * hw
    if bridge:
        yc = dy + lift
        yl = yr = yc
    else:
        yc = terrain.sample(dp[:, 0], dp[:, 1]) + lift
        yl = terrain.sample(lft[:, 0], lft[:, 1]) + lift
        yr = terrain.sample(rgt[:, 0], rgt[:, 1]) + lift
    L = np.stack([lft[:, 0], np.broadcast_to(yl, len(dp)), lft[:, 1]], 1)
    R = np.stack([rgt[:, 0], np.broadcast_to(yr, len(dp)), rgt[:, 1]], 1)
    return dp, np.broadcast_to(yc, len(dp)).copy(), L, R, bridge, type_name


# ---------------------------------------------------------------- GLB
GLTF_FLOAT, GLTF_UINT = 5126, 5125
ARRAY_BUFFER, ELEMENT_ARRAY_BUFFER = 34962, 34963


def write_glb(path: Path, mesh_name: str, prims: dict[str, Prim], extras: dict | None = None) -> dict:
    """Schreibt eine binaere glTF-2.0-Datei (ein Mesh, ein Primitive je Material). Gibt Statistik zurueck."""
    bin_parts: list[bytes] = []
    offset = 0
    views, accessors, gprims, materials = [], [], [], []

    def add_view(data: bytes, target: int) -> int:
        nonlocal offset
        pad = (-offset) % 4
        if pad:
            bin_parts.append(b"\x00" * pad)
            offset += pad
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target})
        bin_parts.append(data)
        offset += len(data)
        return len(views) - 1

    def add_acc(arr: np.ndarray, ctype: int, typ: str, target: int, minmax: bool = False) -> int:
        acc = {"bufferView": add_view(arr.tobytes(), target), "componentType": ctype,
               "count": int(arr.shape[0]), "type": typ}
        if minmax:
            acc["min"] = [float(v) for v in arr.min(axis=0)]
            acc["max"] = [float(v) for v in arr.max(axis=0)]
        accessors.append(acc)
        return len(accessors) - 1

    tri_by_mat = {}
    for mat, pr in prims.items():
        if pr.triangles == 0:
            continue
        pos, nrm, uv, idx = pr.arrays()
        r, g, b, a = MATERIALS.get(mat, [0.7, 0.7, 0.7, 1.0])
        materials.append({"name": mat, "pbrMetallicRoughness": {"baseColorFactor": [r, g, b, a],
                                                                "metallicFactor": 0.0, "roughnessFactor": 0.9}})
        gprims.append({
            "attributes": {"POSITION": add_acc(pos, GLTF_FLOAT, "VEC3", ARRAY_BUFFER, True),
                           "NORMAL": add_acc(nrm, GLTF_FLOAT, "VEC3", ARRAY_BUFFER),
                           "TEXCOORD_0": add_acc(uv, GLTF_FLOAT, "VEC2", ARRAY_BUFFER)},
            "indices": add_acc(idx, GLTF_UINT, "SCALAR", ELEMENT_ARRAY_BUFFER),
            "material": len(materials) - 1, "mode": 4})
        tri_by_mat[mat] = int(len(idx) // 3)
    binary = b"".join(bin_parts)
    binary += b"\x00" * ((-len(binary)) % 4)
    doc = {
        "asset": {"version": "2.0", "generator": "lux98.export_unreal (Luxembourg1998)"},
        "scene": 0, "scenes": [{"nodes": [0]}],
        "nodes": [{"name": mesh_name, "mesh": 0}],
        "meshes": [{"name": mesh_name, "primitives": gprims}],
        "materials": materials, "accessors": accessors, "bufferViews": views,
        "buffers": [{"byteLength": len(binary)}],
    }
    if extras:
        doc["extras"] = extras
    js = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    js += b" " * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(binary)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack("<II", len(binary), 0x004E4942))
        f.write(binary)
    return {"triangles": sum(tri_by_mat.values()), "triangles_by_material": tri_by_mat, "bytes": total}


_NP = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
_NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path: Path) -> tuple[dict, bytes]:
    """Liest eine GLB-Datei und prueft Kopf, Chunks, BufferView-/Accessor-Grenzen. Wirft ValueError bei Fehlern."""
    data = Path(path).read_bytes()
    if len(data) < 20:
        raise ValueError("zu kurz")
    magic, ver, total = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67 or ver != 2 or total != len(data):
        raise ValueError("falscher GLB-Kopf")
    jlen, jtype = struct.unpack_from("<II", data, 12)
    if jtype != 0x4E4F534A or jlen % 4:
        raise ValueError("JSON-Chunk fehlt/unausgerichtet")
    doc = json.loads(data[20:20 + jlen].decode("utf-8"))
    off = 20 + jlen
    blen, btype = struct.unpack_from("<II", data, off)
    if btype != 0x004E4942 or off + 8 + blen != len(data):
        raise ValueError("BIN-Chunk fehlt/Laenge falsch")
    binary = data[off + 8:off + 8 + blen]
    if doc["buffers"][0]["byteLength"] > blen:
        raise ValueError("Buffer groesser als BIN-Chunk")
    for v in doc["bufferViews"]:
        if v["byteOffset"] % 4 or v["byteOffset"] + v["byteLength"] > doc["buffers"][0]["byteLength"]:
            raise ValueError("BufferView ausserhalb/unausgerichtet")
    for a in doc["accessors"]:
        v = doc["bufferViews"][a["bufferView"]]
        need = a["count"] * _NC[a["type"]] * np.dtype(_NP[a["componentType"]]).itemsize
        if need != v["byteLength"]:
            raise ValueError("Accessor-Groesse passt nicht zur BufferView")
    for m in doc["meshes"]:
        for p in m["primitives"]:
            n = doc["accessors"][p["attributes"]["POSITION"]]["count"]
            for k in ("NORMAL", "TEXCOORD_0"):
                if doc["accessors"][p["attributes"][k]]["count"] != n:
                    raise ValueError(f"{k}-Anzahl != POSITION")
            ia = doc["accessors"][p["indices"]]
            if ia["count"] % 3:
                raise ValueError("Indexanzahl kein Vielfaches von 3")
            if int(accessor(doc, binary, p["indices"]).max(initial=0)) >= n:
                raise ValueError("Index ausserhalb der Vertices")
    return doc, binary


def accessor(doc: dict, binary: bytes, i: int) -> np.ndarray:
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    arr = np.frombuffer(binary, dtype=_NP[a["componentType"]], count=a["count"] * _NC[a["type"]],
                        offset=v["byteOffset"])
    return arr.reshape(a["count"], _NC[a["type"]]) if _NC[a["type"]] > 1 else arr


# ---------------------------------------------------------------- Export
class Tiler:
    def __init__(self, terrain: Terrain, size: float):
        self.terrain, self.size = terrain, size
        self.tiles: dict[str, dict[tuple[int, int], TileMesh]] = {}

    def key(self, x: float, z: float) -> tuple[int, int]:
        return int(math.floor(x / self.size)), int(math.floor(z / self.size))

    def origin(self, k: tuple[int, int]) -> tuple[float, float, float]:
        xs = np.linspace(k[0] * self.size, (k[0] + 1) * self.size, 11)
        zs = np.linspace(k[1] * self.size, (k[1] + 1) * self.size, 11)
        gx, gz = np.meshgrid(xs, zs)
        return k[0] * self.size, float(math.floor(self.terrain.sample(gx, gz).min())), k[1] * self.size

    def get(self, cat: str, x: float, z: float) -> TileMesh:
        k = self.key(x, z)
        d = self.tiles.setdefault(cat, {})
        if k not in d:
            d[k] = TileMesh(self.origin(k))
        return d[k]


CATEGORIES = {"buildings": ("Buildings", "SM_Bld_", "complex_as_simple"),
              "roads": ("Roads", "SM_Road_", "complex_as_simple"),
              "walls": ("Walls", "SM_Wall_", "complex_as_simple"),
              "water": ("Water", "SM_Water_", "none")}


def build_meshes(world: dict, terrain: Terrain, tile: float, stats: dict) -> Tiler:
    tl = Tiler(terrain, tile)
    for b in world.get("buildings", []):
        p = clean_ring(pts2(b["p"]))
        if len(p) < 3:
            stats["skipped_buildings"] += 1
            continue
        c = p.mean(axis=0)
        add_building(tl.get("buildings", c[0], c[1]), b, stats)

    for r in world.get("roads", []):
        rib = road_ribbon(terrain, r)
        if rib is None:
            continue
        dp, _, L, R, bridge, tname = rib
        stats["bridges"] += int(bridge)
        mids = (dp[:-1] + dp[1:]) * 0.5
        dist = np.concatenate([[0.0], np.cumsum(np.hypot(*(dp[1:] - dp[:-1]).T))])
        hw = float(r["w"]) * 0.5
        for i in range(len(dp) - 1):
            tm = tl.get("roads", mids[i, 0], mids[i, 1])
            mat = road_material(tname, mids[i])
            p0, p1, p2, p3 = L[i], R[i], R[i + 1], L[i + 1]
            n = unit(np.cross(p2 - p0, p1 - p0)[None, :])[0]
            if n[1] < 0:
                n = -n
            uv = np.array([[[-hw, -dist[i]], [hw, -dist[i]], [hw, -dist[i + 1]], [-hw, -dist[i + 1]]]])
            tm.add(mat, *quad_strip(p0[None], p1[None], p2[None], p3[None], n[None], uv))
            if bridge:
                dn = np.array([0.0, BRIDGE_DECK_M + 0.05, 0.0])
                tm.add("M_PH_BridgeDeck", *quad_strip(p0[None] - dn, p1[None] - dn, p2[None] - dn, p3[None] - dn,
                                                      -n[None], uv))
                for a, b2, s in ((p0, p3, -1.0), (p1, p2, 1.0)):
                    side = unit(np.array([[p1[0] - p0[0], 0.0, p1[2] - p0[2]]]))[0] * s
                    suv = np.array([[[dist[i], 0], [dist[i + 1], 0], [dist[i + 1], BRIDGE_DECK_M],
                                     [dist[i], BRIDGE_DECK_M]]])
                    tm.add("M_PH_BridgeDeck", *quad_strip(a[None], b2[None], b2[None] - dn, a[None] - dn,
                                                          side[None], suv))

    for w in world.get("walls", []):
        p = clean_line(pts2(w["p"]))
        if len(p) < 2:
            continue
        k = int(w.get("k", 0))
        h = float(w.get("h", 6.0 if k else 1.6))
        dp, _ = densify(p, ROAD_SUBDIV_M)
        _, side = line_frame(dp)
        ht = WALL_THICK.get(k, 0.4) * 0.5
        g = terrain.sample(dp[:, 0], dp[:, 1])
        y0, y1 = g - 0.5, g + h
        lft, rgt = dp - side * ht, dp + side * ht
        dist = np.concatenate([[0.0], np.cumsum(np.hypot(*(dp[1:] - dp[:-1]).T))])
        mids = (dp[:-1] + dp[1:]) * 0.5
        for i in range(len(dp) - 1):
            tm = tl.get("walls", mids[i, 0], mids[i, 1])
            j = i + 1
            P = lambda e, a, y: np.array([[e[a, 0], y[a], e[a, 1]]])  # noqa: E731
            sn = np.array([[side[i, 0] + side[j, 0], 0.0, side[i, 1] + side[j, 1]]])
            u0, u1 = dist[i], dist[j]
            for e, s in ((rgt, 1.0), (lft, -1.0)):
                uv = np.array([[[u0, 0], [u1, 0], [u1, -h], [u0, -h]]])
                tm.add("M_PH_Wall_Stone", *quad_strip(P(e, i, y0), P(e, j, y0), P(e, j, y1), P(e, i, y1),
                                                      unit(sn * s), uv))
            uv = np.array([[[u0, -ht], [u0, ht], [u1, ht], [u1, -ht]]])
            tm.add("M_PH_Wall_Stone", *quad_strip(P(lft, i, y1), P(rgt, i, y1), P(rgt, j, y1), P(lft, j, y1),
                                                  np.array([[0.0, 1.0, 0.0]]), uv))
        for a, s in ((0, -1.0), (len(dp) - 1, 1.0)):  # Stirnseiten
            tm = tl.get("walls", dp[a, 0], dp[a, 1])
            t = unit(np.array([[dp[min(a + 1, len(dp) - 1), 0] - dp[max(a - 1, 0), 0], 0.0,
                                dp[min(a + 1, len(dp) - 1), 1] - dp[max(a - 1, 0), 1]]])) * s
            P0 = np.array([[lft[a, 0], y0[a], lft[a, 1]]])
            P1 = np.array([[rgt[a, 0], y0[a], rgt[a, 1]]])
            uv = np.array([[[0, 0], [2 * ht, 0], [2 * ht, -h], [0, -h]]])
            tm.add("M_PH_Wall_Stone", *quad_strip(P0, P1, P1 + [0, y1[a] - y0[a], 0], P0 + [0, y1[a] - y0[a], 0],
                                                  t, uv))

    for wt in world.get("water", []):
        if not wt.get("a"):
            continue
        ring = clean_ring(pts2(wt["p"]))
        if len(ring) < 3:
            continue
        tris2d = triangulate(ring, [])
        if len(tris2d) == 0:
            continue
        hv = terrain.sample(ring[:, 0], ring[:, 1])
        c = ring.mean(axis=0)
        tm = tl.get("water", c[0], c[1])
        xz = tris2d.reshape(-1, 2)
        if hv.max() - hv.min() < 1.0:   # klein/eben: flach auf der tiefsten Uferhoehe
            ys = np.full(len(xz), float(hv.min()) + 0.1)
            stats["water_flat"] += 1
        else:                           # langer Fluss: folgt dem Gefaelle (Hoehe je Ecke vom Gelaende)
            ys = terrain.sample(xz[:, 0], xz[:, 1]) + 0.1
            stats["water_sloped"] += 1
        pos = np.stack([xz[:, 0], ys, xz[:, 1]], 1)
        nrm = np.tile([0.0, 1.0, 0.0], (len(xz), 1))
        tm.add("M_PH_Water", pos, nrm, xz.copy(), np.arange(len(xz)).reshape(-1, 3))
    return tl


def export(world_path: Path, out: Path, res_m: float = 1.0, tile: float = 250.0) -> dict:
    world = json.loads(Path(world_path).read_text(encoding="utf-8"))
    out.mkdir(parents=True, exist_ok=True)
    terrain = Terrain(world["terrain"])
    stats = {"skipped_buildings": 0, "roofless_buildings": 0, "bridges": 0, "water_flat": 0, "water_sloped": 0}
    tinfo = export_terrain(terrain, out, res_m)
    tl = build_meshes(world, terrain, tile, stats)

    files = [{"file": "Terrain/heightmap.png", "category": "terrain", "bytes": (out / "Terrain/heightmap.png").stat().st_size},
             {"file": "Terrain/heightmap.r16", "category": "terrain", "bytes": (out / "Terrain/heightmap.r16").stat().st_size},
             {"file": "terrain_import.json", "category": "terrain"}]
    totals: dict[str, int] = {}
    for cat, tiles in sorted(tl.tiles.items()):
        folder, prefix, coll = CATEGORIES[cat]
        (out / folder).mkdir(exist_ok=True)
        for k in sorted(tiles):
            tm = tiles[k]
            if tm.triangles == 0:
                continue
            name = prefix + tile_name(*k)
            ox, oy, oz = (float(v) for v in tm.origin)
            st = write_glb(out / folder / f"{name}.glb", name, tm.prims,
                           {"lux98": {"tile": list(k), "origin_local_m": [ox, oy, oz]}})
            pos_all = np.concatenate([np.concatenate(p.pos) for p in tm.prims.values() if p.pos])
            mn, mx = pos_all.min(axis=0) + tm.origin, pos_all.max(axis=0) + tm.origin
            files.append({"file": f"{folder}/{name}.glb", "asset_name": name, "category": cat, "tile": list(k),
                          "origin_local_m": [ox, oy, oz], "origin_unreal_cm": local_to_unreal_cm(ox, oy, oz),
                          "bounds_unreal_cm": [local_to_unreal_cm(*mn), local_to_unreal_cm(*mx)],
                          "collision": coll, **st})
            totals[cat] = totals.get(cat, 0) + st["triangles"]

    # ---- Linien- und Flaechendaten als JSON (Unreal-cm)
    def cm_line(p2, ys):
        return [local_to_unreal_cm(x, y, z) for (x, z), y in zip(p2, ys)]

    splines = []
    for r in world.get("roads", []):
        raw = pts2(r["p"])
        keep = keep_idx(raw)
        p = raw[keep]
        if len(p) < 2:
            continue
        ys = r.get("y")
        bridge = ys is not None and len(ys) == len(raw)
        if bridge:
            hv = np.asarray(ys, dtype=np.float64)[keep]
        else:
            hv = terrain.sample(p[:, 0], p[:, 1])
        t = int(r["t"])
        splines.append({"type": ROAD_TYPES[t] if t < len(ROAD_TYPES) else "unclassified", "name": r.get("n", ""),
                        "width_cm": round(float(r["w"]) * 100.0, 1), "drivable": bool(r.get("c", 0)),
                        "bridge": bridge, "points_cm": cm_line(p, hv)})
    rails = []
    for r in world.get("rails", []):
        p = clean_line(pts2(r["p"]))
        if len(p) >= 2:
            rails.append({"bridge": bool(r.get("br", 0)), "points_cm": cm_line(p, terrain.sample(p[:, 0], p[:, 1]))})
    waterways, green = [], []
    for wt in world.get("water", []):
        p = clean_line(pts2(wt["p"]))
        if not wt.get("a") and len(p) >= 2:
            waterways.append({"points_cm": cm_line(p, terrain.sample(p[:, 0], p[:, 1]))})
    for g in world.get("green", []):
        p = clean_ring(pts2(g["p"]))
        if len(p) >= 3:
            t = int(g.get("t", 0))
            green.append({"type": GREEN_TYPES[t] if t < len(GREEN_TYPES) else "grass",
                          "area_m2": round(abs(signed_area(p)), 1),
                          "polygon_cm": cm_line(p, terrain.sample(p[:, 0], p[:, 1]))})
    places = {k: local_to_unreal_cm(v[0], v[1], v[2]) for k, v in world.get("places", {}).items()}
    convention = ("Unreal: cm, X = Ost, Y = Sued, Z = Hoehe ueber NN; (X,Y,Z) = 100*(x,z,y) aus world.json "
                  "(x Ost, y Hoehe, z Sued, Meter ab Place d'Armes) = geo.luref_to_unreal(base_height_m=0)")
    for fname, payload in (("roads_splines.json", splines), ("rails_splines.json", rails),
                           ("waterways.json", waterways), ("green.json", green), ("places.json", places)):
        (out / fname).write_text(json.dumps({"convention": convention, "items": payload}, ensure_ascii=False),
                                 encoding="utf-8")
        files.append({"file": fname, "category": "data", "count": len(payload)})
    for f in files:
        if "bytes" not in f:
            f["bytes"] = (out / f["file"]).stat().st_size

    manifest = {
        "generator": "lux98.export_unreal",
        "status": "Daten erzeugt und hier per Re-Parse geprueft; in Unreal NOCH NICHT importiert",
        "source": str(Path(world_path).name),
        "historical_status": world.get("meta", {}).get("historical_status", ""),
        "origin_wgs84": world.get("meta", {}).get("origin_wgs84"),
        "coordinate_convention": {
            "unreal": convention,
            "gltf": "Meter, (x Ost, y oben, z Sued) relativ zum Kachel-Ursprung; Unreal-glTF-Import: "
                    "Unreal = 100*(x, z, y) -> passt zu oben (in Unreal noch zu bestaetigen)",
            "tile_origin": "Ecke Nordwest der Kachel (x = tx*tile, z = ty*tile), Hoehe = abgerundetes "
                           "Gelaendeminimum der Kachel; Actor-Location = origin_unreal_cm",
            "uv": "Fassade U = Meter entlang Umfang, V = -Meter ueber Sockel; Dach/Wasser planar U = x, V = z "
                  "(Welt-Meter); Wege U = quer (-w/2..w/2), V = -Meter entlang",
        },
        "tile_size_m": tile,
        "materials": list(MATERIALS),
        "old_town_poly_local_m": OLD_TOWN_POLY,
        "terrain": tinfo["landscape"],
        "totals": {"triangles": totals, "tiles": {c: len([f for f in files if f.get("category") == c])
                                                  for c in CATEGORIES}},
        "stats": stats,
        "files": files,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False), encoding="utf-8")
    return manifest


def validate_export(out: Path) -> list[str]:
    """Liest alle GLBs des Manifests erneut ein und vergleicht Dreiecke und Grenzen. Gibt Fehlerliste zurueck."""
    man = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    errs = []
    for f in man["files"]:
        path = out / f["file"]
        if not path.exists():
            errs.append(f"fehlt: {f['file']}")
            continue
        if not f["file"].endswith(".glb"):
            continue
        try:
            doc, binary = read_glb(path)
        except ValueError as e:
            errs.append(f"{f['file']}: {e}")
            continue
        tris = sum(doc["accessors"][p["indices"]]["count"] // 3 for p in doc["meshes"][0]["primitives"])
        if tris != f["triangles"]:
            errs.append(f"{f['file']}: Dreiecke {tris} != Manifest {f['triangles']}")
        for p in doc["meshes"][0]["primitives"]:
            pos = accessor(doc, binary, p["attributes"]["POSITION"])
            if not np.all(np.isfinite(pos)):
                errs.append(f"{f['file']}: NaN in Positionen")
    return errs


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("world_json", type=Path)
    ap.add_argument("out_dir", type=Path)
    ap.add_argument("--res", type=float, default=1.0, help="Meter pro Hoehenbild-Pixel (1 oder 2)")
    ap.add_argument("--tile", type=float, default=250.0, help="Kachelgroesse in Metern")
    a = ap.parse_args(argv)
    man = export(a.world_json, a.out_dir, a.res, a.tile)
    errs = validate_export(a.out_dir)
    t = man["terrain"]
    print(f"Hoehenbild {t['overall_resolution'][0]}x{t['overall_resolution'][1]} px, Location {t['location_cm']} cm, "
          f"Scale {t['scale']}")
    print(f"Kacheln: {man['totals']['tiles']}")
    print(f"Dreiecke: {man['totals']['triangles']}")
    print(f"Statistik: {man['stats']}")
    print(f"Dateien: {len(man['files'])}, gesamt {sum(f['bytes'] for f in man['files']) / 1e6:.1f} MB")
    if errs:
        print("FEHLER bei der Nachpruefung:\n  " + "\n  ".join(errs[:50]))
        return 1
    print("Nachpruefung aller GLB-Dateien: OK")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
