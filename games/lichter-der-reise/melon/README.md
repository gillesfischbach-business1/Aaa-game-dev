# Lichter der Reise · 2D-Fassung mit melonJS

Dieselbe Geschichte wie die WebGPU-Fassung (4 Kapitel, Fotoplätze, Lackierungen, Zeitfahrten), aber als verspieltes 2D-Spiel von oben, gebaut mit der Engine [melonJS](https://melonjs.org) (Version 20.21, aus dem hochgeladenen Paket `melonJS-game-dev-gfish-master.zip`).

**Spielen:** `index.html` in diesem Ordner öffnen, am PC am besten mit `Lichter der Reise 2D starten (melonJS).bat` im Ordner darüber. Auf GitHub Pages liegt die Seite unter `.../games/lichter-der-reise/melon/`.

melonJS wählt selbst die beste Grafik: WebGPU, sonst WebGL 2, sonst Canvas. Zum Testen lässt sich das erzwingen: `index.html?webgl` oder `index.html?canvas`.

## Steuerung
W A S D / Pfeiltasten fahren · Umschalt driften (lange Drifts bringen Funken) · Leertaste Lichtstoß (5 Funken) · C Auto wechseln (anhalten, in der Nähe des anderen Autos) · K Karte · P Pause · L Lackierung · M Ton · Enter Gespräch weiter. Am Handy Tasten am Rand, Gamepad geht auch.

## Aufbau
`python3 build.py` baut alles zu einer einzigen `index.html` (läuft per Doppelklick und auf GitHub Pages).
- `../src/story.js` die Geschichte, **unverändert** aus der 3D-Fassung übernommen (Texte, Entscheidungen, Missionen, Sprüche).
- `vendor/melonjs.min.js` die Engine, aus dem Quellcode im Zip gebaut (MIT-Lizenz, siehe `vendor/melonjs-LICENSE.md`).
- `src/world2d.js` die Karte: Belval, Tal mit Fluss und Brücken, Altstadt, Kirchberg, Park, A-Route der Lichter mit Grenze, Eindhoven mit Kanal, Glutplatz, Lichtturm und UFO. Dazu Wegsuche für die Pünktchen-Spur.
- `src/draw2d.js` Zeichnen mit der melonJS-Zeichen-API: Häuser klappen leicht auf (2,5D), Bäume wiegen sich, Windräder drehen sich, Kühe, Tauben, Marktschirme.
- `src/game2d.js` Fahren, Kollisionen, Verkehr, Funken mit Melodie-Kette, Glutplatz, Kamera, Tag und Nacht mit `Light2d`.
- `src/fx2d.js` Partikel (`ParticleEmitter`: Funkeln, Konfetti, Staub, Flammen) und Klänge (`audio.tone` / `audio.noise`, ohne Sounddateien), Musik aus `../assets/music`.
- `src/ui2d.js`, `src/body.html`, `src/style.css` Gespräche, Sprechblasen, Comic-Wörter, Karte, Menüs, Touch-Tasten.
- `src/extras2d.js` Fotoplätze, Lackierungen, Zeitfahrten, Lernen beim Fahren.
