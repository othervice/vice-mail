# Stufe 27 — Rückmeldungen zu 0.1.5

**Ziel:** Rückmeldungen zu 0.1.5 sammeln und gesammelt umsetzen.

**Anlass:** Test von 0.1.5 ab 30.11.2026. Wie bisher: erst alle Rückmeldungen sammeln, gebaut
wird erst, wenn der Mensch sagt, dass die Liste vollständig ist. (Die Nummern 25 und 26 sind für
Kalender/Kontakte und Verschlüsselung vergeben, 0088.)

**Stand:** Fertig am 02.12.2026, veröffentlicht als 0.1.6.

## Rückmeldungen

### 1 — Sortierung des Posteingangs verwirrt

- Gemeldet (30.11.): „ich glaub wir wollen den teil mit den benachrichtigungen im posteingang ganz
  raus machen, das verwirrt irgendwie nur finde ich. oder nutze ich das falsch? wie ist das denn
  gedacht?“
- Gedacht ist (Stufe 9, 0020; Stufe 24, 0089): Die App ordnet jede Mail ohne KI ein (Personen,
  Benachrichtigungen, Newsletter), zeigt Personen kräftig, bündelt Benachrichtigungen und
  Newsletter eines Tages zu einer Zeile und lässt sie still ankommen; „Warum hier?“ korrigiert die
  Einordnung.
- Stand: Einstellungen → Posteingang → „Posteingang sortieren“ (Standard an) schaltet Bündel,
  Block „Priorität“ und Symbole ab. Der Hinweis „In … · Warum hier?“ im Lesebereich bleibt dann
  aber stehen, und Popup/Ton richten sich weiter nach der Kategorie (Newsletter still).
- Vorschlag an den Menschen: Sortierung ab Werk aus (bei bestehenden Installationen einmal
  ausschalten); wenn aus, auch kein Hinweis im Lesebereich und Meldungen für jede neue Mail (die
  Kategorie-Schalter unter Benachrichtigungen nur bei eingeschalteter Sortierung). Die Funktion
  bleibt als Option. Alternative: ganz aus dem Code entfernen.
- Entschieden (30.11.): Der Mensch hat „Posteingang sortieren“ selbst ausgeschaltet: „jetzt passt
  eigentlich alles“. Die Funktion bleibt, Standard und Meldungen bleiben wie sie sind. Umsetzen
  nur die Ungereimtheit: Ist die Sortierung aus, entfällt der Hinweis „In … · Warum hier?“ im
  Lesebereich.

### 2 — Kontaktspalte mit einem X schließen

- Gewünscht (30.11.): „den ganz rechten teil im client wo der kontak steht also zb Contact Novazone
  contact@novazone.com, dasn man den mit einem x schließen kann. mach das für den nächsten realse
  mit rein“.
- Stand: Die Kontaktspalte (Stufe 23, 0084) lässt sich bisher nur über den Knopf ganz rechts in
  der Werkzeugleiste ein- und ausblenden („Kontaktspalte ausblenden“); der Zustand wird im
  Fensterlayout gemerkt.
- Umsetzen: ein X oben rechts in der Kontaktspalte (Beschriftung „Kontaktspalte ausblenden“,
  Tastatur und Bildschirmleser), es schaltet denselben gemerkten Zustand wie der Knopf in der
  Werkzeugleiste; danach liegt der Fokus auf diesem Knopf. Bestätigt.

### 3 — Entwurf im aufgeklappten Gespräch lässt sich nicht löschen

- Gemeldet (01.12.): „ich kann auch in den postfächern wenn ich ein gespräch ausklappe und es gibt
  einen entwurf, diesen entwurf nicht löschen. ich drücke den mülleimer aber es passiert einfach
  nichts. das muss auch auf die liste“.
- Ein Gespräch in einem Postfach aufklappen (Stufe 17, 0049), die Zeile des eigenen Entwurfs
  (liegt im Ordner Entwürfe) hat in der Hover-Leiste einen Mülleimer; Klick: keine Wirkung, kein
  Hinweis. Ursache noch nicht untersucht. Erwartet: Der Entwurf wird gelöscht wie im Ordner
  Entwürfe (mit Rückgängig, auch auf dem Server), oder es erscheint ein verständlicher Hinweis,
  warum nicht. Prüfen auch: Kontextmenü, Taste Entf, Wischen, Mehrfachauswahl, „Alle Posteingänge“.

### 4 — Popup für neue Mails: Klick auf die ganze Karte öffnet die Mail

- Gewünscht (01.12.): „wenn unten rechts der popup für eien neue mail kommt will ich auf den
  kompletten popup klicken können und die mail soll sich öffnen, auf die liste“.
