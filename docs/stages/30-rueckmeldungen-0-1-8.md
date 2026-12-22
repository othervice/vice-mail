# Stufe 30 — Rückmeldungen zu 0.1.8

**Ziel:** Rückmeldungen und Wünsche zu 0.1.8 sammeln und gesammelt als 0.1.10 umsetzen (0.1.9 ist das
Fehler-Update der Stufe 31).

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

### 3 — Ständig Verbindungsprobleme

- Gemeldet (18.12.): „vicemail hat ständig verbindungsprobleme zu den servern, warum ist das so?“
- Stand: Auf dem Mac mini läuft Vice Mail nicht mit echten Konten. Protokolle gibt es nur auf
  den Rechnern des Menschen. Die Ursache ist deshalb offen. Aus dem Code:
  - Jeder vorübergehende Abbruch (Timeout, Server schließt die Verbindung, Netzwechsel,
    Aufwachen aus dem Ruhezustand) setzt das Konto sofort auf „Offline“. Die Fußzeile zeigt das
    sofort mit Wolkensymbol, auch wenn die App sich nach 1 s, 2 s, 4 s … (höchstens 2 min) von
    selbst wieder verbindet. Kurze Aussetzer, die sich selbst heilen, sehen so wie ein Problem
    aus.
  - Je Konto hält die App bis zu drei IMAP-Verbindungen offen (Abgleich, IDLE, Lesebereich), das
    Sync-Konto eine vierte. Seit Stufe 21 laufen Mac und Windows im Hintergrund weiter. Viele
    Server begrenzen die gleichzeitigen Verbindungen je Benutzer und IP, Dovecot zum Beispiel
    standardmäßig auf 10. Zwei Geräte am selben Anschluss, dazu Telefon oder Thunderbird, können
    das überschreiten. Dann lehnt der Server neue Anmeldungen ab.
  - IDLE läuft in Abschnitten von 5 Minuten. Router oder Server, die ruhende Verbindungen früher
    trennen, erzeugen regelmäßig Abbrüche.
- Nachgefragt (18.12.):
  - Mac, Windows oder beide?
  - Was steht genau da (Fußzeile „Offline“, roter Fehler, welcher Text)?
  - Alle Konten oder bestimmte Anbieter?
  - Heilt es sich von selbst?
  - Bitte Einstellungen → Über → „Diagnose exportieren …“, danach die Datei schicken. Sie enthält
    das Ende der Protokolle ohne Adressen, Servernamen und Passwörter.
- Nachtrag (18.12., vormittags): Der Mensch fragt, ob der Server einfach Probleme hat
  (`rs7-fra.serverhostgroup.com`, 162.19.222.172, Exim und Dovecot). Vom Mac mini aus
  geprüft, ohne Anmeldung, mit wenigen Verbindungen. Der Mac mini hängt am selben
  Internetanschluss wie die Rechner des Menschen, wenn die zu Hause sind:
  - HTTPS (443), POP3 mit TLS (995, „Dovecot ready“), SMTP mit TLS (465, Exim 4.100.3) und IMAP
    ohne TLS (143) antworten sofort.
  - IMAP mit TLS (993), was Vice Mail nutzt: 5 von 6 Versuchen scheitern. Die
    TCP-Verbindung steht, dann bricht der Server mitten im TLS-Aufbau ab („Connection reset by
    peer“, nach 1 s oder 9 s) oder antwortet 15 s bis 60 s lang nicht. Ein Versuch geht durch.
  - Folgerung: Es liegt am Server bzw. seinem IMAP-Dienst, nicht an Vice Mail. Offen ist, ob der
    Dienst allgemein überlastet ist oder Verbindungen je IP begrenzt. Eine Begrenzung je IP würde
    alle Geräte am selben Anschluss treffen (zwei Vice Mail im Hintergrund mit je bis zu drei
    Verbindungen pro Konto, dazu Telefon). Klären lässt sich das über den Anbieter (Limit je IP
    für Port 993, Sperre der IP, bekannte Störung) oder mit einem Test über einen Hotspot des
    Telefons.
- Unabhängig von der Ursache vorgeschlagen: Ein Konto gilt erst als „Offline“, wenn der Abbruch
  anhält (etwa länger als eine Minute oder nach dem zweiten Fehlversuch). Ein Abbruch, den die
  App in Sekunden selbst behebt, zeigt nichts an.

### 4 — Karte „ungesendeter Entwurf wartet“ unten rechts

- Gemeldet (18.12.): „dann habe ich rechts unten oft ‚ungelesener entwurf wartet‘, wie kann der
  ungelesen sein? warum kann ich den nicht gleich löschen? oder warum geht der nicht auf wenn ich
  drauf klicke.“
- Stand (Code, 18.12.):
  - Der Text heißt „1 ungesendeter Entwurf wartet.“ Die Karte (`DraftRestore` in
    `SendNotices.tsx`, Stufe 5) war gedacht für Entwürfe, die nach einem Absturz oder beim
    Beenden noch im Composer offen waren.
  - Tatsächlich bietet sie bei jedem Start alle lokalen Entwürfe an, die noch nicht gesendet
    sind (`listDrafts`, Zustand `editing`), auch die, die man bewusst geschlossen hat. Einen
    Zustand „geschlossen“ gibt es nicht. Deshalb kommt die Karte bei jedem Start wieder, auch
    nach jedem Update-Neustart.
  - Nur „Neuesten öffnen“ öffnet den Entwurf. Ein Klick auf die Karte selbst tut nichts (anders
    als bei der Popup-Karte seit 0.1.6). Löschen gibt es auf der Karte nicht, nur „Später“ für
    diese Sitzung.
- Vorschlag:
  - Die Karte kommt nur noch für einen Entwurf, der beim Beenden, Absturz oder Neustart für ein
    Update im Composer offen war. Der Kern merkt sich das pro Entwurf. Bewusst geschlossene
    Entwürfe liegen in „Entwürfe“ und melden sich nicht mehr.
  - Neuer Text: „Entwurf vom letzten Mal“ mit dem Betreff.
  - Ein Klick auf die Karte öffnet ihn.
  - Knöpfe: „Weiterschreiben“, „Löschen“ (wie im Ordner Entwürfe, auch auf dem Server, mit
    „Rückgängig“) und ×.
- Nachgefragt (18.12.): Öffnet „Neuesten öffnen“ den Entwurf, oder geht auch das nicht?
