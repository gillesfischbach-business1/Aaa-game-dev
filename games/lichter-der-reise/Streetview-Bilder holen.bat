@echo off
rem Holt Street-View-Fotos der echten Orte fuer die Story-Karten. Nur fuer die private Nutzung auf diesem PC.
rem Die Bilder landen in assets\local\sv und werden nie auf GitHub hochgeladen.
cd /d "%~dp0"
set "ENV=%~dp0..\..\..\tools\streetview-env"
if not exist "%ENV%\Scripts\python.exe" (
  echo Richte Python-Umgebung ein ^(einmalig, dauert etwa eine Minute^) ...
  py -3 -m venv "%ENV%" || goto fehler
  "%ENV%\Scripts\python.exe" -m pip install --quiet streetview pillow numpy || goto fehler
)
"%ENV%\Scripts\python.exe" tools\streetview_holen.py
echo.
echo Fertig. Starte jetzt das Spiel neu, dann erscheinen die Fotos in den Gespraechen.
pause
exit /b 0
:fehler
echo Etwas ist schiefgelaufen. Mach bitte ein Foto von diesem Fenster und schick es Claude.
pause
exit /b 1