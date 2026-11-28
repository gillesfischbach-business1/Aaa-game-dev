"""Tests fuer den Unreal-Export (lux98.export_unreal) auf einer kleinen, kuenstlichen Welt."""
import json
import math

import numpy as np
import pytest
from PIL import Image

from lux98 import export_unreal as eu
from lux98 import geo

pytest.importorskip("mapbox_earcut")


def _square(x0, z0, s):
    return [x0, z0, x0 + s, z0, x0 + s, z0 + s, x0, z0 + s]


@pytest.fixture(scope="module")
def synth(tmp_path_factory):
    cols, rows, step = 41, 31, 10.0
    dm = []
    for r in range(rows):
        for c in range(cols):
            dm.append(round((280.0 + 0.1 * c * step - 0.05 * r * step) * 10))  # geneigte Ebene, 280..320 m
    world = {
        "meta": {"origin_wgs84": list(geo.WORLD_ORIGIN_WGS84), "historical_status": "synthetisch"},
        "terrain": {"x0": -100.0, "z0": -50.0, "step": step, "cols": cols, "rows": rows, "dm": dm},
        "buildings": [
            {"p": _square(10, 10, 20), "b": 280.0, "h": 12.0, "k": 0},
            # Hof: Aussen 40x40, Loch 10x10 in der Mitte
            {"p": _square(50, 10, 40), "b": 282.0, "h": 15.0, "k": 2, "q": [_square(65, 25, 10)]},
            # L-Form, im Uhrzeigersinn angegeben (konkav)
            {"p": [120, 10, 120, 40, 130, 40, 130, 20, 150, 20, 150, 10][::-1], "b": 285.0, "h": 9.0, "k": 4},
            {"p": _square(-60, 100, 12), "b": 279.0, "h": 5.0, "k": 6},
            {"p": _square(260, 260, 15), "b": 300.0, "h": 20.0, "k": 5},   # andere Kachel
        ],
        "roads": [
            {"p": [-80, 0, 0, 0, 100, 60], "w": 6.0, "t": 3, "c": 1, "n": "Teststrasse"},
            {"p": [0, 150, 80, 150, 160, 150], "w": 9.0, "t": 0, "c": 1, "n": "Bruecke", "y": [300.0, 301.0, 302.0]},
            {"p": [-20, 30, -20, 80], "w": 6.0, "t": 7, "c": 0},  # Fussgaengerzone in der Altstadt-Zone
        ],
        "rails": [{"p": [0, 200, 100, 200], "br": 0}],
        "walls": [{"p": [-90, 200, -40, 220], "h": 6.0, "k": 1}],
        "green": [{"p": _square(-90, 120, 30), "t": 1}],
        "water": [{"p": _square(150, 100, 20) + [150, 100], "a": 1}, {"p": [0, 230, 100, 240], "a": 0}],
        "places": {"place_darmes": [0.0, 300.0, 0.0]},
    }
    d = tmp_path_factory.mktemp("ue")
    wp = d / "world.json"
    wp.write_text(json.dumps(world))
    out = d / "out"
    man = eu.export(wp, out, res_m=1.0, tile=250.0)
    return world, out, man


def _glb_world(out, entry):
    doc, binary = eu.read_glb(out / entry["file"])
    origin = np.asarray(entry["origin_local_m"])
    prims = {}
    for p in doc["meshes"][0]["primitives"]:
        mat = doc["materials"][p["material"]]["name"]
        pos = eu.accessor(doc, binary, p["attributes"]["POSITION"]).astype(np.float64) + origin
        nrm = eu.accessor(doc, binary, p["attributes"]["NORMAL"]).astype(np.float64)
        idx = eu.accessor(doc, binary, p["indices"]).reshape(-1, 3)
        prims[mat] = (pos, nrm, idx)
    return prims


def _files(man, cat):
    return [f for f in man["files"] if f.get("category") == cat]


