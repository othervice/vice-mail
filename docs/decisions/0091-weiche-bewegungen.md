# 0091 — Weiche Bewegungen: was die Liste verlässt, gleitet hinaus; Ordner, Karte und Zähler bewegen sich ruhig

- **Datum:** 28.11.2026
- **Anlass:** Stufe 24, Punkt 5 (gewählt am 28.11.2026 aus der Ideenliste): „Archivierte, gelöschte
  und verschobene Mails gleiten aus der Liste und die Lücke schließt sich; Ordner klappen weich auf;
  die Karte für neue Mails gleitet herein; Zähler wechseln ohne Sprung. ‚Bewegung reduzieren‘ im
  System schaltet alles ab (Barrierefreiheit). Die Leistungsziele gelten weiter (sichtbare Reaktion
  unter 100 ms, Scrollen mit 60 Bildern pro Sekunde).“ Der Mensch legt Wert darauf, dass sich die
  App so gepflegt anfühlt wie Apple Mail, Spark, Canary und Mailbird.
- **Status:** umgesetzt von der ausführenden Sitzung. **Ändert** die Prüfung aus Stufe 8
  („Bewegung“: bis dahin nur Farbübergänge) und ergänzt die Regel aus `docs/DESIGN.md` („Bewegung
  nur, wenn sie zeigt, wohin etwas geht: Panel schiebt herein, entfernte Zeile klappt zu“), die bis
  hierher nirgends umgesetzt war. Das Wischen selbst steht in 0090.
- **Code:** neu `app/src/components/motion.ts` (Dauern aus den Tokens, `animate`, `removeAfter`,
  `motionCopy`), `components/flip.ts` (Seitenleiste), `components/useCountMotion.ts` (Zähler),
  `features/messages/motion.ts` (Kopien verlassender Zeilen), `features/composer/cardMotion.ts`;
  geändert `features/messages/MessageList.tsx` (`advancePast` → `leaveWithMotion`, `glide`, Ebene
  `list-leaving`), `features/actions/useActionController.ts` (`snoozeLeaves`, `snoozeLeaving`),
  `FolderActions.tsx`, `features/mail/MailView.tsx`, `features/unified/MixedActions.tsx`,
  `UnifiedInbox.tsx`, `features/layout/sidebarFolds.ts`, `stores/ui.ts` (`toggleMailbox`),
  `app/SidebarColumn.tsx`, `features/composer/Composer.tsx` (`ComposerHost`, `ComposerFrame`),
  `features/mailboxes/MailboxTree.tsx` (`UnreadCount`), `app/IconRail.tsx` (`RailCount`),
  `app/AllAccountsTree.tsx` (`StatusCount`), `styles/app.css`.
- **Tests:** Vitest `motion.test.tsx` (geänderte Regeln, siehe 1), `swipe.test.tsx` (Kopie und
  Gleiten beim Wischen und beim Archivieren per Taste, Zurückstellen im Posteingang, nichts unter
  „Bewegung reduzieren“), neu `smooth-motion.test.tsx` (Dauern, Seitenleiste, Karte mit Verkleinern
  und Schließen, Zähler); Desktop `swipe-motion.e2e.mjs`, dazu gelaufen `actions.e2e.mjs`,
  `conversations.e2e.mjs`, `context-menu.e2e.mjs`, `stage23-sidebar.e2e.mjs`, `compose.e2e.mjs`,
  `stage23-drag.e2e.mjs`.

## Entscheidung

**1. Ein Satz Bewegung, an einer Stelle.** Drei Dauern und eine Kurve, die Tokens aus Stufe 8:
`--ui-duration-fast` 120 ms (Zähler, Farben), `--ui-duration-base` 180 ms (Zeilen, Seitenleiste,
Zurückfedern, Karte hinaus), `--ui-duration-slow` 240 ms (Karte herein), `--ui-ease-out`. Übergänge
im Stylesheet nehmen nur diese Tokens; Animationen per Skript laufen nur über
`components/motion.ts` (Web Animations API), das die Tokens liest. `motion.test.tsx` hält das
fest: Klassen nur `transition-colors` und `transition-transform`, `transition:` im Stylesheet nur
mit Token-Dauer und -Kurve, `.animate(` nur in `motion.ts`, kein `@keyframes`, kein weiches
Rollen.

