# Lichter der Reise · melonJS-Fassung (3D)

Dieselbe Geschichte wie die WebGPU-Fassung (4 Kapitel, Fotoplätze, Lackierungen, Zeitfahrten), aber als verspieltes 3D-Spiel im Spielzeug-Look (Kamera hinter dem Auto), gebaut mit der Engine [melonJS](https://melonjs.org) (Version 20.21, aus dem hochgeladenen Paket `melonJS-game-dev-gfish-master.zip`).

**Spielen:** `index.html` in diesem Ordner öffnen, am PC am besten mit `Lichter der Reise starten (melonJS).bat` im Ordner darüber. Auf GitHub Pages liegt die Seite unter `.../games/lichter-der-reise/melon/`.

melonJS wählt selbst die beste Grafik: WebGPU, sonst WebGL 2. Für 3D braucht der Browser eine dieser beiden; ohne sie startet von selbst die flache Ansicht von oben. Die flache Ansicht lässt sich auch mit `index.html?2d` öffnen (Link auf dem Titelbild). Zum Testen: `index.html?webgl` erzwingt WebGL 2.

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
- `src/geo3d.js` baut aus denselben Weltdaten echte 3D-Modelle (`Mesh`): Straßen, Häuser mit Satteldächern und Fenstern, Bäume, Hochöfen, Kathedrale, Lichtturm, UFO, Windräder, Kühe, Wolken, Hügel am Horizont, die Autos als Holzspielzeug. Alles aus einfachen Formen, ohne Modelldateien. Die Welt ist in Streifen von 320 m geteilt, damit melonJS nur zeichnet, was die Kamera sieht.
- `src/view3d.js` die 3D-Szene: `Camera3d` fährt hinter dem Auto her (beim Erzählen schaut sie von der Seite, im Finale auf den Lichtturm), `Light3d` für Sonne, Mond, Scheinwerfer und Laternen, Nebel, Himmel mit Sternen, Comic-Schattierung (`toonBands`) und dunkle Umrisse (`outlineWidth`), eigene Partikel (Funkeln, Konfetti, Flammen). Die Spiellogik ist dieselbe wie in 2D: nur Kamera, Licht und Effekte werden ausgetauscht.