def test_heightmap_size_valid_and_heights_map_back(synth):
    world, out, man = synth
    info = json.loads((out / "terrain_import.json").read_text())
    nx, nz = info["resolution_px"]
    for n, comps in zip((nx, nz), info["landscape"]["number_of_components"]):
        assert (n - 1) % 126 == 0 and (n - 1) // 126 == comps   # 63 Quads x 2 Sektionen je Komponente
    img = np.asarray(Image.open(out / "Terrain/heightmap.png"))
    assert img.dtype == np.uint16 and img.shape == (nz, nx)
    raw = np.fromfile(out / "Terrain/heightmap.r16", dtype="<u2").reshape(nz, nx)
    assert np.array_equal(raw, img)
    loc, scale = info["landscape"]["location_cm"], info["landscape"]["scale"]
    assert loc[:2] == [-10000.0, -5000.0]
    z_cm = loc[2] + (img.astype(np.float64) - 32768.0) * scale[2] / 128.0   # Unreal-Formel
    t = eu.Terrain(world["terrain"])
    xs = (loc[0] + np.arange(nx) * scale[0]) / 100.0
    zs = (loc[1] + np.arange(nz) * scale[1]) / 100.0
    gx, gz = np.meshgrid(xs, zs)
    expect = t.sample(gx, gz) * 100.0
    assert np.max(np.abs(z_cm - expect)) <= scale[2] / 128.0      # hoechstens 1 Hoehenschritt
    # Minimum und Maximum des Rasters exakt wiedergefunden
    assert z_cm.min() == pytest.approx(t.h.min() * 100.0, abs=0.2)
    assert z_cm.max() == pytest.approx(t.h.max() * 100.0, abs=0.2)
    assert 0 < img.min() and img.max() < 65535


def test_landscape_size_helper():
    assert eu.landscape_size(2016, 1.0) == (2017, 16)
    assert eu.landscape_size(2600, 1.0) == (2647, 21)
    assert eu.landscape_size(1770, 2.0) == (1009, 8)   # 885 Quads -> 8 Komponenten


def test_all_glbs_parse_and_manifest_consistent(synth):
    _, out, man = synth
    assert eu.validate_export(out) == []
    listed = {f["file"] for f in man["files"]}
    on_disk = {str(p.relative_to(out)) for p in out.rglob("*.glb")}
    assert on_disk and on_disk <= listed
    for cat, total in man["totals"]["triangles"].items():
        assert total == sum(f["triangles"] for f in _files(man, cat))
    names = {f["file"] for f in _files(man, "buildings")}
    assert names == {"Buildings/SM_Bld_X00_Y00.glb", "Buildings/SM_Bld_Xm01_Y00.glb", "Buildings/SM_Bld_X01_Y01.glb"}
    for f in man["files"]:
        if f["file"].endswith(".glb"):
            assert f["origin_unreal_cm"] == eu.local_to_unreal_cm(*f["origin_local_m"])


def test_material_slots(synth):
    _, out, man = synth
    mats = set()
    for f in _files(man, "buildings"):
        mats |= set(f["triangles_by_material"])
    assert mats == {"M_PH_Facade_Plaster", "M_PH_Facade_Sandstone", "M_PH_Facade_Industrial", "M_PH_Roof",
                    "M_PH_Canopy"}
    road_mats = set()
    for f in _files(man, "roads"):
        road_mats |= set(f["triangles_by_material"])
    assert {"M_PH_Asphalt", "M_PH_Cobble", "M_PH_BridgeDeck"} <= road_mats


def _solid(world):
    """(aussen, [loecher]) je Gebaeude, ohne Ueberdachung."""
    return [(np.asarray(b["p"], float).reshape(-1, 2), [np.asarray(q, float).reshape(-1, 2) for q in b.get("q", [])])
            for b in world["buildings"] if b["k"] != 6]


def _inside_solid(pts, solids):
    res = np.zeros(len(pts), bool)
    for outer, holes in solids:
        m = eu.points_in_poly(pts, outer)
        for h in holes:
            m &= ~eu.points_in_poly(pts, h)
        res |= m
    return res


def test_walls_face_outwards_and_winding_matches_normals(synth):
    world, out, man = synth
    solids = _solid(world)
    checked = 0
    for f in _files(man, "buildings"):
        for mat, (pos, nrm, idx) in _glb_world(out, f).items():
            a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
            face = np.cross(b - a, c - a)
            assert np.all(np.sum(face * nrm[idx[:, 0]], axis=1) > 0), f"{mat}: Wicklung passt nicht zur Normale"
            if not mat.startswith("M_PH_Facade"):
                continue
            n = nrm[idx[:, 0]]
            assert np.allclose(n[:, 1], 0.0)
            cen = (a + b + c) / 3.0
            outside = cen[:, [0, 2]] + 0.05 * n[:, [0, 2]]
            inside = cen[:, [0, 2]] - 0.05 * n[:, [0, 2]]
            assert not _inside_solid(outside, solids).any()
            assert _inside_solid(inside, solids).all()
            checked += len(idx)
    assert checked > 0


