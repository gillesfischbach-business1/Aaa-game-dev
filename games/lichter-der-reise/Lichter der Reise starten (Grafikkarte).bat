@echo off
rem Lichter der Reise starten - mit der GeForce-Grafikkarte (z. B. GT 750M) statt dem Intel-Chip.
rem Chrome und Edge sperren WebGPU auf aelteren Grafikkarten. Dieses eigene Browser-Profil schaltet es nur fuer das Spiel frei.
cd /d "%~dp0"
set "B=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" set "B=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" (
  echo Weder Chrome noch Edge wurde gefunden.
  pause
  exit /b 1
)
start "" "%B%" --user-data-dir="%LOCALAPPDATA%\LichterDerReise-Profil" --no-first-run --no-default-browser-check --force_high_performance_gpu --ignore-gpu-blocklist --enable-unsafe-webgpu --autoplay-policy=no-user-gesture-required --start-fullscreen --app="file:///%~dp0index.html"