@echo off
rem LUXEMBOURG 1998 starten - mit der starken Grafikkarte (z. B. GeForce GT 750M) statt dem Intel-Chip.
rem Vorher einmal bauen:  npm install  und  npm run build:single
cd /d "%~dp0"
if not exist "dist-single\index.html" (
  echo Spiel ist noch nicht gebaut. Bitte zuerst "npm run build:single" ausfuehren.
  pause
  exit /b 1
)
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
start "" "%EDGE%" --user-data-dir="%LOCALAPPDATA%\LUX98-Profil" --force_high_performance_gpu --ignore-gpu-blocklist --use-angle=d3d11 --start-fullscreen --app="file:///%~dp0dist-single/index.html"