def test_roof_inside_outline_not_in_courtyard_and_area_exact(synth):
    world, out, man = synth
    f = [f for f in _files(man, "buildings") if f["file"].endswith("X00_Y00.glb")][0]
    pos, nrm, idx = _glb_world(out, f)["M_PH_Roof"]
    assert np.allclose(nrm, [0, 1, 0])
    a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
    assert np.all(np.cross(b - a, c - a)[:, 1] > 0)          # gegen den Uhrzeigersinn von oben = nach oben sichtbar
    cen = ((a + b + c) / 3.0)[:, [0, 2]]
    assert _inside_solid(cen, _solid(world)).all()
    court = np.asarray(_square(65, 25, 10), float).reshape(-1, 2)
    assert not eu.points_in_poly(cen, court).any()
    # Dachflaechen: 20x20 + (40x40 - 10x10) + L-Form (30x10 + 20x10)
    area = 0.5 * np.abs(np.cross(b - a, c - a)[:, 1]).sum()
    assert area == pytest.approx(400 + 1500 + 500, abs=0.01)
    # Dachhoehen = Sockel + Hoehe
    assert set(np.round(pos[:, 1], 3)) == {292.0, 297.0, 294.0}


def test_roads_draped_and_bridge_on_deck(synth):
    world, out, man = synth
    t = eu.Terrain(world["terrain"])
    asphalt, deck = [], []
    for f in _files(man, "roads"):
        prims = _glb_world(out, f)
        if "M_PH_Asphalt" in prims:
            asphalt.append(prims["M_PH_Asphalt"][0])
    pos = np.concatenate(asphalt)
    on_bridge = np.abs(pos[:, 2] - 150.0) < 5.0
    lift = pos[~on_bridge, 1] - t.sample(pos[~on_bridge, 0], pos[~on_bridge, 2])
    assert np.all(lift > 0.049) and np.all(lift < 0.11)
    bx = pos[on_bridge]
    expect = np.interp(bx[:, 0], [0, 80, 160], [300.0, 301.0, 302.0]) + eu.ROAD_LIFT_M + 0.05   # primary: Rang 5
    assert np.allclose(bx[:, 1], expect, atol=1e-3)
    spl = json.loads((out / "roads_splines.json").read_text())["items"]
    br = [s for s in spl if s["bridge"]][0]
    assert br["points_cm"][1] == [8000.0, 15000.0, 30100.0] and br["width_cm"] == 900.0


def test_coordinates_match_geo_luref_to_unreal():
    e0, n0 = geo.world_origin_luref()
    lat, lon, h = 49.6000, 6.1340, 287.5
    e, n = geo.wgs84_to_luref(lat, lon)
    x, z = e - e0, -(n - n0)            # wie bake_web.local()
    p = geo.luref_to_unreal(e, n, h)
    assert eu.local_to_unreal_cm(x, h, z) == pytest.approx([p.x, p.y, p.z], abs=0.05)


def test_glb_vertices_land_inside_manifest_bounds_in_unreal_axes(synth):
    _, out, man = synth
    for f in man["files"]:
        if not f["file"].endswith(".glb"):
            continue
        lo, hi = np.asarray(f["bounds_unreal_cm"])
        for pos, _, _ in _glb_world(out, f).values():
            ue = np.stack([pos[:, 0], pos[:, 2], pos[:, 1]], 1) * 100.0   # glTF (x,y,z) m -> Unreal 100*(x,z,y)
            assert np.all(ue >= lo - 0.1) and np.all(ue <= hi + 0.1)


def test_tile_names():
    assert eu.tile_name(0, 0) == "X00_Y00"
    assert eu.tile_name(-8, 4) == "Xm08_Y04"
    assert "-" not in eu.tile_name(-1, -1)
    assert math.isclose(eu.Terrain({"x0": 0, "z0": 0, "step": 10, "cols": 2, "rows": 2, "dm": [0, 100, 0, 100]})
                        .sample(5.0, 5.0), 5.0)
