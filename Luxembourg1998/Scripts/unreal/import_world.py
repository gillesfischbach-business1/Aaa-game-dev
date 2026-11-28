"""LUX98 – Welt-Export in Unreal Engine 5.6 importieren.

=====================================================================================================
  STATUS: UNGETESTET – NOCH NIE IN UNREAL AUSGEFUEHRT (not yet run in Unreal).
  Geschrieben in einer Linux-Umgebung ohne Unreal Engine. API-Namen stammen aus der Dokumentation
  der Unreal-Python-API; jede Stelle ist abgesichert (hasattr/try) und schreibt ins Output Log,
  was sie tut oder warum sie etwas auslaesst. Erst nach einem echten Lauf auf Windows als geprueft fuehren.
=====================================================================================================

Benutzung (im Unreal Editor, Projekt Luxembourg1998 geoeffnet, Ziel-Level offen):
  1. Plugins "Python Editor Script Plugin" und "Editor Scripting Utilities" aktiv (stehen in der .uproject),
     glTF-Import ueber Interchange ist in UE 5.6 standardmaessig aktiv.
  2. Pfad zum Export-Ordner unten bei EXPORT_DIR eintragen ODER Umgebungsvariable LUX98_EXPORT setzen.
  3. Tools > Execute Python Script... > diese Datei waehlen.
  Das Skript:
    - legt Platzhalter-Materialien /Game/Materials/Placeholder/M_PH_* an (falls nicht vorhanden),
    - importiert alle .glb aus manifest.json nach /Game/Districts/Generated/<Kategorie>/ (ein Mesh je Datei),
    - setzt die Materialien nach Slot-Namen und Kollision "Complex as Simple" (Gebaeude, Wege, Mauern),
    - prueft die Mesh-Grenzen gegen das Manifest (findet Achsen-/Spiegelfehler des Importers),
    - setzt StaticMeshActors an die Kachel-Ursprungspositionen im offenen Level (Ordner Generated/...),
    - gibt die Werte fuer den Landscape-Import aus (der Landscape-Import bleibt ein Handgriff im Editor).
  Ein zweiter Lauf importiert neu (ueberschreibt) und setzt KEINE doppelten Actors (vorhandene mit gleichem
  Label werden uebersprungen).
"""
import json
import os

import unreal

EXPORT_DIR = os.environ.get("LUX98_EXPORT", r"C:\LUX98\unreal_export")   # <- hier anpassen
DEST_ROOT = "/Game/Districts/Generated"
MAT_DIR = "/Game/Materials/Placeholder"
CATEGORY_FOLDER = {"buildings": "Buildings", "roads": "Roads", "walls": "Walls", "water": "Water"}
BOUNDS_TOLERANCE_CM = 50.0

LOG = "[LUX98 import_world] "


def log(msg):
    unreal.log(LOG + str(msg))


def warn(msg):
    unreal.log_warning(LOG + str(msg))


def err(msg):
    unreal.log_error(LOG + str(msg))


def load_manifest():
    path = os.path.join(EXPORT_DIR, "manifest.json")
    if not os.path.isfile(path):
        err("manifest.json nicht gefunden: %s  (EXPORT_DIR oben anpassen)" % path)
        return None
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


