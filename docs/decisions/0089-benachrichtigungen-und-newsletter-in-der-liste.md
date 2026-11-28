# 0089 — Benachrichtigungen und Newsletter sehen in der Liste anders aus als Mails von Personen

- **Datum:** 28.11.2026
- **Anlass:** Stufe 24, Punkt 1. Rückmeldung zu 0.1.4: „in der spalte posteingang oder alle
  posteingänge müssen die benachrichtigungen von den mails besser unterscheiden.“ Die Einordnung
  aus Stufe 9 (Personen, Benachrichtigungen, Newsletter, ohne KI; 0016, 0020) wirkte in der Liste
  nur über die Bündel. Eine einzelne Benachrichtigung (z. B. „Calendar – Notification 9224“) sah
  aus wie die Mail einer Person. Vorschlag vom 26.11. (Symbol vor dem Absender, ruhiger, ungelesen
  am Punkt, Personen bleiben kräftig, Bündelzeile genauso), bestätigt am 28.11.
- **Status:** umgesetzt von der ausführenden Sitzung nach dem bestätigten Vorschlag. Was die
  Sitzung selbst festgelegt hat, steht unten unter „Festgelegt“. **Ergänzt** 0016 und 0020
  (Einordnung, Bündel), 0072 (Markenspalte) und 0084 (Zeilen, Auswahl). Punkt 2 der Stufe (die
  Marke „In Personen · Warum hier?“ im Lesebereich) bleibt unverändert.
- **Code:** `app/src/features/comfort/rowCategory.tsx` (neu: `rowCategoryOf`,
  `withRowCategories`, `useRowCategories`, `senderTone`, `subjectTone`, `CategoryIcon`,
  `CATEGORY_ICONS`), `features/messages/MessageRow.tsx` (`RowDecoration.category`, Name der
  Zeile, Absender- und Betreffzelle in Zeilen und Tabelle), `features/comfort/InboxListRows.tsx`
  (Bündelzeile), `features/comfort/queries.ts` (`useInboxSettings(enabled)`, Neuladen bei
  `inboxChanged`), `features/mail/MailView.tsx` und `features/unified/UnifiedInbox.tsx`
  (Verdrahtung), Texte `comfort.rowCategory.*` in `i18n/en.ts` und `de.ts`.
- **Tests:** Vitest `category-rows.test.tsx` (neu: Symbol, Gewichte und Farben je Kategorie und
  Zustand, Name der Zeile, wichtige Absender, Kategorien aus und wieder an, Bündelzeile und ihre
  Mitglieder, Tabelle, schmale Zeilen komfortabel und kompakt, Gespräche, „Nur ungelesene“, Ordner
  außerhalb des Posteingangs, vereinter Posteingang mit Kontostreifen, axe), `contrast.test.ts`
  (Paare der Stufe 24), `reading.test.tsx` (`get_inbox_settings` als lesender Aufruf); Desktop
  `stage24-categories.e2e.mjs` (neu, Deutsch, hell und dunkel, 1440 × 900),
  `stage22-ui.e2e.mjs` (Abstand Markenspalte bis Absenderspalte mit Symbol).

## Entscheidung

**1. Symbol vor dem Absender.** Zeilen der Kategorie Benachrichtigung bekommen eine Glocke, Zeilen
der Kategorie Newsletter eine Zeitung (Lucide `Bell`, `Newspaper`, dieselben wie bisher auf der
Bündelzeile). Es steht in der Spalte des Absenders vor dem Namen, 8 px Abstand, so groß und fein
wie die anderen Symbole der Zeile (`--ui-icon-small`, 16 px, Strich 1,75) in `text-tertiary`. In
der Tabelle steht es in der Zelle „Absender“ vor dem Namen. Sein Tooltip nennt die Kategorie.

**2. Ruhiger Stil.** Absender in `text-secondary` und normal (400), auch ungelesen; Betreff nie
fett: ungelesen in `text-primary`, gelesen in `text-secondary`; Vorschau wie immer `text-tertiary`.
Ungelesen zeigt der Punkt in der Markenspalte wie bisher. Damit ungelesen nicht nur am Punkt
hängt (er weicht beim Überfahren und in der Mehrfachauswahl dem Kästchen, 0072), bleibt der
Betreff ungelesener Zeilen in der Primärfarbe; der zugängliche Name sagt „Ungelesen“.

**3. Personen und wichtige Absender bleiben kräftig.** Mails von Personen und noch nicht
eingeordnete Mails (Kategorie `null`, „wie eine Person“) sehen aus wie bisher (Absender ungelesen
fett, sonst halbfett; Betreff ungelesen halbfett). Mails wichtiger Absender (Block „Priorität“,
`important`) bleiben kräftig und ohne Symbol, gleich welcher Kategorie: Wer einen Absender
wichtig macht, will seine Mails sehen; so melden sie sich auch (0020).

