# Lichter der Reise

An open-world WebGPU driving game (German) built from a couple's travel photos. Drive freely through a fictional Luxembourg (Belval blast furnaces, the old town above a valley with stone bridges, a glass-tower district) and a fictional Eindhoven (canal, brick rows, factory lofts, the GLOW "Glutplatz" and the Lichtturm), connected by the motorway "A-Route der Lichter".

Léo and Mira can drive their old white van **Fidèle** (EJ 391 YJ) or Valère's green hypercar **Smaragd** (VH 3107) and swap whenever they stop. Story missions bring the photos into the game as story cards; the ending choice decides whether the Lichtturm lights up.

**Play:** https://gillesfischbach-business1.github.io/Aaa-game-dev/games/lichter-der-reise/ (once GitHub Pages is enabled for this repository: Settings → Pages → Deploy from a branch).

**melonJS version (3D):** the same story as a playful toy-style 3D game in [`melon/`](melon/README.md), built with the melonJS engine (Camera3d, meshes, 3D lights, fog). It runs on WebGPU or WebGL 2, so it also works on older graphics cards; a flat top-down view is available with `melon/index.html?2d` (and starts by itself if the browser has no 3D graphics). On the PC: `Lichter der Reise starten (melonJS).bat`.

Runs in current Chrome/Edge (desktop and Android) and Safari 26+ (macOS, iOS, iPadOS).

## Controls
W A S D / arrow keys drive · Space Lichtstoß (boost, costs 5 sparks) · C swap car (when stopped) · K map · P pause · M sound · touch buttons on phones · gamepad.

**Fotomodus (photo mode):** F (or Pause → Fotomodus) stops the world. Drag or arrow keys turn the camera, mouse wheel or Q/E zoom, T switches the look (natural, warm, cool, film, black and white), the slider sets the time of day, Space saves a PNG, F or Esc drives on.

## Structure
`src/` is bundled by `python3 build.py` into one `index.html`.
- `renderer.js` WebGPU: sun/moon shadow map (plus a far shadow map for the distance), HDR forward pass with 4× MSAA, glass pass, bloom, ACES tonemapping, adaptive resolution.
- Light effects (Optionen → Grafik → Lichteffekte, set by the quality preset): *Normal* (Mittel, Handy) adds sun shafts, eye adaptation, a colour grade per time of day and sharpening; *Hoch* adds screen-space ambient occlusion, soft round shadow edges, distant shadows and depth of field in film moments; *Ultra* adds contact-hardening shadows. Every car gets a soft contact shadow on every level.
- `shaders.js` WGSL materials: GGX lighting with clearcoat, procedural facades, pavers, wet asphalt, water, car paint, rust, foliage, grass. Sky: two mountain ranges on the horizon, moon with halo, Milky Way, cirrus streaks.
- `openworld.js` map generation (street grids, districts, landmarks, valley, canal, motorway), colliders, road graph.
- `nature.js` small roadside detail: grass tufts that sway, wild flowers, bushes, reeds, delineator posts, field fences. Tagged with a detail level (Grafik → Natur und Details), drawn only near the camera, never casting shadows.
- `moments.js` Stille Momente (five quiet viewpoints with a slow camera and a short talk), string lights that stay in each finished chapter's district, fireflies at night and flocks of birds by day.
- `drive.js` vehicle physics, collisions, traffic, GPS routing. `game.js` time of day, missions, camera, HUD, minimap.
- `cars.js` / `meshes.js` procedural models of both cars and the characters. `story.js` dialogue and missions.
- `assets/` the photos used for story cards, portraits and the album.