# ------------------------------------------------------------------ Materialien
def ensure_placeholder_materials(manifest):
    """Legt fuer jeden Materialnamen ein einfaches Material mit Grundfarbe an. Gibt {Name: Material} zurueck."""
    colors = {
        "M_PH_Facade_Sandstone": (0.78, 0.70, 0.55), "M_PH_Facade_Plaster": (0.86, 0.84, 0.78),
        "M_PH_Facade_Industrial": (0.55, 0.55, 0.57), "M_PH_Roof": (0.30, 0.31, 0.34),
        "M_PH_Canopy": (0.60, 0.62, 0.64), "M_PH_Asphalt": (0.18, 0.18, 0.19), "M_PH_Cobble": (0.42, 0.40, 0.37),
        "M_PH_Path": (0.62, 0.58, 0.50), "M_PH_BridgeDeck": (0.55, 0.53, 0.50),
        "M_PH_Wall_Stone": (0.66, 0.60, 0.49), "M_PH_Water": (0.12, 0.22, 0.25),
    }
    eal = unreal.EditorAssetLibrary
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    mel = getattr(unreal, "MaterialEditingLibrary", None)
    result = {}
    for name in manifest.get("materials", list(colors)):
        path = "%s/%s" % (MAT_DIR, name)
        if eal.does_asset_exist(path):
            result[name] = eal.load_asset(path)
            continue
        try:
            mat = tools.create_asset(name, MAT_DIR, unreal.Material, unreal.MaterialFactoryNew())
        except Exception as e:  # noqa: BLE001
            warn("Material %s nicht angelegt: %s" % (name, e))
            continue
        if mat is None:
            warn("Material %s: create_asset lieferte None" % name)
            continue
        if mel is not None:
            try:
                rgb = colors.get(name, (0.7, 0.7, 0.7))
                node = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -300, 0)
                node.set_editor_property("constant", unreal.LinearColor(rgb[0], rgb[1], rgb[2], 1.0))
                mel.connect_material_property(node, "", unreal.MaterialProperty.MP_BASE_COLOR)
                rough = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -300, 200)
                rough.set_editor_property("r", 0.85)
                mel.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
                mel.recompile_material(mat)
            except Exception as e:  # noqa: BLE001
                warn("Material %s: Farbe nicht gesetzt (%s) – bleibt grau" % (name, e))
        else:
            warn("MaterialEditingLibrary fehlt (Plugin 'Editor Scripting Utilities'?) – Material bleibt grau")
        eal.save_loaded_asset(mat)
        log("Platzhalter-Material angelegt: %s" % path)
        result[name] = mat
    return result


# ------------------------------------------------------------------ Import
def make_task(src, dest_path, dest_name):
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", src)
    task.set_editor_property("destination_path", dest_path)
    task.set_editor_property("destination_name", dest_name)
    task.set_editor_property("automated", True)
    task.set_editor_property("replace_existing", True)
    task.set_editor_property("save", False)
    opts = make_interchange_options()
    if opts is not None:
        task.set_editor_property("options", opts)
    return task


_OPTS_WARNED = []


def _try_set(obj, prop, value):
    try:
        obj.set_editor_property(prop, value)
        return True
    except Exception:  # noqa: BLE001
        return False


def make_interchange_options():
    """Interchange-Pipeline: Meshes je Datei zusammenfassen, keine Materialien/Texturen aus der Datei erzeugen.
    Gibt None zurueck, wenn die Klassen fehlen – dann gelten die Standard-Einstellungen."""
    cls = getattr(unreal, "InterchangeGenericAssetsPipeline", None)
    if cls is None:
        if not _OPTS_WARNED:
            warn("InterchangeGenericAssetsPipeline nicht verfuegbar – Import mit Standard-Optionen")
            _OPTS_WARNED.append(1)
        return None
    try:
        pipe = cls()
        mesh = pipe.get_editor_property("mesh_pipeline")
        ok = [_try_set(mesh, "combine_static_meshes", True)]
        mats = pipe.get_editor_property("material_pipeline")
        mi = getattr(unreal, "InterchangeMaterialImportOption", None)
        if mi is not None and hasattr(mi, "DO_NOT_CREATE_MATERIALS"):
            ok.append(_try_set(mats, "material_import", mi.DO_NOT_CREATE_MATERIALS))
        ok.append(_try_set(mesh, "import_collision", False))      # Kollision setzen wir danach selbst
        if not all(ok) and not _OPTS_WARNED:
            warn("Nicht alle Interchange-Optionen setzbar: %s" % ok)
            _OPTS_WARNED.append(1)
        return pipe
    except Exception as e:  # noqa: BLE001
        if not _OPTS_WARNED:
            warn("Interchange-Optionen nicht setzbar (%s) – Standard-Optionen" % e)
            _OPTS_WARNED.append(1)
        return None