**2. „Bewegung reduzieren“ schaltet alles ab.** Die App folgt wie bisher der Einstellung des
Systems (`prefers-reduced-motion`; macOS „Bewegung reduzieren“, Windows „Animationseffekte“), ohne
eigenen Schalter (Stufe 8). Darunter sind die Dauern 0 (`tokens.css`), die Regel in `app.css`
schaltet jede CSS-Animation ab, und `motion.ts` startet nichts (es fragt die Medienabfrage und die
Tokens). Gewischt wird trotzdem: Die Zeile folgt den Fingern, beim Loslassen springt sie zurück
oder geht, ohne Gleiten.

**3. Nichts wartet auf eine Bewegung.** Was sie zeigt, ist im DOM schon geschehen: Eine
archivierte Zeile ist sofort aus der Liste (Auswahl, Tastatur, Screenreader haben die neue Liste),
die nächste Mail hat den Cursor wie bisher (sichtbare Reaktion unter 100 ms). Was sich bewegt, nimmt
keine Zeiger-Ereignisse; was hinausgleitet, ist eine Kopie (`motionCopy`: ohne ids, Rollen und
Test-ids, `inert`, für Screenreader verborgen, Stil per CSSOM wegen der CSP). Eine Seite, die die
Engine für verborgen hält (verdecktes Fenster, gesperrter Bildschirm), bekommt keine Bilder; jede
Animation endet trotzdem nach ihrer Zeit (ein Timer schließt sie ab), Kopien gehen spätestens 200 ms
danach.

**4. Liste: hinausgleiten, Lücke schließt sich.** Zeilen, die wegen einer Aktion des Nutzers in
diesem Fenster gehen (Archivieren, Löschen, Verschieben, Spam, Zurückstellen im Posteingang,
Wischen, Ziehen auf einen Ordner), laufen alle über `advancePast` der Liste. Dort entstehen für die
gezeichneten unter ihnen Kopien in einer eigenen Ebene (`list-leaving`), die in `base` ein Stück
nach links gleiten (48 px, wie Archivieren wischt) und dabei ausblenden; eine gewischte Zeile gleitet
von dort, wo die Finger sie ließen, bis ans Ende der Zeile. Zugleich trägt die Liste für `base` +
60 ms `data-list-glide`: Die Zeilen, die der Virtualisierer über `transform` setzt, gleiten an ihren
neuen Platz statt zu springen. Mit der virtualisierten Liste (Ziel 500.000 Mails) verträgt sich das:
Kopiert werden nur gezeichnete Zeilen (sichtbar plus Vorrat, ein paar Dutzend), die Positionen
bleiben die des Virtualisierers, nichts wird gemessen. Gehen Zeilen über dem sichtbaren Teil, hält
die Liste ihren ersten sichtbaren Eintrag fest wie bisher und gleitet nicht (sonst liefen die Zeilen
erst weg und dann zurück). Neue Zeilenhöhen (Dichte, Textgröße, ein- oder mehrzeilig) beenden das
Gleiten sofort, die Zeilen springen wie bisher. Auch das Gleiten endet nach seiner Zeit, wenn die
Engine keine Bilder liefert (siehe 3): Mit `data-list-glide` geht, stellt `endGlide` Zeilen, die
noch unterwegs sind, an ihren Platz; ein CSS-Übergang liefe über seine Regel hinaus weiter, und die
Zeilen blieben (auch für Klicks) dort, wo sie anfingen (Nachtrag nach dem Zusammenführen von Stufe
24, gefunden von `columns.e2e.mjs`).

**5. Abgleich bleibt ruhig.** Was der Abgleich ändert (neue Mail, anderswo gelesen oder
verschoben), erscheint und geht ohne Bewegung; ebenso eine Zeile, die „Rückgängig“ zurückbringt.

**6. Zurückstellen verlässt den Posteingang sofort.** Posteingänge und vereinte Posteingänge
lassen zurückgestellte Mails weg; bisher verschwanden die Zeilen erst beim Neuladen. Jetzt gehen
sie wie archivierte sofort (nächste Mail, hinausgleiten) und bleiben verborgen, bis die Liste neu
geladen ist; schlägt das Zurückstellen fehl, kommen sie damit zurück. In anderen Ansichten
(Ordner, Später, Suche, „Alle Konten“-Ansichten außer dem Posteingang) bleiben sie wie bisher.

