// LUX98 – baut die Windows-Anwendung nach release/LUX98-win32-x64/ (ohne Installer).
// Aufruf: npm run desktop:pack   (baut vorher dist-single/)
// Warum eigenes Skript: @electron/packager bricht unter Node 26 beim Entpacken stumm ab. Dieses Skript macht
// dasselbe von Hand: Electron-Laufzeit kopieren, Spiel nach resources/app legen, electron.exe -> LUX98.exe.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronDist = path.join(web, 'node_modules', 'electron', 'dist');
const out = path.join(web, 'release', 'LUX98-win32-x64');
const game = path.join(web, 'dist-single', 'index.html');

if (!fs.existsSync(path.join(electronDist, 'electron.exe'))) {
  console.error('Electron fehlt (node_modules/electron/dist/electron.exe). Siehe Web/README.md, Abschnitt Windows-Anwendung.');
  process.exit(1);
}
if (!fs.existsSync(game)) { console.error('dist-single/index.html fehlt – zuerst npm run build:single.'); process.exit(1); }

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(electronDist, out, { recursive: true });
fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'LUX98.exe'));
fs.rmSync(path.join(out, 'resources', 'default_app.asar'), { force: true });

const app = path.join(out, 'resources', 'app');
fs.mkdirSync(path.join(app, 'desktop'), { recursive: true });
fs.mkdirSync(path.join(app, 'dist-single'), { recursive: true });
fs.copyFileSync(path.join(web, 'desktop', 'main.cjs'), path.join(app, 'desktop', 'main.cjs'));
fs.copyFileSync(game, path.join(app, 'dist-single', 'index.html'));
const pkg = JSON.parse(fs.readFileSync(path.join(web, 'package.json'), 'utf8'));
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'lux98', productName: 'Luxembourg 1998', version: pkg.version, main: 'desktop/main.cjs' }, null, 2));

let bytes = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else bytes += fs.statSync(p).size; } };
walk(out);
console.log(`Fertig: ${path.relative(web, out)}\\LUX98.exe  (${(bytes / 1e6).toFixed(0)} MB)`);
