# PC-Fassung – Umsetzungsweg (Beschluss 28.11.2026)

## Befragung
Acht Fachrollen haben unabhaengig voneinander (nur lesend) die Optionen bewertet: Technical Director,
Unreal-Spezialist, Leistungs-Analyst, Creative Director, Art Director, Game Designer, Producer, QA-Leitung.
Grundlage: Projektdokumente und der einzige verfuegbare PC (Notebook, i5-4200U 2 Kerne, 7,9 GB RAM,
GeForce GT 750M Kepler FL 11_0 ohne SM6 + Intel HD 4400, 1366x768).

| Option | Ergebnis |
|---|---|
| A Unreal 5.6 auf diesem PC | **verworfen (8/8)**: `DefaultEngine.ini` verlangt SM6 – das Spiel startet auf der GT 750M nicht; Editor/Shader-Kompilierung mit 8 GB / 2 Kernen nicht nutzbar |
| B Unreal auf gemietetem Cloud-Rechner | **spaeter, nur mit Geldfreigabe**: einziger Weg zu Fotorealismus, aber auf dem PC des Nutzers nie spielbar |
| C Browser-Fassung als Windows-Anwendung ausbauen | **zuerst (8/8)**: einzige Fassung, die nachweislich laeuft (Kapitel 1, 55–60 B/s auf GT 750M) |
| D andere Engine (Godot) | **verworfen**: Spielschicht (~3 900 Zeilen) neu, alle Browser-Tests wertlos |
| E Reihenfolge | **beschlossen: C jetzt, B spaeter getrennt** |

Einhellige Einschaetzung: Die Vision ("im Luxemburg von 1998 leben") haengt an Inhalt, Alltag und Atmosphaere,
nicht an Fotorealismus. Fotorealismus erreicht auf diesem PC keine Engine.

## Plan
### Stufe 1 – technisches Fundament (jetzt, autonom)
1. **erledigt** Messung: Bildzeit ohne Vsync-Grenze, Zeichenaufrufe und Dreiecke (`tests/e2e/gpu-bench.mjs`).
2. **erledigt** Leistung: Gebaeude in 250-m-Kacheln; Menschen/Autos zu wenigen Teilen verschmolzen
   (Engpass waren ~700 Zeichenaufrufe auf dem Zweikern-Prozessor). GT 750M „hoch“ 61–72 -> 91 B/s,
   Intel HD 4400 „mittel“ 32–36 -> 58 B/s (`PERFORMANCE_REPORT.md`).
   Offen: einseitige Fassaden (OSM-Umlaufsinn erst sichtbar pruefen).
3. **erledigt** Windows-Anwendung mit **Electron 33** (`Web/desktop/`, `npm run desktop:pack` ->
   `release/LUX98-win32-x64/LUX98.exe`): nimmt die GT 750M selbst, Vollbild/F11, offline, Spielstaende ueberstehen
   Neustart (localStorage im Anwendungsordner). Offen: Installer, Symbol, Spielstaende als einzelne Dateien.
4. offen: Unreal-Huellen – bekannte Maengel vorab beheben (fehlendes Include, Startgeld, SM5-Rueckfall) – ohne Build.

### Stufe 2 – PC-Spielgefuehl
Speicherplaetze (3 + Autosave), Optionsmenue (Grafik, Maus, Lautstaerke, Sprachen, Spieltempo),
Gamepad vollstaendig inkl. Menues, Tasten umbelegbar. `game.ts` schrittweise aufteilen.

### Stufe 3 – Look „Erinnerung an 1998“
Art Bible (Farbfilm-Stimmung, drei Bautypen, Strassenmoebel 1998, Budgets), Musterabschnitt Bahnhofsvorplatz
mit CC0-Materialien (Poly Haven, ambientCG), Ladenzonen, Mansarddaecher, Nachtfenster, CC0-Figuren
(Quaternius) mit Detailstufen. Wahrzeichen Gare, Pont Adolphe, Place d'Armes mit belegten Quellen.

### Stufe 4 – Pruefung
Smoke-Test aufteilen, Browser-Tests in CI, Durchspieltest ohne Teleport, Dauerlauf 2 h.
**Abnahme (Vorschlag):** Start per Doppelklick ohne Internet, spielbar in <= 30 s; GT 750M „mittel“ >= 50 B/s,
Intel HD 4400 „niedrig“ >= 45 B/s auf fester Kamerafahrt; <= 3 GB Speicher nach 2 h; M01–M08 von Hand durchgespielt.

### Stufe 5 – Kapitel 2 (Inhalt)
Karrieren (Taxi, Kurier), Nebenmissionen, Wohnung innen, Tankstelle. M04 erst mit belegten Fouer-Terminen.

### Spaeter – Option B
Cloud-Kompilierlauf der Unreal-Huellen (Rechner ohne GPU reicht fuer Build + `-nullrhi`-Tests), erst nach Geldfreigabe.

## Offene Entscheidungen des Nutzers
- **Stil:** Farbfilm-Realismus 1998 (Empfehlung) – oder moeglichst nah an Foto – oder deutlich stilisiert.
- **Lizenzen:** nur CC0 (Empfehlung) oder auch CC-BY/Mixamo.
- **Geld:** Obergrenze fuer Option B (Cloud), erst wenn faellig.
- **Inhalt:** Darf das freie Spiel nach Silvester ins Jahr 1999? Kapitel 2 eher Breite (Karrieren) oder Tiefe (Folgen)?
