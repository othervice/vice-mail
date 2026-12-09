# Stufe 29 — Rückmeldungen zu 0.1.7

**Ziel:** Rückmeldungen und Wünsche zu 0.1.7 sammeln und gesammelt als 0.1.8 umsetzen.

**Anlass:** Test von 0.1.7 ab 06.12.2026. Wie bisher: erst alles sammeln, gebaut wird erst, wenn
der Mensch sagt, dass die Liste vollständig ist („los“).

**Stand:** Fertig am 09.12.2026, veröffentlicht als 0.1.8. Die Liste war vollständig mit
„ne das reicht für 0.1.8, bauen und live stellen“ (09.12.); die Vorschläge zu Punkt 1 und 2
galten damit als entschieden.

## Rückmeldungen

### 1 — Absenderadresse im Composer per Dropdown wählen

- Gewünscht (08.12.): „wenn ich eine neue mail schreibe möchte ich ein dropdown haben wo ich meine
  absender addresen wählen kann.“
- Stand: Der Composer hat eine Zeile „Von“ (Stufe 23, 0086). Ihr Menü listet aber nur die
  Identitäten des Kontos, in dem die Mail angefangen wurde. Hat jedes Konto eine Adresse, steht
  dort ein fester Chip ohne Menü. Eine neue Mail nimmt das gerade gewählte Konto. Weitere
  Adressen je Konto gibt es unter Einstellungen → Konten → Identitäten.
- Entschieden (09.12., Vorschlag ohne Einwand übernommen; Entscheidung 0097):
  - „Von“ ist immer ein Dropdown, sobald es insgesamt mehr als eine Absenderadresse gibt. Es
    zeigt alle Adressen aller Konten, nach Konto gruppiert mit der Kontofarbe.
  - Wählt man eine Adresse eines anderen Kontos, wechselt der Entwurf das Konto: Er geht über
    dessen Server raus, die Kopie landet in dessen Gesendet-Ordner, und der Entwurf zieht in
    dessen Entwürfe um (der alte Entwurf auf dem bisherigen Server wird entfernt).
  - Die Signatur folgt der neuen Adresse, außer man hat im Entwurf selbst eine gewählt.
  - Konten, die nur lesen dürfen, stehen im Menü, sind aber nicht wählbar, mit dem Hinweis, wo
    man Schreiben erlaubt.
  - Gilt für neue Mails, Antworten und Weiterleitungen. Eine Antwort nimmt weiter die Adresse,
    an die die Mail ging.

### 2 — Dropdowns gehen nach oben auf und aus dem Fenster raus

- Gemeldet (09.12.): „wenn ich in vicemail oben im header zb die mail addressen auswähle geht ein
  drop down auf das auf. das geht nach oben auf und aus dem bildschirm raus, check mal die ganzen
  menüs.“ Welches Menü genau, ist noch offen (Composer „Von“ oder Kopf des Hauptfensters).
- Stand (Durchsicht des Codes am 09.12., noch nicht nachgestellt): Die Menüs platzieren sich auf
  drei verschiedene Arten.
  - Rechtsklick-Menüs (`components/ContextMenu.tsx`, `placeMenu`) liegen fest im Fenster, klappen
    an den Rändern um und bleiben drin.
  - Die „…“-Menüs und die Menüs im Composer (`OverflowMenu`, `ComposerMenu`, Hook
    `useMenuPlacement`) liegen im Seitenfluss unter ihrem Knopf. Den Platz messen sie am Fenster,
    beschnitten um jede umgebende Spalte, die abschneidet oder scrollt. Ist darunter weniger
    Platz als darüber, gehen sie nach oben auf. In einem flachen Kopfbereich oder einer kurzen
    Scrollspalte kann das falsch ausfallen. Die Mindesthöhe von 96 px schiebt das Menü dann über
    den Fensterrand.
  - Die Auswahlmenüs (`components/ChoiceMenu.tsx`) gehen immer nach unten auf, ohne Prüfung, und
    können unten aus dem Fenster laufen. Zwei Wähler am Fuß des Composers (Signatur,
    Nachfassen) gehen immer nach oben auf.