def find_static_mesh(task, dest_path, dest_name):
    eal = unreal.EditorAssetLibrary
    paths = list(task.get_editor_property("imported_object_paths") or [])
    for p in paths:
        obj = eal.load_asset(p)
        if isinstance(obj, unreal.StaticMesh):
            return obj
    for cand in ("%s/%s" % (dest_path, dest_name), "%s/%s/%s" % (dest_path, dest_name, dest_name)):
        if eal.does_asset_exist(cand):
            obj = eal.load_asset(cand)
            if isinstance(obj, unreal.StaticMesh):
                return obj
    for p in eal.list_assets(dest_path, recursive=True, include_folder=False):
        if dest_name in p:
            obj = eal.load_asset(p)
            if isinstance(obj, unreal.StaticMesh):
                return obj
    return None


def assign_materials(mesh, materials):
    try:
        slots = list(mesh.get_editor_property("static_materials"))
    except Exception as e:  # noqa: BLE001
        warn("%s: Material-Slots nicht lesbar (%s)" % (mesh.get_name(), e))
        return
    changed = 0
    for i, sm in enumerate(slots):
        slot = str(sm.get_editor_property("material_slot_name"))
        for name, mat in materials.items():
            if slot == name or slot.startswith(name):
                mesh.set_material(i, mat)
                changed += 1
                break
        else:
            warn("%s: Slot '%s' ohne passendes M_PH_-Material" % (mesh.get_name(), slot))
    log("%s: %d/%d Material-Slots gesetzt" % (mesh.get_name(), changed, len(slots)))


def set_complex_collision(mesh):
    """Kollision 'Use Complex Collision As Simple'. Mehrere API-Wege, weil sie je Version verschieden zugaenglich sind."""
    flag = getattr(getattr(unreal, "CollisionTraceFlag", None), "CTF_USE_COMPLEX_AS_SIMPLE", None)
    if flag is None:
        warn("CollisionTraceFlag nicht verfuegbar – Kollision bitte im Mesh-Editor setzen")
        return False
    try:
        body = mesh.get_editor_property("body_setup")
        if body is not None:
            body.set_editor_property("collision_trace_flag", flag)
            return True
    except Exception:  # noqa: BLE001
        pass
    sub = None
    if hasattr(unreal, "StaticMeshEditorSubsystem"):
        sub = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
    for target in (sub, getattr(unreal, "EditorStaticMeshLibrary", None)):
        if target is not None and hasattr(target, "set_collision_complexity"):
            try:
                target.set_collision_complexity(mesh, flag)
                return True
            except Exception:  # noqa: BLE001
                pass
    warn("%s: Kollision 'Complex as Simple' nicht setzbar – im Mesh-Editor unter Collision Complexity setzen"
         % mesh.get_name())
    return False


def check_bounds(mesh, entry):
    """Vergleicht die Mesh-Grenzen (lokal) + Ursprung mit bounds_unreal_cm aus dem Manifest."""
    try:
        box = mesh.get_bounding_box()
        mn, mx = box.min, box.max
    except Exception as e:  # noqa: BLE001
        warn("%s: Grenzen nicht lesbar (%s)" % (mesh.get_name(), e))
        return
    o = entry["origin_unreal_cm"]
    lo, hi = entry["bounds_unreal_cm"]
    got_lo = [mn.x + o[0], mn.y + o[1], mn.z + o[2]]
    got_hi = [mx.x + o[0], mx.y + o[1], mx.z + o[2]]
    diff = max(max(abs(a - b) for a, b in zip(got_lo, lo)), max(abs(a - b) for a, b in zip(got_hi, hi)))
    if diff > BOUNDS_TOLERANCE_CM:
        err("%s: Grenzen weichen um %.0f cm ab! erwartet %s..%s, bekommen %s..%s – Achsen des glTF-Imports "
            "pruefen (Y/Z vertauscht oder gespiegelt?)" % (mesh.get_name(), diff, lo, hi, got_lo, got_hi))
    else:
        log("%s: Grenzen passen (Abweichung %.1f cm)" % (mesh.get_name(), diff))


# ------------------------------------------------------------------ Actors
def actor_subsystem():
    if hasattr(unreal, "EditorActorSubsystem"):
        return unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    return None


def existing_labels():
    sub = actor_subsystem()
    actors = sub.get_all_level_actors() if sub else unreal.EditorLevelLibrary.get_all_level_actors()
    return {a.get_actor_label() for a in actors}


