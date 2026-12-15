#!/usr/bin/env python3
"""Baut die melonJS-Fassung (3D, mit flacher 2D-Ansicht über ?2d) zu einer einzigen index.html zusammen.
Die Geschichte kommt unverändert aus ../src/story.js, die Engine aus vendor/melonjs.min.js.
Alles steckt in einer Datei, damit das Spiel per Doppelklick (file://) und auf GitHub Pages läuft."""
from pathlib import Path
root = Path(__file__).parent
src = root / 'src'
story = (root.parent / 'src' / 'story.js').read_text(encoding='utf-8')
story = story.replace("'assets/", "'../assets/")  # Fotos liegen eine Ebene höher
engine = (root / 'vendor' / 'melonjs.min.js').read_text(encoding='utf-8')
order = ['world2d.js', 'draw2d.js', 'fx2d.js', 'game2d.js', '@story', 'extras2d.js', 'ui2d.js', 'geo3d.js', 'view3d.js', 'main2d.js']
js = '\n'.join(story if f == '@story' else (src / f).read_text(encoding='utf-8') for f in order)
html = f'''<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Lichter der Reise · melonJS</title>
<meta name="description" content="Lichter der Reise als verspielte 3D-Roadstory im Spielzeug-Look, gebaut mit der melonJS-Engine.">
<meta name="theme-color" content="#cdb4db"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Lichter"><meta name="format-detection" content="telephone=no">
<link rel="apple-touch-icon" href="../assets/icon-192.png">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23cdb4db'/%3E%3Cpath d='M32 10l6 16 16 2-12 10 4 16-14-9-14 9 4-16-12-10 16-2z' fill='%23ffd166' stroke='%232b1d3a' stroke-width='4'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;600;700&family=Gaegu:wght@700&display=swap">
<style>
{(src / 'style.css').read_text(encoding='utf-8')}
</style>
</head>
<body>
{(src / 'body.html').read_text(encoding='utf-8')}
<script>
{engine}
</script>
<script>
"use strict";
{js}
</script>
</body>
</html>
'''
(root / 'index.html').write_text(html, encoding='utf-8')
print('melon/index.html', len(html) // 1024, 'KB')