- Stand: Die Karte im Popup (Stufe 18, 0051) öffnet die Mail nur über den Knopf „Lesen“.
- Umsetzen: Ein Klick irgendwo auf die Karte wirkt wie „Lesen“ (Hauptfenster nach vorn, Mail
  offen). „Löschen“, „Rückgängig“ und Schließen behalten ihre eigene Wirkung und öffnen nichts.
  Zeiger als Hand über der Karte, Tastatur (Enter auf der Karte) und Bildschirmleser wie bisher
  über „Lesen“ erreichbar.

## Ergebnis

Erledigt am 02.12.2026, ergibt 0.1.6. Entscheidungen 0093 (Hinweis, Kontaktspalte, Popup-Karte)
und 0095 (gelöschte Mails und Spam verlassen ihr Gespräch; ändert 0049), Nachtrag zu 0065
(Aktionen in gemischten Listen auch für Ordner ohne eigene Zeilen). Migration 0034 (gelöschte
lokale Entwürfe markiert).

- **1:** Bei ausgeschalteter Sortierung kein „In … · Warum hier?“ mehr, im Hauptfenster und in
  Mail-Fenstern; solange die Einstellung lädt, erscheint nichts.
- **2:** X oben rechts in der Kontaktspalte, schaltet denselben gemerkten Zustand wie der Knopf der
  Werkzeugleiste; der Fokus geht dorthin, wenn er in der Spalte war.
- **3:** Ursache: In „Alle Posteingänge“ (und in Suchergebnissen) hatte ein Ordner ohne eigene
  Zeilen, etwa „Entwürfe“ mit dem eigenen Entwurf eines aufgeklappten Gesprächs, keinen
  Aktions-Controller; die Aktion fiel still weg. Behoben für Mülleimer, Kontextmenü, Wischen und
  Mehrfachauswahl. Dazu (0095): Mails, die nur im Papierkorb oder Spam liegen, gehören außerhalb
  dieser Ordner nicht mehr zum Gespräch (Zähler im Kern, „Rückgängig“ holt sie zurück); ein
  gelöschter Entwurf wird beim nächsten Start nicht mehr angeboten, ein offener Editor sagt, dass
  er gelöscht ist.
- **4:** Klick auf die freie Fläche der Popup-Karte wirkt wie „Lesen“; Knöpfe behalten ihre
  Wirkung, eine gelöschte Karte öffnet nichts.
- Beim Prüfen gefunden und behoben: Die Gesprächsabfragen wurden von SQLite für jede Zeile neu
  vorbereitet (Grenzwerte und `thread_id` als beachtete Parameter); jetzt einmal vorbereitet,
  Thread-Liste bei 100.000 Mails im Release-Build 0,71 ms statt 4,32 ms vor 0095 (Nachtrag 0095,
  Wächtertest). Neue Advisories: RUSTSEC-2026-0620 (curve25519-dalek, nur nightly mit AVX-512,
  trifft uns nicht, Ausnahme in `deny.toml`) und GHSA-ghv9-86vm-4v8m (cross-spawn in den
  Entwicklungswerkzeugen, auf 7.1.2 gehoben). Ein neuer Vitest-Fall war für langsame CI-Rechner zu
  knapp und hat mehr Zeit.

**Geprüft:**
- `scripts/check.sh` grün auf `0033c2e` (1.726 Rust-Tests, 6.628 Vitest, Clippy für macOS und
  Windows, Lizenzen, Advisories); GitHub-CI auf `0033c2e` grün auf macOS und Windows.
- Server-Tests gegen den lokalen Testserver: 1.838 grün (auf `0a1de8b`).
- Desktop: Gesamtlauf auf `ff22299` 51/51 Spec-Dateien grün; nach der Abfrage-Änderung die
  Gesprächs-Specs (Suche, Gespräche, Aktionen, Kontextmenü, beide Stufe-27-Specs) 8/8 grün mit neu
  gebauter Test-App.
- Release 0.1.6 aus `0033c2e`: Update-Signaturen geprüft, NSIS-Prüfsumme stimmt, App aus dem
  Disk-Image startet als 0.1.6; GitHub-Release „Latest“ ohne Anmeldung geprüft (Manifest 0.1.6,
  Prüfsummen, Signaturen), Gitea-Release als Sicherung.

**Ungeprüft:**
- Alles auf Windows (Prüfliste 28.1, 28.2: Klick auf die Popup-Karte unter `WS_EX_NOACTIVATE`,
  das X mit Maus, Tastatur und Narrator).
- Der erste Klick auf die Popup-Karte auf einem echten Mac (aktiviert die App wie „Lesen“; der Test
  klickt direkt in die Seite).

**Wartet auf:** Test von 0.1.6 auf Mac und Windows.
