# Stufe 27 — Rückmeldungen zu 0.1.5

**Ziel:** Rückmeldungen zu 0.1.5 sammeln und gesammelt umsetzen.

**Anlass:** Test von 0.1.5 ab 30.11.2026. Wie bisher: erst alle Rückmeldungen sammeln, gebaut
wird erst, wenn der Mensch sagt, dass die Liste vollständig ist. (Die Nummern 25 und 26 sind für
Kalender/Kontakte und Verschlüsselung vergeben, 0088.)

**Stand:** Sammeln (seit 30.11.2026). Noch nichts umgesetzt.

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

Noch offen; die Liste wird gesammelt.
