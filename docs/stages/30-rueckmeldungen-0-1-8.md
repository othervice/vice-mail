# Stufe 30 — Rückmeldungen zu 0.1.8

**Ziel:** Rückmeldungen und Wünsche zu 0.1.8 sammeln und gesammelt als 0.1.9 umsetzen.

**Anlass:** Test von 0.1.8 ab 09.12.2026. Wie bisher: erst alles sammeln, gebaut wird erst, wenn
der Mensch sagt, dass die Liste vollständig ist.

**Stand:** Sammeln (seit 10.12.2026).

## Rückmeldungen

### 1 — Updates installieren sich nicht von selbst

- Gemeldet (10.12.): „Anscheinend geht auch das Auto Update nicht richtig. Oft gibt es zwar ein
  Update das aber nicht automatisch installiert wird.“
- Stand (Durchsicht des Codes am 10.12.):
  - Seit Stufe 15 (0037) nur mit Zustimmung gebaut: Die App sucht nur mit eingeschaltetem
    Schalter „Automatisch nach Updates suchen“, höchstens einmal am Tag. Laden und Installieren
    gibt es nur per Klick. Die Karte unten links meldet „Version X ist verfügbar“, „Anzeigen“
    führt zu Einstellungen → Über, dort „Update herunterladen“ und dann „Neu starten und
    installieren“.
  - Fehler: Hat die App einmal ein Update gefunden, sucht sie nicht wieder, solange sie läuft.
    `automatic_update_check` überspringt die Zustände „verfügbar“ und „bereit“. Seit Stufe 21
    läuft die App nach dem Schließen des Fensters im Hintergrund weiter und wird selten
    beendet. Bei Releases im Abstand von wenigen Tagen bietet sie deshalb oft eine schon
    überholte Version an. Wer sie installiert, bekommt gleich das nächste Update angeboten. Ein
    geladenes, nicht installiertes Update bleibt genauso stehen.
  - Auf dem Mac ist jede Version nur ad hoc signiert. Nach jedem Update fragt macOS einmal nach
    dem Schlüsselbund. Erst die Apple-Signatur (offen) behebt das.
- Entschieden (10.12., Vorschlag angenommen):
  - Ein Schalter „Updates automatisch installieren“ statt „Automatisch nach Updates suchen“. Wer
    das automatische Suchen eingeschaltet hat, hat ihn an. Die App sucht beim Start und dann alle
    6 Stunden.
  - Eine gefundene Version lädt die App im Hintergrund und prüft die Signatur. Eine neuere
    Version ersetzt eine gefundene oder geladene ältere.
  - Installiert wird beim Beenden der App. Läuft sie im Hintergrund ohne offenes Fenster, und
    es läuft kein Versand und kein Entwurf ist offen, installiert sie von selbst und läuft danach
    wieder im Hintergrund.
  - Ist ein Fenster offen, zeigt die Karte unten links „Version X ist bereit“ mit „Jetzt neu
    starten“ und „Später“.
  - Auf dem Mac kommt danach weiter die Frage nach dem Schlüsselbund. Bei einer Installation im
    Hintergrund wartet sie, bis jemand am Rechner ist. Bis dahin kann die App keine Mails holen.
  - Mit ausgeschaltetem Schalter bleibt es bei „Jetzt suchen“ und den Klicks wie bisher.

### 2 — Kurzer, dezenter Ton bei neuer Mail

- Gewünscht (10.12.): „Dann sollte es einen kurzen dezenten Ton geben wenn neue mails verfügbar
  sind.“
- Stand: Einen Ton gibt es seit Stufe 16, seit Stufe 18 kommt er mit dem Popup. Er steht unter
  Einstellungen → Benachrichtigungen → Ton, ist standardmäßig an und auf „Standard“ gestellt. Das
  ist auf dem Mac der Warnton des Systems (`NSBeep`), auf Windows der Benachrichtigungston.
  - Er kommt nur mit einer Ankündigung: neue ungelesene Mail im Posteingang von Personen oder
    wichtigen Absendern. Benachrichtigungen und Newsletter sind standardmäßig aus.
  - Keinen Ton gibt es in Ruhezeiten, bei Pause, für stumme Konten und beim ersten Abgleich
    eines Kontos.
  - Ob der Ton hörbar ist, wurde nie geprüft (Stufen 16 und 18: ungeprüft).
- Nachgefragt (10.12.): Das Popup kommt. Ob ein Ton kommt, ist unklar; der Mensch achtet
  darauf. Vor dem Bauen prüfen, ob der Ton beim Popup auf dem Mac wirklich abgespielt wird.
- Vorschlag:
  - Ein eigener kurzer, leiser Ton der App wird neuer Standard, auf Mac und Windows gleich. Er
    wird selbst erzeugt, es gibt also keine Lizenzfrage. Die Systemtöne bleiben wählbar.
  - Er kommt bei jeder neuen ungelesenen Mail im Posteingang, auch ohne Popup (z. B. bei
    Newslettern), höchstens einmal je Abgleich. Ruhezeiten, Pause und stumme Konten gelten
    weiter.
  - Neben der Auswahl ein Knopf „Anhören“.
  - Ein Desktop-Test prüft, dass der Ton bei neuer Mail abgespielt wird. Ob er hörbar und
    dezent ist, prüft der Mensch.
