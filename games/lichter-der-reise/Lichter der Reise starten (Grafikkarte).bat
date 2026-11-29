@echo off
rem Lichter der Reise starten - mit der GeForce-Grafikkarte (z. B. GT 750M) statt dem Intel-Chip.
rem Edge blockiert WebGPU auf aelteren Grafikkarten. Dieses eigene Edge-Profil schaltet es nur fuer das Spiel frei.
cd /d "%~dp0"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" (
  echo Microsoft Edge wurde nicht gefunden.
  pause
  exit /b 1
)
start "" "%EDGE%" --user-data-dir="%LOCALAPPDATA%\LichterDerReise-Profil" --no-first-run --force_high_performance_gpu --ignore-gpu-blocklist --enable-unsafe-webgpu --autoplay-policy=no-user-gesture-required --start-fullscreen --app="file:///%~dp0index.html"