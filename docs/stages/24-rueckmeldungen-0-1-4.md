# Stufe 24 — Rückmeldungen zu 0.1.4

**Ziel:** Rückmeldungen zu 0.1.4 sammeln und gesammelt umsetzen.

**Anlass:** Test von 0.1.4 am 28.11.2026 („das ist schon super gut, fast perfekt“). Wie bisher:
erst alle Rückmeldungen sammeln, gebaut wird erst, wenn der Mensch sagt, dass die Liste
vollständig ist.

**Stand:** Fertig am 28.11.2026, veröffentlicht als 0.1.5.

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

Erledigt am 28.11.2026, ergibt 0.1.5. Entscheidungen 0088 (Kalender, Kontakte und Verschlüsselung
als eigene Stufen), 0089 (Benachrichtigungen und Newsletter in der Liste), 0090 (Wischen), 0091
(weiche Bewegungen), 0092 (Echtheit des Absenders). Migration 0033 (vertraute Absender); neue
Einstellungen: `ui.swipe_actions` (abgeglichen), vertraute Absender als Sync-Art `trustedSender`.
Neue Abhängigkeit: `psl` (Public Suffix List, MIT/Apache-2.0).

- **1:** Zeilen von Benachrichtigungen und Newslettern im Posteingang und in „Alle Posteingänge“
  mit Glocke bzw. Zeitung vor dem Absender, Absender grau und nicht fett, Betreff nie fett;
  ungelesen am Punkt. Personen und wichtige Absender bleiben kräftig, Bündelzeilen passend.
  Gesprächszeilen nach ihrer Zeilenmail. Bildschirmleser nennen die Kategorie.
- **2:** Unverändert (Entscheidung des Menschen).
- **3:** Gab es schon (Stufe 9, 0020; Popup und Ton seit Stufe 18); nicht gebaut.
- **4:** Wischen mit zwei Fingern über `wheel`-Ereignisse (Achse beim ersten Ereignis, Ende nach
  140 ms Ruhe, Nachlauf verschluckt), Marke ein Viertel der Zeile; gleicher Weg wie die
  Schnellaktionen (Outbox, Rückgängig, Konto der Zeile). Einstellungen → Lesen, je Richtung
  Archivieren, Löschen, Gelesen/Ungelesen, Markieren, Nichts.
- **5:** Zeilen gleiten nach Aktionen hinaus, Gespräche, Bündel und Seitenleiste klappen weich,
  die Karte für neue Mails gleitet, Zähler blenden über; alles aus mit „Bewegung reduzieren“.
  Zurückstellen im Posteingang nimmt die Zeile sofort heraus. Beim Zusammenführen gefunden und
  behoben: Ein Dichtewechsel direkt nach dem Zuklappen ließ Zeilen ohne Bildwiederholung an der
  alten Stelle stehen (`endGlide`).
- **6:** Warnung im Lesebereich (Bernstein, je Grund ein Satz): Marke oder fremde Adresse im
  Namen, Name eines Kontakts von unbekannter Adresse, nachgeahmte Domain, DMARC-Fehlschlag laut
  eigenem Mailserver (nur dessen `Authentication-Results`). Ohne Netz, beim Öffnen berechnet
  (1–2 ms, 5.000 Korrespondenten etwa 30 ms im Release-Build). „Absender vertrauen“ je Adresse,
  abgeglichen; Liste unter Einstellungen → Lesen; Gründe auch in „Alle Kopfzeilen“.

**Geprüft:**
- `scripts/check.sh` grün auf `2524026` (Version 0.1.5): 1.720 Rust-Tests, 6.602 Vitest,
  Clippy für macOS und Windows, Lizenzen, Advisories.
- Server-Tests gegen den lokalen Testserver: 1.832 grün.
- Desktop: 48 Spec-Dateien. Erster Gesamtlauf nach dem Zusammenführen 43/48; Ursachen: Testdaten
  des neuen Kategorie-Tests (Minuten statt Sekunden), ein echter Fehler der Bewegungen (siehe 5),
  ein Test, der die Uhr am Wochenende zwei Tage vorstellte und nicht zurück; alle behoben.
  Zweiter Gesamtlauf 44/48: die Test-App stürzte einmal in WebKit ab
  (`WebCore::ScrollingTree::takePendingScrollUpdates`, Speicherzugriff beim Bildaufbau, zwischen
  zwei Specs) und riss drei Specs mit, dazu der bekannte wackelige Abstandslauf; die vier
  Spec-Dateien mit ihren Voraussetzungen danach zweimal 7/7 grün, kein weiterer Absturz.
- GitHub-CI auf `a83f51f` grün auf macOS und Windows. Auf `2524026` scheiterte unter Windows der
  Zeit-Test der Absenderprüfung (137 ms im Debug-Build, Grenze 100 ms); Grenze großzügig gesetzt.
- Release 0.1.5 aus `a83f51f`: Update-Signaturen geprüft, NSIS-Prüfsumme stimmt, App aus dem
  Disk-Image startet als 0.1.5; GitHub-Release „Latest“ ohne Anmeldung geprüft (Manifest 0.1.5,
  Prüfsummen, Signaturen), Gitea-Release als Sicherung.

**Ungeprüft:**
- Wischen mit echtem Trackpad (macOS) und Precision-Touchpad (Windows); wie sich Pause (140 ms)
  und Nachlauf auf echter Hardware anfühlen; WebView2-Wischnavigation (abgesichert, nicht
  probiert). Die Tests lösen die Ereignisse in der Seite aus.
- Wie die Bewegungen auf einem echten Bildschirm aussehen (die Tests laufen hinter dem
  Sperrbildschirm ohne Bildwiederholung).
- Absenderprüfung gegen echte Mails von iCloud, Fastmail und mailbox.org (Formate nach
  Dokumentation); GMX und WEB.DE schreiben kein `Authentication-Results`.
- Ursache des einmaligen WebKit-Absturzes (nicht wieder aufgetreten; im Auge behalten).
- Alles auf Windows (Prüfliste 25–27).

**Wartet auf:** Test von 0.1.5 auf Mac und Windows: Wischen, Bewegungen, Kategorie-Zeilen,
Warnung bei verdächtigen Absendern (Prüfliste 25–27).