- Entschieden (09.12., Entscheidung 0098): Alle Menüs nutzen eine gemeinsame Platzierung wie die
  Rechtsklick-Menüs. Sie liegen über allem, rechnen am Fenster statt an den Spalten und gehen nach unten auf, nach oben nur,
  wenn dort mehr Platz ist. Sie bleiben immer im Fenster, ein langes Menü scrollt in sich. Ein
  Desktop-Test öffnet jedes Menü der App im kleinen (900 × 600) und im großen Fenster und prüft,
  dass es ganz im Fenster liegt.

## Ergebnis

Erledigt am 09.12.2026, ergibt 0.1.8. Entscheidungen 0097 und 0098. Zwei Subagenten in eigenen
Worktrees, danach in `main` zusammengeführt.

- **1 (0097):** Zwei neue Commands. `listSenderAddresses` liefert alle Konten in der Reihenfolge der
  Seitenleiste mit Name, Farbe, Schreibrecht und Identitäten (Standard zuerst).
  `setDraftSender(draft, identity)` setzt den Absender. `saveDraft` lehnt eine Identität eines
  anderen Kontos weiter ab, damit ein veralteter Speichervorgang nie versehentlich umzieht.
  - Der Umzug ist eine Speicher-Transaktion (`Store::move_draft`). Der Entwurf bekommt die
    Identität des neuen Kontos und eine neue Message-ID in dessen Domain. Inhalt, Anhänge, Zitat,
    In-Reply-To/References, Signaturwahl und Sendeoptionen bleiben.
  - Im alten Konto werden wartende Speichervorgänge abgebrochen und die Kopie in Entwürfe über
    dessen Outbox entfernt (sichtbar als Vorgang). Eine Kopie, die noch unterwegs war, wird nach
    dem Ankommen wieder entfernt: `appended` nimmt eine Kopie nur noch an, wenn der Entwurf noch in
    diesem Konto mit derselben Message-ID liegt.
  - Das Original einer umgezogenen Antwort bleibt in seinem Konto: `OriginalRef::account` lässt
    `\Answered`/`$Forwarded` und „Senden und archivieren“ dort wirken. Das wird übersprungen, wenn
    dieses Konto nicht schreiben darf.
  - Abgelehnt mit vorhandenen Fehlern: nur lesendes Ziel (`read_only`), Entwurf wird gesendet oder
    ist geplant (`send_in_progress`), unbekannte Identität (`invalid_argument`).
  - Oberfläche: „Von“ gruppiert nach Konto mit Farbquadrat, nur lesende Konten ausgegraut mit
    Hinweis, Fehler unter „Von“ mit Weg zu den Kontoeinstellungen. `ComposerMenu` kann Gruppen mit
    Farbmarke und Hinweis.
- **2 (0098):** Ursache: Die Menüs in der Kopfleiste (Kontoauswahl „Alle Posteingänge ▾“/„Privat…
  ▾“, Ansichtsmenü, „Listenoptionen“, „Weitere Aktionen“, Export der Kontakte) lagen in einem
  Bereich, der alles unter sich abschneidet. Bekam ein Eintrag den Fokus, scrollte der Browser
  diesen Bereich, und Kopfleiste samt Menü rutschten nach oben aus dem Fenster. Auf dem Stand von
  0.1.7 nachgestellt. Außerdem gefunden: Die Bildlaufleiste der Seitenleiste verdeckte den Rand
  ihrer Menüs. Im kleinen Fenster liefen das Feld für die Erinnerungszeit und die Vorlagenliste
  rechts hinaus. Die Empfängervorschläge wurden abgeschnitten.
  - Eine gemeinsame Platzierung (`app/src/components/floating.ts`) für alle Menüs, Aufklapplisten,
    Vorschläge und kleinen Felder: in `document.body`, Lage über CSS-Variablen (CSP ohne
    Stilattribute), gemessen am Fenster. Nach unten, nach oben nur, wenn unten zu wenig und oben
    mehr Platz ist. Höhe begrenzt, langes Menü scrollt, 8 px Abstand zum Rand. Beim Scrollen folgt
    das Menü seinem Knopf und schließt, wenn der Knopf verschwindet.
  - Ein Klick in ein Menü zählt nicht als Klick außerhalb (Composer, überlagerte Seitenleiste,
    Umleiten-Dialog, Suchfeld). Tasten in einem Composer-Menü erreichen die Liste nicht.
  - `useMenuPlacement.ts` entfernt. Rechtsklick-Menüs, Tooltips und Dialoge unverändert.
