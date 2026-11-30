# Naechster Schritt

**PC-Fassung:** Weg und Reihenfolge stehen in `PC_FASSUNG_PLAN.md` (Beschluss 28.11.2026: Browser-Fassung als
Windows-Anwendung ausbauen, Unreal spaeter in der Cloud). Stufe 1 weitgehend erledigt; als Naechstes Stufe 2
(Speicherplaetze, Optionsmenue, Gamepad) und Stufe 3 (Look) – Stil- und Lizenzfrage an den Nutzer offen.

## A – braucht den Windows-PC des Nutzers (blockiert hier)
1. UE 5.6 + Visual Studio 2022 installieren (README), Projekt oeffnen, Build "Development Editor".
2. Compilerfehler beheben (Unreal-Huellen wurden noch nie kompiliert).
3. Testkarte `Content/Maps/L_TestGround` anlegen: Ebene + DirectionalLight (Tag `Sun`) + SkyAtmosphere +
   VolumetricCloud + PlayerStart. Input-Assets (IMC_Default, IA_Move, IA_Look, IA_Jump, IA_Sprint, IA_Interact,
   IA_ToggleView) anlegen und im Blueprint von `ALuxCharacter` zuweisen.
4. Vorlagen-Fahrzeug aus dem UE-Vehicle-Template als Blueprint von `ALuxVehiclePawn` einrichten (Platzhalter `PH_`).

## B – hier sofort weitermachbar
0. Browser-Fassung: Rueckmeldung des Nutzers einholen (M01–M03, M05, Arbeit, Touch, Internetcafe sind fertig).
   Fertig ausserdem: M06 (drei Ausgaenge), Autoradio, M07 mit Kamera und Fotoauftraegen. Fertig: M08 „Millennium“
   (erstes Kapitel abgeschlossen). Danach: Rueckmeldung des Nutzers zum ganzen Kapitel; Verdeckungspruefung fuer Fotos;
   Wohnung als Innenraum; bessere Figuren (CC0-Modelle); Browser-Test in mehrere Dateien teilen (Laufzeit).
   M04 bleibt gesperrt, bis Fouer-Termine 1998 belegt.
1. (erledigt) Dialogsystem und Notizbuch im Kern + Unreal-Huellen – Unreal-Huellen beim ersten Windows-Build pruefen.
2. Weitere Dialoge aus der Browser-Fassung nach Data/Dialogue uebertragen, damit beide Fassungen sie teilen.
3. GIS-Pipeline fuer Unreal: erledigt hier (`Scripts/lux98/export_unreal.py`: 16-Bit-Hoehenbild + Landscape-Werte,
   Gebaeude/Wege/Mauern/Wasser als 250-m-Kacheln im glTF-Format, Strassen-Splines, Manifest; 10 Tests).
   Offen, braucht den PC (gehoert zu A): Export laut README "Welt nach Unreal bringen" importieren,
   `Scripts/unreal/import_world.py` zum ersten Mal laufen lassen (UNGETESTET) und das Output Log zurueckmelden –
   besonders, ob die Grenzen-Pruefung "passen" meldet (sonst Achsen des glTF-Imports falsch).
   Danach hier: Nanite/LOD-Einstellungen, Dachformen, Landscape-Splines/PCG aus `roads_splines.json`,
   historischer Abgleich der Gebaeude (Ziel 1998) statt Geometrie von heute.
4. Quellen beschaffen fuer die offenen Kernfragen in `HISTORICAL_RESEARCH.md` (Fouer-Termine 1998 zuerst).
