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

## Funktionen (1.1.0)

- Besuche je Website als aufklappbarer Baum aus Pfaden und Unterseiten, alternativ als Zeitliste
- Optional: Subdomains unter ihrer Hauptdomain bündeln und Tracking-Parameter (`utm_*`, `fbclid`, `gclid` …) ausblenden
- Einzelne Besuchszeiten mehrfach besuchter Seiten per Klick auf die Anzahl aufklappen
- Ganze Zweige mit einem Klick (`↗`) in neuen Tabs öffnen
- Website-Icons aus dem lokalen Speicher des Browsers
- Kalender mit Aktivitäts-Heatmap, Zeiträumen (Tag, 7 Tage, 30 Tage, Alles) und freiem Von–Bis-Bereich per Shift-Klick
- **Jahresrückblick („Tachyon Wrapped“):** Top-10-Websites, Jahresverlauf nach Monaten, Wochentagen & Tageszeiten, längste Serie, Highlights (aktivster Tag, treueste Website, größte Neuentdeckung) und Export als PNG-Grafik
- Mehrwort-Suche in Titel, Pfad und Website inkl. `"exakter Phrase"`, `-ausschluss`, `site:domain` und `title:wort`
- Omnibox-Suche direkt aus der Adressleiste mit `tachyon <suchbegriff>` über das gesamte Langzeitarchiv
- Sortierung nach letztem Besuch, Häufigkeit oder Name
- Einzelne Besuche, Pfade oder ganze Websites im gewählten Zeitraum löschen, 7 Sekunden lang mit **Rückgängig**
- Umschalter **SFW / NSFW** (Safe / Not Safe for Work) sowie frei bearbeitbare **Ignorier-Liste** (optional auch fürs Archiv)
- Einstellungen (Zahnrad): Skins (Klassisch, Schwebend, Zettel, Fokus), Darstellung (System, Hell, Dunkel), Baum-Optionen, Archiv-Info & Aufbewahrungsdauer, Komplett-Backup & JSON-Import, Ignorier- und SFW-Filterliste
- Export der angezeigten Besuche als CSV oder JSON (Menü ⋯) sowie Komplett-Sicherung und Wiederherstellung als JSON
- Deutsch und Englisch (`_locales/`)

## Archiv

Chrome und Edge vergessen Besuche nach rund 90 Tagen. Tachyon übernimmt bei der Installation den vorhandenen
Verlauf und bewahrt ihn ab dann lokal in diesem Browserprofil auf (auf Wunsch unbegrenzt oder für 1, 2 oder 5 Jahre).

- Was in Tachyon gelöscht wird, verschwindet auch aus dem Browserverlauf.
- Wird der gesamte Browserverlauf gelöscht, leert sich auch das Archiv.
- Werden im Browser einzelne Besuche gelöscht, entfernt Tachyon sie ebenfalls, sofern sie jünger als 80 Tage sind.
  Ältere bleiben im Archiv, weil sie sich nicht vom normalen Vergessen des Browsers unterscheiden lassen.
- Vor einem Profilwechsel oder Entfernen der Erweiterung lässt sich das gesamte Archiv in den Einstellungen als JSON sichern und später wieder importieren.

## Entwicklung

`python3 icons/export.py` erzeugt die PNG-Icons aus `icons/icon.svg`.
`node --test tests/` prüft Baumlogik und SFW-Erkennung. `demo/index.html` ist der ursprüngliche Entwurf mit Beispieldaten.

Schriften Outfit, Geist und Schibsted Grotesk: SIL Open Font License (siehe `fonts/`).
