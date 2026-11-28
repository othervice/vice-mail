# Stufe 24 — Rückmeldungen zu 0.1.4

**Ziel:** Rückmeldungen zu 0.1.4 sammeln und gesammelt umsetzen.

**Anlass:** Test von 0.1.4 am 28.11.2026 („das ist schon super gut, fast perfekt“). Wie bisher:
erst alle Rückmeldungen sammeln, gebaut wird erst, wenn der Mensch sagt, dass die Liste
vollständig ist.

**Stand:** Liste vollständig (28.11.2026: „sonst noch was? ansonsten leg los“). In Arbeit.

## Rückmeldungen

### 1 — Benachrichtigungen in der Liste besser von Mails unterscheiden

- Gemeldet (28.11.): In „Posteingang“ und „Alle Posteingänge“ müssen sich Benachrichtigungen
  besser von Mails unterscheiden.
- Stand: Die Einordnung (Stufe 9: Personen, Benachrichtigungen, Newsletter, ohne KI) bündelt
  Benachrichtigungen und Newsletter eines Tages zu einer Zeile (`bundle_notifications`,
  `bundle_newsletters`, Standard an). Eine einzelne Benachrichtigung steht als normale Zeile da
  und sieht aus wie eine Mail einer Person (z. B. „Calendar – Notification 9224“).
- Vorschlag (26.11. an den Menschen): Zeilen von Benachrichtigungen und Newslettern bekommen ein
  kleines Symbol vor dem Absender (Glocke bzw. Zeitung) und stehen ruhiger da (Absender grau,
  nicht fett; ungelesen weiter am Punkt erkennbar); Mails von Personen bleiben kräftig. Die
  gebündelte Zeile bekommt dasselbe Symbol und denselben Stil. Bestätigt am 28.11. („ansonsten
  leg los“, ohne Einwand gegen den Vorschlag).

### 2 — „In Personen · Warum hier?“ oben in jeder Mail

- Gefragt (28.11.): Was heißt „In Personen · Warum hier?“, das oben in jeder Mail steht?
- Erklärt: Die Kategorie der Mail (Personen, Benachrichtigungen, Newsletter) und der Grund der
  Einordnung; über „Warum hier?“ lässt sich der Absender anders einordnen oder als wichtig
  markieren.
- Vorschlag: Bei Personen (dem Normalfall) entfällt der Hinweis. Benachrichtigungen und Newsletter
  zeigen oben eine kleine Marke mit Symbol („Benachrichtigung ▾“) und einem Menü: „Als Person
  einordnen“, „Absender wichtig“, „Warum hier?“.
- Entschieden (28.11.): „2. lassen wir erstmal wie es ist.“ Der Hinweis bleibt unverändert; nicht
  in 0.1.5.

### 3 — Nur bei Personen melden

- Gewählt (28.11.) aus der Ideenliste: Popup und Ton nur bei Mails von Personen und wichtigen
  Absendern (Block „Priorität“); Benachrichtigungen und Newsletter kommen still an. Einstellbar pro
  Konto. Passt zu Punkt 1 (dieselbe Einordnung entscheidet, ob eine Mail sich meldet).
- Beim Start der Umsetzung festgestellt: Das gibt es schon seit Stufe 9 (Entscheidung 0020) und
  gilt seit Stufe 18 auch für das Popup und den Ton: Einstellungen → Benachrichtigungen, Schalter
  „Von Personen“, „Von wichtigen Absendern“, „Benachrichtigungen“, „Newsletter“; Standard nur die
  ersten beiden. Neu wäre nur die Einstellung pro Konto statt für alle Konten. Nicht gebaut; dem
  Menschen am 28.11. so gesagt.

### 4 — Wischen auf dem Trackpad

- Gewählt (28.11.): Mit zwei Fingern über eine Zeile der Liste wischen; nach links archivieren,
  nach rechts gelesen/ungelesen, beide Richtungen einstellbar. Hinter der Zeile erscheinen Farbe
  und Symbol der Aktion, ab einer Schwelle rastet sie ein; Loslassen vor der Schwelle bricht ab.
  Mac-Trackpad und Windows-Precision-Touchpads (waagrechte Scroll-Ereignisse), Mausrad bleibt
  unberührt. Nur lesende Konten: Wischen zeigt den bekannten Hinweis statt der Aktion.

### 5 — Weiche Bewegungen

- Gewählt (28.11.): Archivierte, gelöschte und verschobene Mails gleiten aus der Liste und die
  Lücke schließt sich; Ordner klappen weich auf; die Karte für neue Mails gleitet herein; Zähler
  wechseln ohne Sprung. „Bewegung reduzieren“ im System schaltet alles ab (Barrierefreiheit). Die
  Leistungsziele gelten weiter (sichtbare Reaktion unter 100 ms, Scrollen mit 60 Bildern pro
  Sekunde).

### 6 — Echtheit des Absenders

- Gewählt (28.11.): Hinweis im Lesebereich, wenn
  - der Anzeigename eine bekannte Marke oder einen Kontakt nennt, die Adresse aber woanders
    herkommt (z. B. „PayPal“ von einer Gmail-Adresse),
  - die Domain eine bekannte oder schon gesehene nachahmt (paypa1.com, rn statt m, fremde
    Schriftzeichen),
  - die Prüfung des eigenen Mailservers fehlgeschlagen ist (`Authentication-Results`: SPF, DKIM,
    DMARC), nur von Servern des eigenen Kontos gelesen, nicht aus beliebigen Kopfzeilen.
- Ohne Netzverbindung, nur aus den Kopfzeilen und den lokalen Kontakten. Keine Warnung ohne
  Begründung; der Hinweis sagt, was auffällt.

### Größere Vorhaben (nicht in 0.1.5)

- Gewählt (28.11.) als eigene Stufen nach 0.1.5, siehe Entscheidung 0088:
  - Kalender und Kontakte mit dem Server abgleichen (CalDAV/CardDAV).
  - Verschlüsseln und Signieren (S/MIME, PGP).
- Nicht gewählt: Zusagen/Absagen bei Einladungen, Konversation stummschalten, Newsletter
  aufräumen, Tempo im echten Build, Serverregeln und Abwesenheitsnotiz (Sieve).

## Ergebnis

Noch offen; die Liste wird gesammelt.
