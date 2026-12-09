# Stufe 29 — Rückmeldungen zu 0.1.7

**Ziel:** Rückmeldungen und Wünsche zu 0.1.7 sammeln und gesammelt als 0.1.8 umsetzen.

**Anlass:** Test von 0.1.7 ab 06.12.2026. Wie bisher: erst alles sammeln, gebaut wird erst, wenn
der Mensch sagt, dass die Liste vollständig ist („los“).

**Stand:** In Arbeit seit 09.12.2026. Die Liste ist vollständig: „ne das reicht für 0.1.8, bauen
und live stellen“ (09.12.). Die Vorschläge zu Punkt 1 und 2 gelten damit als entschieden.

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

(offen)