def spawn(mesh, entry, labels):
    label = entry["asset_name"]
    if label in labels:
        log("Actor %s existiert schon – uebersprungen" % label)
        return None
    o = entry["origin_unreal_cm"]
    loc = unreal.Vector(o[0], o[1], o[2])
    rot = unreal.Rotator(0.0, 0.0, 0.0)
    sub = actor_subsystem()
    if sub is not None:
        actor = sub.spawn_actor_from_object(mesh, loc, rot)
    else:
        actor = unreal.EditorLevelLibrary.spawn_actor_from_object(mesh, loc, rot)
    if actor is None:
        warn("Actor fuer %s nicht gesetzt" % label)
        return None
    actor.set_actor_label(label)
    try:
        actor.set_folder_path("Generated/%s" % CATEGORY_FOLDER.get(entry["category"], "Misc"))
    except Exception:  # noqa: BLE001
        pass
    try:
        actor.set_mobility(unreal.ComponentMobility.STATIC)
    except Exception:  # noqa: BLE001
        pass
    return actor


# ------------------------------------------------------------------ Landscape-Hinweise
def print_landscape_instructions():
    path = os.path.join(EXPORT_DIR, "terrain_import.json")
    if not os.path.isfile(path):
        warn("terrain_import.json fehlt")
        return
    with open(path, "r", encoding="utf-8") as f:
        t = json.load(f)
    L = t["landscape"]
    lines = [
        "==== Landscape von Hand importieren (Landscape Mode > Manage > Import from File) ====",
        "Heightmap File      : %s" % os.path.join(EXPORT_DIR, t["heightmap_png"]),
        "Section Size        : %d x %d Quads" % (L["quads_per_section"], L["quads_per_section"]),
        "Sections/Component  : %s" % L["sections_per_component"],
        "Number of Components: %d x %d" % tuple(L["number_of_components"]),
        "Overall Resolution  : %d x %d" % tuple(L["overall_resolution"]),
        "Location (cm)       : X=%.1f  Y=%.1f  Z=%.1f" % tuple(L["location_cm"]),
        "Rotation            : 0, 0, 0",
        "Scale               : X=%.1f  Y=%.1f  Z=%.1f" % tuple(L["scale"]),
        "Formel              : %s" % t["height_formula"],
        "Danach: Landscape-Material zuweisen (spaeter), Gebaeude stehen 0,5 m im Boden (gewollt, keine Spalten).",
    ]
    for ln in lines:
        log(ln)


# ------------------------------------------------------------------ Ablauf
def main():
    log("START – Skript ist UNGETESTET; bitte Output Log pruefen und Ergebnis melden.")
    manifest = load_manifest()
    if manifest is None:
        return
    materials = ensure_placeholder_materials(manifest)
    entries = [f for f in manifest["files"] if f["file"].endswith(".glb")]
    log("%d Mesh-Dateien im Manifest" % len(entries))
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    labels = existing_labels()
    done = failed = 0
    with unreal.ScopedSlowTask(len(entries), "LUX98: Welt importieren") as slow:
        slow.make_dialog(True)
        for entry in entries:
            if slow.should_cancel():
                warn("Abgebrochen vom Nutzer")
                break
            slow.enter_progress_frame(1, entry["file"])
            src = os.path.join(EXPORT_DIR, entry["file"].replace("/", os.sep))
            dest = "%s/%s" % (DEST_ROOT, CATEGORY_FOLDER.get(entry["category"], "Misc"))
            task = make_task(src, dest, entry["asset_name"])
            try:
                tools.import_asset_tasks([task])
            except Exception as e:  # noqa: BLE001
                err("%s: Import fehlgeschlagen (%s)" % (entry["file"], e))
                failed += 1
                continue
            mesh = find_static_mesh(task, dest, entry["asset_name"])
            if mesh is None:
                err("%s: kein StaticMesh nach dem Import gefunden" % entry["file"])
                failed += 1
                continue
            assign_materials(mesh, materials)
            if entry.get("collision") == "complex_as_simple":
                set_complex_collision(mesh)
            check_bounds(mesh, entry)
            unreal.EditorAssetLibrary.save_loaded_asset(mesh)
            spawn(mesh, entry, labels)
            done += 1
    log("FERTIG: %d importiert, %d Fehler. Level speichern nicht vergessen (Ctrl+S)." % (done, failed))
    print_landscape_instructions()


main()
