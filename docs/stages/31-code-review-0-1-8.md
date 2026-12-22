# Stufe 31 — Fehler aus dem Code-Review von 0.1.8

**Ziel:** Die Funde des Code-Reviews vom 22.12.2026 beheben, als reines Fehler-Update 0.1.9. Die
Rückmeldungen der Stufe 30 kommen danach in 0.1.10.

**Anlass:** „hier bitte einmal komplett code review um zu checken ob alles passt“ und danach „ja
behebe die fehler“ (22.12.2026).

**Stand:** Fertig am 22.12.2026, veröffentlicht als 0.1.9.

## Aufgaben

- [x] **Composer und Aktionen:** Empfängervorschläge, Senden während Anhänge laden, Gruppen,
  gescheiterter Absenderwechsel, Schließen und Beenden ohne Textverlust, Tasten hinter Dialogen,
  Verschieben im Gespräch, fehlender Archivordner, gescheitertes Rückgängig.
- [x] **Abruf und Outbox:** Verbindungsgrenzen des Servers, Entwurfskopien, abgelehntes Öffnen
  eines Ordners, volle Postfächer, Anmeldefehler in der Outbox, JMAP-Versand, Sperre beim
  Übertragen zwischen Konten.
- [x] **Mailanzeige und Shell:** Grenzen beim Lesen von HTML, Neustart nach einem Update,
  Autostart, Popup als letztes Fenster, Update-Schlüssel nur beim Signieren.
- [x] **Speicher und Abgleich:** gespeicherte Mailtexte nach dem Beitritt, neuere Datensätze in
  älteren Versionen, OAuth-Token, KI-Zugriff nach dem Zuordnen, KI-Anfragen in langen Gesprächen,
  bestätigte Serveränderung, KI-Schlüssel.
- [x] **Bibliotheken:** lettre 0.11.26 (RUSTSEC-2026-0665 bis -0669); parse5 und css-what der
  Desktop-Tests.

## Nicht in dieser Stufe

Alles aus Stufe 30 (automatische Updates, Ton, Verbindungsanzeige, Entwurfskarte).

## Ergebnis

Erledigt am 22.12.2026, ergibt 0.1.9. Alle 35 Funde des Reviews (5 davon schwer) sind behoben, dazu ein verwandter Fall: Eine Entwurfsversion, die erst nach dem Löschen des
Entwurfs auf dem Server ankam, blieb liegen. Einzelheiten stehen im CHANGELOG und in den Commits;
Entscheidung 0099 (Entwürfe vor dem Schließen und Beenden speichern), Nachträge zu 0037 und 0040.

- **HTML-Grenzen:** Die Schätzung in `guard.rs` folgt dem Parser genauer, und `dom.rs` begrenzt
  Knoten, Attribute und Tiefe hart. Eine Testmail von 25 KB brauchte vorher 151 MB, jetzt 32 MB.
- **Versteckte Mails:** Der Abruf holt UIDs nach, die der Server hat und die App nicht kennt, auch in
  bestehenden Installationen, höchstens dreimal je Programmlauf und ohne Benachrichtigung.
- **Update-Schlüssel:** Der Build läuft ohne ihn, signiert wird danach.

**Geprüft:**
- `scripts/check.sh` auf `71768d6` grün: 1.805 Rust-Tests, 6.713 Vitest.
- Server-Tests gegen den lokalen Testserver: 229 grün auf dem Commit „Version 0.1.9“.
- Desktop: Gesamtlauf auf demselben Commit 52/54. `jmap` scheiterte an ausgewichenen Ports (ein
  anderes Projekt belegte 18080) und war danach auf den normalen Ports grün. `reading` hing am
  Datum: Die Testmails enden im November, das Vorladen umfasst 30 Tage. Der Test nutzt jetzt 90 Tage
  und ist grün. **Ab etwa Ende Januar 2027 müssen die Daten in `testmail/seed.py` nachrücken.**
- Release: Prüfsummen, beide Update-Signaturen, NSIS-Prüfsumme, Starttest aus dem DMG.

**Ungeprüft:**
- Alles auf einem echten Windows-PC (Prüfliste Abschnitt 31).
- Speichern beim echten Schließen und Beenden, ⌘Q und der Neustart nach einem Update.
- Ob die Server der Anbieter „zu viele Verbindungen“ so melden, wie die App es jetzt erkennt.
- Teile des Codes hat das Review nicht oder nur teilweise gelesen, darunter Kalender, Import,
  Kontakte, Teile der KI-Anbindung und einige Einstellungsseiten.

**Bekannte Grenze:** Beenden über das Dock-Menü, Abmelden und Ausschalten verlieren weiter bis zu 3 s
Text.

**Wartet auf:** Test von 0.1.9 auf Mac und Windows.
