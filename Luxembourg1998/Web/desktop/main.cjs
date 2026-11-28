// LUX98 – Windows-Anwendung (Electron). Laedt die fertig gebaute Einzeldatei dist-single/index.html.
// - erzwingt die starke Grafikkarte auf Notebooks mit zwei Chips (z. B. GeForce GT 750M + Intel HD 4400)
// - Vollbild; F11 wechselt Fenster/Vollbild, Alt+F4 beendet
// - offline: laedt nichts aus dem Netz, oeffnet keine fremden Seiten
// - Spielstaende (localStorage) liegen dauerhaft im Benutzerordner der Anwendung (%APPDATA%\LUX98)
const { app, BrowserWindow, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

app.setName('LUX98');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('use-angle', 'd3d11');
// Messlauf ohne Bildratengrenze: LUX98_BENCH=1
if (process.env.LUX98_BENCH === '1') {
  app.commandLine.appendSwitch('disable-gpu-vsync');
  app.commandLine.appendSwitch('disable-frame-rate-limit');
}

if (!app.requestSingleInstanceLock()) app.quit();

/** Sucht die gebaute Spieldatei: im Paket (resources/app/dist-single) oder im Projekt (Web/dist-single). */
function gameFile() {
  const candidates = [path.join(__dirname, '..', 'dist-single', 'index.html'), path.join(process.resourcesPath ?? '', 'app', 'dist-single', 'index.html')];
  return candidates.find((p) => fs.existsSync(p));
}

function createWindow() {
  const file = gameFile();
  const win = new BrowserWindow({
    width: 1366, height: 768, fullscreen: process.env.LUX98_WINDOW !== '1',
    backgroundColor: '#0b1020', autoHideMenuBar: true, title: 'Luxembourg 1998',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  win.setMenu(null);
  if (!file) {
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent('<body style="font:16px sans-serif;color:#eee;background:#0b1020;padding:2em">'
      + 'Spiel noch nicht gebaut. Bitte im Ordner <code>Web</code> zuerst <code>npm run build:single</code> ausfuehren.</body>'));
    return;
  }
  win.loadFile(file);
  win.webContents.on('before-input-event', (_e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  });
  // Keine Navigation weg vom Spiel; Links (falls vorhanden) im normalen Browser oeffnen
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