**4. Bündelzeile.** Dasselbe Symbol (jetzt in `text-tertiary` statt `text-secondary`) und derselbe
Stil: der Name („Benachrichtigungen“, „Newsletter“) in `text-secondary`, normal, auch mit
ungelesenen Mitgliedern. Ungelesen zeigen der Punkt, der Zähler („3 · 2 neu“) und die Chips der
Absender mit ungelesenen Mails (`text-primary`, nicht mehr mittel; die übrigen `text-secondary`).
Aufgeklappt sind die Mitglieder Zeilen ihrer Kategorie, also ruhig mit Symbol.

**5. Wo.** In jeder Liste des Posteingangs eines Kontos und des vereinten Posteingangs („Alle
Posteingänge“, auch einer Kontogruppe): sortierter Posteingang mit Blöcken und Bündeln, „Nur
ungelesene“, „Ungelesene zuerst“, andere Sortierung, Schnellfilter; als Zeilen (breit, schmal,
komfortabel, kompakt) und als Tabelle. Andere Ordner, Ansichten (Später, Markiert, …) und
Suchergebnisse bleiben, wie sie sind: Dort gibt es keine Einordnung des Posteingangs.

**6. Nur mit Einordnung.** Hat der Nutzer „Posteingang sortieren“ ausgeschaltet, ändert sich
nichts: kein Symbol, kein ruhiger Stil, nichts im Namen der Zeile. Solange die Einstellung nicht
geladen ist (oder nicht geladen werden kann), gilt dasselbe. Die Einstellung kommt aus
`getInboxSettings`; da der Kern beim Speichern `inboxChanged` sendet, lädt die Oberfläche sie dann
mit den Listen neu.

**7. Zugänglich, nicht nur Farbe.** Das Symbol trägt Bedeutung. Der zugängliche Name der Zeile
sagt die Kategorie in Worten, nach dem Zustand und vor dem Absender, in der Reihenfolge des
Bildes: „Ungelesen, Benachrichtigung, Google Kalender, Erinnerung: …“ bzw. „Newsletter, heise
online, …“ (neue Texte `comfort.rowCategory.notification` „Benachrichtigung“/„Notification“ und
`…newsletter` „Newsletter“; die vorhandenen Kategorietexte stehen in der Mehrzahl). Die
Bündelzeile nennt ihre Kategorie schon in ihrem Namen.

## Festgelegt

- **Gesprächszeilen** (Konversationsansicht, 0039) nehmen die Kategorie ihrer Zeilenmail, der
  neuesten Mail des Gesprächs im Posteingang. Nach genau dieser Mail bündelt der Kern das Gespräch
  schon (`sorted_inbox`, `BundleItem::category`), es braucht keine neuen Daten. Antwortet eine
  Person in einem Gespräch, das als Benachrichtigung begann, ist ihre Antwort die neueste Mail und
  die Zeile wird kräftig. Die aufgeklappten Mails eines Gesprächs (Kindzeilen, 0049) bleiben, wie
  sie sind.
- **Angepinnte, zurückgekommene und erinnerte Mails** oben in ihren Blöcken folgen ihrer
  Kategorie wie jede Zeile; nur „wichtig“ hebt den ruhigen Stil auf.
- **Auswahl:** In der gefüllten Auswahl (0084) werden Absender, Betreff und Symbol wie jede Schrift
  der Zeile `text-on-accent`; der Unterschied bleibt im Gewicht. Gemessen im Desktop-Test:
  5,5 : 1 (hell) und 5,2 : 1 (dunkel) auf `accent-fill`. In der neutralen Auswahl, beim Überfahren,
  auf der Karte eines aufgeklappten Bündels und im Block „Priorität“ gelten die Paare aus
  `contrast.test.ts` (Text 4,5 : 1, Symbole 3 : 1, in allen Farbthemen hell und dunkel).
- **Kontostreifen** in gemischten Listen bleibt unverändert am rechten Rand.

## Verworfen

- **Eine Farbe je Kategorie** (z. B. Symbol oder Absender getönt): fünf Farbthemen und die
  Kontofarben machen die Liste sonst bunt; die Kategorie wäre an Farbe gebunden.
- **Kleinere oder eingerückte Zeilen:** würde die Zeilenhöhe und die Ausrichtung der Liste brechen
  (0071, 0084).
- **Kategorie aus dem ganzen Gespräch** („Person, wenn irgendeine Mail von einer Person ist“):
  bräuchte eine neue Abfrage über alle Mails jedes Gesprächs, und Zeile und Bündel könnten sich
  widersprechen.