- Nebenbei: Neue Advisories zu serde_json (RUSTSEC-2026-0649, -0650, -0659): 1.0.157. Dazu serde
  1.0.230 und pin-project-lite 0.2.19, weil die alten Versionen zurückgezogen wurden.

**Geprüft:**
- Vitest: 124 Dateien, 6.680 Tests, darin `stage29-sender.test.tsx` (7) und `floating.test.tsx`
  (19, darunter 2.000 Zufallsfälle für die Platzierung).
- `scripts/check.sh` auf `8fb3e08` grün bis auf `cargo deny` (die neuen Advisories), auf
  `a4f386c` grün bis auf die Liste der Fremdlizenzen (neu erzeugt in `b743dfa`), auf `b743dfa`
  ganz grün (1.760 Rust-Tests, 6.680 Vitest, Clippy für macOS und Windows, Lizenzen,
  Advisories). GitHub-CI auf macOS und Windows grün auf `b743dfa`.
- Server-Tests gegen den lokalen Testserver: 1.874 grün auf `a4f386c`. Darin ist
  `stage29_server_tests`: Entwurf von bob zu admin umgezogen und gesendet, zugestellt von
  `admin@vicemail.test`, Kopie nur in admins Gesendet, kein Entwurf in beiden Entwürfe-Ordnern.
- Desktop: Gesamtlauf auf `8fb3e08` 54/54 Spec-Dateien grün. Darin sind:
  - `stage29-sender.e2e.mjs`: neue Mail in alice, Adresse von bob gewählt, gesendet. Danach war
    alices Entwürfe-Ordner leer, die Mail kam von bob bei alice an, die Kopie lag nur in bobs
    Gesendet.
  - `stage29-menus.e2e.mjs`: 25 Menüs bei 900 × 600 und 1440 × 900, hell und dunkel, alle ganz im
    Fenster und nicht verdeckt.

  Zwischen `8fb3e08` und `b743dfa` liegen nur die Bibliotheks-Updates und die Lizenzliste.

**Ungeprüft:**
- Alles auf Windows (Prüfliste 30.1 und 30.2), dazu WebView2, Mica und 150 % Skalierung bei den
  Menüs.
- Der Composer im eigenen Fenster: gleiche Komponente, aber nicht im Desktop-Test.
- Ein Gmail-Konto oder ein Konto, dessen Server Gesendetes selbst ablegt, als Ziel eines Umzugs.
- Eine über Konten umgezogene Antwort auf einem echten Server: Markierung und Archivieren des
  Originals sind nur in den Kern-Tests abgedeckt.
- Das Nachrücken eines offenen Menüs beim Ziehen am Fenster, und dass Tab nach dem Schließen hinter
  dem Knopf weitergeht, in echtem WebKit und WebView2 (nur Vitest).
- VoiceOver und Sprachausgabe mit dem neuen „Von“-Menü.

- Release 0.1.8 aus `b743dfa`: Update-Signaturen geprüft, `SHA256SUMS` stimmt, NSIS-Prüfsumme
  stimmt, die App aus dem Disk-Image startet als 0.1.8 mit leerem Home.

**Wartet auf:** Test von 0.1.8 auf Mac und Windows.