**7. Aufklappen in der Liste.** Klappt der Nutzer ein Gespräch oder ein Bündel auf oder zu
(Pfeil, → und ←, Klick auf das Bündel), gleiten die Zeilen darunter an ihren Platz, und die Zeilen,
die dabei erscheinen, blenden ein.

**8. Seitenleiste.** „Alle Konten“, „Favoriten“, Konten, „Mehr“, „Weitere Ordner“ und
Unterordner sind flache Bäume (0085). Öffnet oder schließt der Nutzer einen Teil, merkt sich die
Spalte vorher, wo jede Zeile steht; nach dem Rendern gleiten verschobene Zeilen von dort an ihren
neuen Platz, neue blenden ein (4 px von oben), alles in `base`. Was zuklappt, ist sofort weg, die
Zeilen darunter schließen die Lücke. Nur auf Handlungen des Nutzers (`setFold`, `toggleMailbox`),
nicht beim Laden oder wenn ein anderes Gerät etwas ändert.

**9. Karte für neue Mails (0086).** Sie gleitet beim Öffnen von etwas unten und etwas kleiner
herein (`slow`), einmal je Entwurf, auch wenn erst „Wird geladen …“ und dann das Formular kommt.
Beim Schließen sinkt eine Kopie ein Stück und blendet aus (`base`). Verkleinern: Die Karte ist
sofort die Leiste, eine Kopie der großen Karte schrumpft zur Ecke unten rechts, die Leiste schiebt
sich von unten herein; zurück gleitet die Karte aus der Ecke. Im eigenen Fenster bewegt sich nichts.

**10. Zähler.** Ändert sich eine Zahl in der Seitenleiste oder der schmalen Leiste (ungelesen,
Aktivität, Ausgang), blendet die neue Zahl in `fast` aus einem leichten Versatz nach unten ein;
beim ersten Erscheinen nicht.

## Leistung

Gescrollt wird wie bisher ohne Animation: Die Zeilen tragen eine Übergangsregel nur während
`data-list-glide`. Der `wheel`-Listener des Wischens ist nicht passiv (sonst ließe sich eine
waagrechte Geste nicht vom Browser fernhalten); WebKit und Chromium warten darauf nur beim ersten
Ereignis einer Geste, und er tut je Ereignis eine feste, kleine Arbeit (keine Messung des Layouts,
kein Rendern). Gemessen mit `perf.e2e.mjs` im Debug-Build (`docs/testing/performance.md`, Stufe
24): Scrollen 59,9 / 59,8 Bilder pro Sekunde wie vorher, Archivieren bis gezeichnet 45 ms (vorher
36 ms), die übrigen Aktionen unverändert. Die Dauern liest `motion.ts` einmal aus den Tokens; bei
jeder Animation neu gelesen, erzwangen sie gleich nach dem Archivieren einen Stil-Durchgang (83 ms
bis gezeichnet im ersten Lauf).

## Verworfen

- **Zeilen erst nach der Animation aus den Daten nehmen** (die Zeile bleibt 180 ms in der Liste):
  Auswahl, Cursor, `aria-setsize` und die Virtualisierung hätten für diese Zeit eine Liste, die es
  nicht mehr gibt; Tastatureingaben in der Zeit liefen auf die gehende Zeile.
- **Höhe animieren** (Zeile klappt auf null zusammen): Die Zeilen haben feste Höhen aus den Tokens,
  der Virtualisierer müsste sie messen; `transform` und Deckkraft laufen ohne Layout.
- **Eigener Schalter „Bewegung“ in der App:** Die Einstellung des Systems gilt (Stufe 8).
- **Weiches Scrollen beim Springen zur nächsten Mail:** Es verzögert, was die Tastatur zeigt.

## Ungeprüft

- **Echter Bildschirm mit Bildern pro Sekunde:** Die Desktop-Tests laufen auf dem Mac mini hinter
  dem Sperrbildschirm, wo WebKit keine Bilder rechnet; geprüft sind der Ablauf (Kopie, Gleiten,
  Aufräumen, Fokus, Rückgängig) und die Bildschirmfotos (Animationen abgeschlossen). Wie sich die
  Bewegungen anfühlen, bleibt ein Test von Hand (Mac) und `docs/testing/windows-checklist.md`,
  Abschnitt 26 (Windows).
