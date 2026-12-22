# Stufe 31 — Fehler aus dem Code-Review von 0.1.8

**Ziel:** Die Funde des Code-Reviews vom 22.12.2026 beheben, als reines Fehler-Update 0.1.9. Die
Rückmeldungen der Stufe 30 kommen danach in 0.1.10.

**Anlass:** „hier bitte einmal komplett code review um zu checken ob alles passt“ und danach „ja
behebe die fehler“ (22.12.2026).

**Stand:** In Arbeit.

## Aufgaben

- [ ] **Composer und Aktionen:** Empfängervorschläge, Senden während Anhänge laden, Gruppen,
  gescheiterter Absenderwechsel, Schließen und Beenden ohne Textverlust, Tasten hinter Dialogen,
  Verschieben im Gespräch, fehlender Archivordner, gescheitertes Rückgängig.
- [ ] **Abruf und Outbox:** Verbindungsgrenzen des Servers, Entwurfskopien, abgelehntes Öffnen
  eines Ordners, volle Postfächer, Anmeldefehler in der Outbox, JMAP-Versand, Sperre beim
  Übertragen zwischen Konten.
- [ ] **Mailanzeige und Shell:** Grenzen beim Lesen von HTML, Neustart nach einem Update,
  Autostart, Popup als letztes Fenster, Update-Schlüssel nur beim Signieren.
- [ ] **Speicher und Abgleich:** gespeicherte Mailtexte nach dem Beitritt, neuere Datensätze in
  älteren Versionen, OAuth-Token, KI-Zugriff nach dem Zuordnen, KI-Anfragen in langen Gesprächen,
  bestätigte Serveränderung, KI-Schlüssel.
- [x] **Bibliotheken:** lettre 0.11.26 (RUSTSEC-2026-0665 bis -0669); parse5 und css-what der
  Desktop-Tests.

## Nicht in dieser Stufe

Alles aus Stufe 30 (automatische Updates, Ton, Verbindungsanzeige, Entwurfskarte).

## Ergebnis

Folgt.
