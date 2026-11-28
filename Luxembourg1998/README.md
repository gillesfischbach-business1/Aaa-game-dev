# LUXEMBOURG 1998 – Echoes of a City (Codename LUX98)

> A city before the digital age. A life before everything changed. Luxembourg, 1998.

Fotorealistisches Open-World-Spiel fuer Windows-PC auf Unreal Engine 5. Schauplatz: Luxemburg-Stadt im Jahr 1998.

**Stand:** Phase 0 abgeschlossen, Phase 1 (spielbare Grundlage) begonnen. Siehe `Docs/PROGRESS.md`.

## Jetzt spielbar: Browser-Fassung
Ordner `Web/` – Three.js, gleiche Spiellogik, Stadtausschnitt Gare bis Oberstadt aus echten Karten- und Hoehendaten.
Details: `Web/README.md`.

## Was hier schon funktioniert (ohne Unreal pruefbar)

| Teil | Ort | Geprueft |
|---|---|---|
| Kalender 1998, Spieluhr (12 min = 1 h), Sommerzeit | `Source/.../Core/LuxCore/Calendar1998.*` | 148 C++-Pruefungen (GCC + Clang) |
| Sonnenstand fuer Luxemburg | `SolarModel.*` | gegen Referenz-Sonnenzeiten |
| Geld in LUF (Bargeld, Konto, Dispo) | `Economy.*` | ja |
| Missionen mit alternativen Loesungswegen, Checkpoints | `MissionSystem.*` | ja |
| Telefonbuch, Telefonnetz, Anrufbeantworter, Telefonzelle | `Communication.*` | ja |
| Spielstaende mit Version, Pruefsumme, Sicherungskopie | `SaveFormat.*` | ja |
| Anachronismus-Pruefung zur Laufzeit | `HistoricalRules.*` | ja |
| Dialogsystem (Graph, Auswahl, Bedingungen, 4 Sprachen) | `Dialogue.*` | ja |
| Notizbuch (Adressen, Nummern, Termine, Hinweise) | `Notebook.*` | ja |
| Pruefer fuer alle Daten (Anachronismen, Missionen, Dialoge) | `Scripts/lux98/validate_history.py` | 17 Python-Tests |
| Koordinaten WGS84 / LUREF (EPSG:2169) / Unreal | `Scripts/lux98/geo.py` | ja |
| Welt-Export fuer Unreal (Hoehenbild, Gebaeude/Wege als glTF) | `Scripts/lux98/export_unreal.py` | 10 Python-Tests; Unreal-Import ungetestet |

## Was geschrieben, aber noch NICHT kompiliert ist
Die Unreal-Klassen (Spielfigur, Fahrzeug, Spieluhr-Subsystem, Missionen, Spielstaende). Sie brauchen einen
Windows-PC mit Unreal Engine. Bis dahin gelten sie als ungeprueft.

## Pruefen (Linux/macOS/Windows mit Git-Bash)
```bash
pip install pyproj pytest
Scripts/run_checks.sh
```

## Unreal-Build (Windows)
Voraussetzungen (kostenlos): Epic Games Launcher + **Unreal Engine 5.6**, **Visual Studio 2022** mit
"Desktop development with C++" und "Game development with C++", Windows 10/11 SDK, Git + Git LFS.
1. Rechtsklick auf `Luxembourg1998.uproject` -> "Generate Visual Studio project files".
2. `Luxembourg1998.sln` oeffnen, Konfiguration "Development Editor", Build.
3. Projekt im Editor oeffnen. Erste Testkarte: siehe `Docs/NEXT_ACTION.md`.

## Welt nach Unreal bringen
Die Stadt (Gelaende, Gebaeude, Strassen, Mauern, Wasser) wird hier ohne Unreal als Dateien erzeugt und dann auf dem
Windows-PC in Unreal geladen. **Stand:** Export und Pruefungen laufen hier; der Import in Unreal ist geschrieben, aber
**noch nie in Unreal ausprobiert**. Die Geometrie ist die von heute (OpenStreetMap), bekannte Nach-1998-Bauten sind
entfernt, der Rest ist NICHT historisch geprueft. Daecher sind flach, Farben sind Platzhalter (`M_PH_*`).

1. **Export erzeugen** (hier oder auf dem PC mit Python 3 + `pip install numpy pillow pyproj mapbox_earcut`):
   ```bash
   cd Scripts
   python3 -m lux98.export_unreal ../Web/src/data/world.json ../unreal_export
   ```
   Am Ende steht "Nachpruefung aller GLB-Dateien: OK". Der Ordner `unreal_export/` (ca. 37 MB) wird nicht ins Git
   uebernommen.
2. **Ordner auf den PC kopieren**, z. B. nach `C:\LUX98\unreal_export`.
3. **In Unreal: Plugins pruefen** (Edit > Plugins): "Python Editor Script Plugin" und "Editor Scripting Utilities"
   muessen an sein (sind in der Projektdatei eingetragen); der glTF-Import ("Interchange") ist in UE 5.6 Standard.
4. **Gelaende anlegen:** neues leeres Level oeffnen, Landscape-Modus > Manage > *Import from File*,
   `Terrain/heightmap.png` waehlen und die Werte aus `terrain_import.json` eintragen. Fuer den heutigen Export:

   | Feld | Wert |
   |---|---|
   | Section Size | 63 x 63 Quads |
   | Sections Per Component | 2 x 2 |
   | Number of Components | 21 x 15 |
   | Overall Resolution | 2647 x 1891 (1 Pixel = 1 m) |
   | Location | X = -188000, Y = -20800, Z = 28316.8 |
   | Rotation | 0, 0, 0 |
   | Scale | X = 100, Y = 100, Z = 15.3 |

   (Bei neuem Export immer die Werte aus der neuen `terrain_import.json` nehmen.)
5. **Gebaeude & Co. laden:** in `Scripts/unreal/import_world.py` oben `EXPORT_DIR` auf den Ordner aus Schritt 2
   setzen, dann *Tools > Execute Python Script...* und die Datei waehlen. Das Skript legt die Platzhalter-Materialien an,
   importiert alle Kacheln nach `/Game/Districts/Generated/...`, setzt die Kollision und stellt alles an die richtige
   Stelle. Im *Output Log* steht, was passiert ist – Fehlermeldungen bitte an Claude weitergeben.
6. Level speichern (Strg+S).

Koordinaten: Unreal X = Osten, Y = Sueden, Z = Hoehe ueber dem Meer in cm; Nullpunkt bei der Place d'Armes
(wie `Scripts/lux98/geo.py`). Details zu jeder Datei: `manifest.json` im Export-Ordner.

## Ordner
`Source/` Code · `Content/` Unreal-Assets (Git LFS) · `Data/` Recherche- und Spieldaten (CSV/JSON) ·
`Scripts/` Werkzeuge · `Tests/` Tests · `Docs/` Planung und Berichte.
