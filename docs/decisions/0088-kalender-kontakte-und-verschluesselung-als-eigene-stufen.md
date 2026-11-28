# 0088 — Kalender, Kontakte und Verschlüsselung kommen als eigene Stufen

- **Datum:** 28.11.2026
- **Anlass:** Ideenrunde zu 0.1.5 (Stufe 24). Der Mensch hat aus den größeren Vorhaben zwei
  gewählt: Kalender und Kontakte mit dem Server abgleichen (CalDAV/CardDAV) sowie Verschlüsseln
  und Signieren (S/MIME, PGP). Beide standen bisher unter „Nicht in Version 1“ (SPEC, 0032).
- **Status:** vom Menschen entschieden. **Ändert** 0032 (Abschnitt „Nicht in Version 1“) für diese
  beiden Punkte.

## Entscheidung

- Beide Vorhaben werden je eine eigene Stufe nach 0.1.5 (Stufe 24). Sie bekommen ihren Auftrag,
  wenn sie dran sind; bis dahin steht in `docs/PLAN.md` nur die Zeile.
- Die Grundsätze gelten unverändert: keine Verbindung außer zu Servern, die der Nutzer eingerichtet
  hat; Schlüssel und Passwörter nur im System-Schlüsselbund; nichts davon im Einstellungs-Sync
  ohne eigene Entscheidung.

## Offen für die Aufträge

- Kalender und Kontakte: welche Anbieter zuerst (iCloud, Nextcloud, mailbox.org, Fastmail;
  Google und Microsoft haben eigene Schnittstellen), ob nur Kontakte und Termine lesen oder auch
  schreiben, wie viel Kalender die App zeigt (Tagesübersicht, keine volle Kalender-App).
- Verschlüsseln und Signieren: S/MIME, PGP oder beides; woher die Schlüssel kommen (Datei,
  Schlüsselbund, eigener Schlüssel erzeugen); wie öffentliche Schlüssel anderer gefunden werden,
  ohne Verbindung zu Schlüsselservern, die der Nutzer nicht eingerichtet hat.
