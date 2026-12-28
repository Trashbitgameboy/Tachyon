![Tachyon](assets/banner.png)

# Tachyon

Ein schlichter Browserverlauf für Chrome und Edge, der besuchte Unterseiten als Baum zeigt. Keine Konten, keine Netzwerkzugriffe.

## Installieren (Chrome, Edge)

1. `chrome://extensions` bzw. `edge://extensions` öffnen.
2. **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** und diesen Ordner auswählen.
4. Andere Verlauf-Erweiterungen (z. B. Better History) deaktivieren, da nur eine die Verlaufsseite ersetzen kann.

Danach öffnet sich Tachyon über den Verlauf des Browsers oder über das Symbol in der Browser-Leiste.
Nach einer Änderung am Code: auf der Erweiterungsseite bei Tachyon auf **Neu laden** klicken.

## Funktionen (0.1.0)

- Besuche je Website als aufklappbarer Baum aus Pfaden und Unterseiten, alternativ als Zeitliste
- Kalender und Zeiträume: Tag, 7 Tage, 30 Tage, Alles
- Suche in Titel, Pfad und Website
- Sortierung nach letztem Besuch, Häufigkeit oder Name
- Einzelne Besuche, Pfade oder ganze Websites im gewählten Zeitraum löschen, 7 Sekunden lang mit **Rückgängig**
- Export der angezeigten Besuche als CSV oder JSON (Menü ⋯)
- Hell und Dunkel nach Systemeinstellung

## Archiv

Chrome und Edge vergessen Besuche nach rund 90 Tagen. Tachyon übernimmt bei der Installation den vorhandenen
Verlauf und bewahrt ihn ab dann unbegrenzt auf, nur lokal in diesem Browserprofil.

- Was in Tachyon gelöscht wird, verschwindet auch aus dem Browserverlauf.
- Wird der gesamte Browserverlauf gelöscht, leert sich auch das Archiv.
- Werden im Browser einzelne Besuche gelöscht, entfernt Tachyon sie ebenfalls, sofern sie jünger als 80 Tage sind.
  Ältere bleiben im Archiv, weil sie sich nicht vom normalen Vergessen des Browsers unterscheiden lassen.
- Wird die Erweiterung entfernt, ist das Archiv weg: vorher exportieren. Einen Import gibt es noch nicht.

## Entwicklung

`node --test tests/` prüft die Baumlogik. `demo/index.html` ist der ursprüngliche Entwurf mit Beispieldaten.
