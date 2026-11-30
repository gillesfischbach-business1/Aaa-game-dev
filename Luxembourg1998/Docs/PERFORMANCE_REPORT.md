# Leistungsbericht

## Browser-Fassung / Windows-Anwendung (Three.js) – echte Messungen

**Geraet:** Notebook, Intel Core i5-4200U (2 Kerne / 4 Threads, 1,6 GHz), 7,9 GB RAM, Windows 10,
GeForce GT 750M (Kepler) + Intel HD Graphics 4400, 1366x768.
**Verfahren:** `Web/tests/e2e/gpu-bench.mjs` – Edge ueber Playwright, Startszene Gare (Mission 01), 10 s,
ohne Vsync-Grenze (`--disable-gpu-vsync --disable-frame-rate-limit`), Werte = Bilder/s im Mittel.
Streuung zwischen Laeufen deutlich (Verkehr und Fussgaenger stehen jedes Mal anders: 61–722 Zeichenaufrufe).

### Befund 28.11.2026
Die Spiellogik braucht 0,2–0,4 ms je Bild. Fast die ganze Bildzeit (12–16 ms) verbrauchte der **Prozessor fuer
~700 Zeichenaufrufe**; Menschen und Autos bestanden aus 781 Einzelteilen (Mensch 12, Auto 23), aber nur 34 000 Dreiecken.
Die Stadt war ein einziges Mesh mit 702 000 Dreiecken (immer ganz gezeichnet, auch fuer die Schatten).

### Massnahmen
1. Gebaeude in 250-m-Kacheln (eigene Begrenzung je Kachel -> Sichtbarkeits- und Schattenpruefung greift).
2. Teile, die sich gemeinsam bewegen, zu einem Teil verschmolzen (`bake` in `models.ts`): Mensch 12 -> 5, Auto 23 -> 10;
   gemeinsame Materialien fuer alle Figuren und Autos.

### Ergebnis (Bilder/s, ohne Vsync)
| Chip | Stufe | vorher | nachher |
|---|---|---|---|
| GeForce GT 750M | niedrig | 73–85 | 92 |
| GeForce GT 750M | mittel | 60–63 | 146 |
| GeForce GT 750M | hoch | 61–72 | 91 |
| Intel HD 4400 | niedrig | 53–57 | 126 |
| Intel HD 4400 | mittel | 32–36 | 58 |

**Windows-Anwendung** (`LUX98.exe`, Electron 33): waehlt selbst die GT 750M und Stufe „hoch“, 88 B/s, p95 18 ms,
566 MB Arbeitsspeicher (alle Prozesse), Spielstand uebersteht Neustart.

**Beobachtung:** In 2 von etwa 12 Messlaeufen ohne Vsync ist der Testbrowser abgestuerzt (Seite geschlossen). Mit Vsync
nicht beobachtet. Ursache offen (Kepler-Treiber? Playwright?) – im Dauerlauf-Test (Stufe 4) gezielt pruefen.

## Unreal-Fassung
Noch keine Messungen (kein Unreal-Build; auf diesem PC nicht moeglich, siehe `PC_FASSUNG_PLAN.md`).

### Zielprofile (Ziele, keine Messergebnisse)
| Profil | Aufloesung | Ziel |
|---|---|---|
| Medium | 1080p | 60 FPS |
| High | 1440p | 60 FPS |
| Ultra | 4K (Upscaling, optional Hardware-Raytracing) | 60 FPS auf starker Hardware |

Messverfahren (geplant): feste Kamerafahrten durch Gare, Grund, Kirchberg; `stat unit`, `stat gpu`, Unreal Insights.
