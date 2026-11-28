# LUX98 Web – spielbare Browser-Fassung

Parallel zum Unreal-Projekt: dieselbe Spiellogik (Kalender, Uhr, Sonne, LUF, Missionen, Telefon, Spielstände),
als TypeScript-Port des C++-Kerns mit denselben Prüfungen (C++-Kern derzeit 148), gerendert mit Three.js.

**Spielwelt:** Hollerich / Rond-Point Merl → Gare → Avenue de la Liberté → Pétrusse-Tal → Pont Adolphe / Viaduc → Ville Haute (2,6 × 1,8 km),
erzeugt aus OpenStreetMap + EU-DEM 25 m durch `Scripts/lux98/bake_web.py`. Bekannte Nach-1998-Elemente
(Luxtram, heutige Baustellen, Radweg-Passerelle unter dem Pont Adolphe, Wege des Neubaus Royal-Hamilius und weitere
Anlagen aus einer Namensliste in `bake_web.py`) sind entfernt; alles andere zeigt die heutige Geometrie und ist
historisch noch nicht geprüft (z. B. Pétrusse-Bett, Cité judiciaire, später abgerissene Bauten von 1998).

**Inhalt:** Mission 01 „Zeréck an d’Stad“ (Telefonzelle → Madame Weis → Onkels Wagen → Jang auf der Place d’Armes),
Mission 02 „Eng lescht Chance“ (Anrufbeantworter → Garage Muller in Hollerich, rechtzeitig → ehrlich reparieren mit
Teilen von Wagner oder Abkürzung → Werkbank → Probefahrt an Pylonen vorbei → Lohn, Ruf, Folgen),
Mission 03 „D’Nummer an der Zeitung“ (Kiosk → Kleinanzeige → Anruf 18–20 Uhr → Treffen im Pétrusse-Tal →
richtige von drei Türen finden), Mission 05 „Déi verluer Diskett“ (begehbares Cybercafé, fiktives Offline-Internet
mit Forum, E-Mail, Chat, Gästebuch; drei Lösungswege), Mission 06 „Eng Nuecht am Gronn“ (abends im Grund, drei
Ausgänge mit Folgen), Mission 07 „D’Stad am Wandel“ (analoge Kamera mit Sucher, Kontaktbogen, eigene Reportage
in der Zeitung), Mission 08 „Millennium“ (Zeitsprung in den Dezember, Winter, Silvester mit Feuerwerk, Abspann
mit Epilog aus allen Entscheidungen – Ende des ersten Kapitels), Fotoaufträge, Autoradio mit drei fiktiven Sendern (live erzeugte Musik), Arbeit als Mechaniker (Schichten Mo–Fr), Zuhause (Anrufbeantworter, Telefon,
Schlafen), Touch-Steuerung für Handy/Tablet,
Fußgänger, Verkehr, echter Sonnenstand, Tag/Nacht, Regen mit nassen Straßen, Fahrphysik mit Hangabtrieb, Schaden
und Verbrauch, Notizbuch mit handgezeichnetem Stadtplan, Telefonbuch, Zeitansage, Speichern/Laden.

## Befehle
```bash
npm install
npm run dev            # Entwicklungsserver
npm test               # Kern-Tests (Vitest)
npm run build          # Typprüfung + Build nach dist/
npm run build:single   # alles in eine HTML-Datei (dist-single/)
npx vite preview --port 4173 &
node tests/e2e/smoke.mjs http://localhost:4173/ ./shots   # Browser-Test: M01–M03, Arbeit, Speichern (80 Pruefungen, ca. 12 Minuten)
node tests/e2e/touch.mjs http://localhost:4173/ ./shots   # Handy-Test (Touch, 390x844)
node tests/e2e/m08.mjs http://localhost:4173/ ./shots     # Mission 08 mit vorbereitetem Spielstand (2 Verlaeufe)
```
Welt neu erzeugen: `python3 -m lux98.bake_web OSM_ORDNER DEM.json ../Web/src/data/world.json` (aus `Scripts/`),
Höhen laden: `python3 -m lux98.fetch_dem 49.5975 6.1220 49.6135 6.1400 25 DEM.json`.

## Grafikstufen und Grafikkarte
Drei Stufen: **niedrig**, **mittel**, **hoch** (Startbildschirm → Grafik, oder Link `?quality=low|mid|high`).
„Automatisch“ wählt nach dem Grafikchip (`src/game/quality.ts`, Tests in `tests/quality.test.ts`).

Gemessen auf einem Notebook mit Intel HD 4400 + GeForce GT 750M, 1366×768, Edge (`tests/e2e/gpu-bench.mjs`):

| Chip | niedrig | mittel | hoch | automatisch |
|---|---|---|---|---|
| Intel HD 4400 | 50 B/s | 27 B/s | 25 B/s | niedrig |
| GeForce GT 750M | 60 B/s | 55 B/s | 56 B/s | hoch |

Notebooks mit zwei Grafikchips starten den Browser oft auf dem schwachen Intel-Chip.
**Abhilfe:** `npm run build:single` und dann **„LUX98 starten (Grafikkarte).bat“** doppelklicken (Edge mit der starken
Grafikkarte, Vollbild, eigenes Profil – `Alt+F4` beendet). Dauerhaft: Windows-Einstellungen → System → Anzeige →
Grafikeinstellungen → Microsoft Edge → „Hohe Leistung“.

## Grenzen (ehrlich)
- Grafik bewusst einfach (Quader-Figuren, prozedurale Fassaden); kein Fotorealismus.
- Bildrate in der Cloud (Software-Rendering, ~4 FPS) ist nicht aussagekräftig; auf echten Geräten nicht gemessen.
- Luxemburgische Dialoge von Muttersprachlern prüfen lassen.

Missionsdefinitionen (Ziele, Lösungswege, Fehlschlaggründe) liest das Spiel aus `../Data/Missions/missions_main.json` –
dieselbe Datei wie das Unreal-Projekt; Texte und Ablauf stehen in `src/game/missions/`.
