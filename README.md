![Tachyon](assets/banner.png)

# Tachyon

Tachyon ersetzt die Verlaufsseite von Chrome und Edge. Statt einer endlosen Liste siehst du jede Website als
aufklappbaren Baum mit ihren besuchten Unterseiten.

- **Langzeitarchiv:** Der Browser vergisst Besuche nach rund 90 Tagen, Tachyon bewahrt sie ab der Installation weiter auf.
- **Schnell finden:** Suche, Kalender, Zeiträume und eine Zeitliste
- **SFW-Filter:** Blendet pornografische Seiten mit einem Klick aus, die Filterliste ist anpassbar.
- **Vier Skins:** Klassisch, Schwebend, Zettel und Fokus, jeweils hell und dunkel
- **Privat:** Alles bleibt lokal in deinem Browserprofil. Kein Konto, keine Netzwerkzugriffe.
- **Open Source** unter der [MIT-Lizenz](LICENSE)

## Installieren (Chrome, Edge)

1. `chrome://extensions` bzw. `edge://extensions` öffnen.
2. **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** und diesen Ordner auswählen.
4. Andere Verlauf-Erweiterungen (z. B. Better History) deaktivieren, da nur eine die Verlaufsseite ersetzen kann.

Danach öffnet sich Tachyon über den Verlauf des Browsers oder über das Symbol in der Browser-Leiste.
Nach einer Änderung am Code: auf der Erweiterungsseite bei Tachyon auf **Neu laden** klicken.

## Funktionen (1.0.0)

- Besuche je Website als aufklappbarer Baum aus Pfaden und Unterseiten, alternativ als Zeitliste
- Website-Icons aus dem lokalen Speicher des Browsers
- Kalender und Zeiträume: Tag, 7 Tage, 30 Tage, Alles
- Suche in Titel, Pfad und Website
- Sortierung nach letztem Besuch, Häufigkeit oder Name
- Einzelne Besuche, Pfade oder ganze Websites im gewählten Zeitraum löschen, 7 Sekunden lang mit **Rückgängig**
- Umschalter **SFW / NSFW** (Safe / Not Safe for Work): Der Button nennt den aktiven Zustand. SFW blendet
  pornografische Seiten in Liste, Suche, Meistbesucht und Export aus.
  Erkannt werden sie lokal an Adresse und Titel, daher nicht lückenlos. Gelöscht wird dabei nichts.
- Einstellungen (Zahnrad): Begriffe und Adressen der SFW-Filterliste bearbeiten, Skin wählen (Klassisch, Schwebend, Zettel, Fokus)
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

`python3 icons/export.py` erzeugt die PNG-Icons aus `icons/icon.svg`.
`node --test tests/` prüft Baumlogik und SFW-Erkennung. `demo/index.html` ist der ursprüngliche Entwurf mit Beispieldaten.

Schriften Outfit, Geist und Schibsted Grotesk: SIL Open Font License (siehe `fonts/`).
