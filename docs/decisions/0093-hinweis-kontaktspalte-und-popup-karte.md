# 0093 — Kein „Warum hier?“ ohne Sortierung, Kontaktspalte mit X, ganze Popup-Karte klickbar

- **Datum:** 02.12.2026
- **Anlass:** Stufe 27, Rückmeldungen 1, 2 und 4 zu 0.1.5. (1) Mit „Posteingang sortieren“ aus
  stand im Lesebereich weiter „In Personen · Warum hier?“ („jetzt passt eigentlich alles“, nur
  diese Ungereimtheit). (2) Die Kontaktspalte soll sich „mit einem x schließen“ lassen. (4) „auf
  den kompletten popup klicken können und die mail soll sich öffnen“.
- **Status:** umgesetzt von der ausführenden Sitzung (Worktree `wt-s27-ui`). **Ergänzt** 0020
  (Einordnung, „Warum hier?“), 0084 (Kontaktspalte) und 0051 (Popup). Standard der Sortierung,
  Meldungen, Ton und lokale Regeln mit Einordnung bleiben unverändert.
- **Code:** `app/src/features/comfort/CategoryPanel.tsx` (`CategoryPanel` fragt die Einstellung,
  `CategoryChip`), `features/comfort/InboxSettings.tsx` (leere Liste der Einordnungen),
  `features/contacts/ContactPanel.tsx` (`CloseButton`, `CONTACT_PANEL_TOGGLE_ID`),
  `app/AppToolbar.tsx` (Id des Umschalters), `components/IconButton.tsx` (`className` für den
  Platz, `data-testid`), `features/popup/NewMailPopupView.tsx` (`isCardSurfaceClick`, Klick auf
  die Karte), Texte in `i18n/en.ts` und `de.ts`.
- **Tests:** Vitest `comfort.test.tsx` (kein Chip bei Sortierung aus, zurück nach `inboxChanged`,
  kein Aufblitzen solange die Einstellung lädt, keiner bei Ladefehler, Hinweis der leeren
  Einordnungen), `new-look-reading.test.tsx` (X per Tastatur und Klick, gemerkter Zustand, Fokus,
  leere Spalte, axe), `new-mail-popup.test.tsx` (Klick auf Text, Zeit, Absender, Rand; Löschen,
  Rückgängig, Schließen und gesperrtes Löschen öffnen nichts; gelöschte Karte; verborgener
  Inhalt); Desktop `stage27-ui.e2e.mjs` (neu, Deutsch, hell und dunkel, 1440 × 900).

## Entscheidung

**1. Der Chip folgt „Posteingang sortieren“.** `CategoryPanel` zeichnet nur, solange die
Einstellung bekannt und an ist; erst dann fragt der Chip die Einordnung der Mail beim Kern ab.
Solange die Einstellung lädt, zeigt er nichts (kein Aufblitzen); lässt sie sich nicht laden, auch
nichts (Einstellungen → Posteingang zeigt den Fehler), wie die Zeilen der Liste (0089). Weil der
Chip im Lesebereich sitzt, gilt das im Hauptfenster und im eigenen Nachrichtenfenster gleich;
`inboxChanged` lädt die Einstellung in jedem Fenster neu, also kommt der Chip beim Einschalten
ohne neues Öffnen zurück. Sonst zeigt nichts die Einordnung einer einzelnen Mail (Kopfzeilen und
Quelltext nicht). Folgerichtig sagt die Beschreibung des Schalters „… Mails zeigen keine
Einordnung“, und die leere Liste „Deine Einordnungen“ verweist bei ausgeschalteter Sortierung
nicht mehr auf einen Chip, den es nicht gibt.

**2. X in der Kontaktspalte.** Oben rechts, mittig zur ersten Zeile (Name, ohne Mail der Hinweis),
der leise Knopf des Lesebereichs (`IconButton small`: 28 px, Symbol 16 px, `text-tertiary`, Hover
`hover`/`text-primary`, Tooltip), das Symbol bündig mit dem rechten Rand des Inhalts. Name
„Kontaktspalte ausblenden“ (`contactPanel.hide`, derselbe Text wie der Tooltip des Umschalters,
dessen Name „Kontaktspalte“ bleibt). Er setzt `contactPanel` im Layout des Fensters wie der
Umschalter. **Fokus:** Lag der Tastaturfokus in der Spalte (Tab und Enter auf dem X, oder ein
Klick unter Windows, wo ein Knopf beim Klick den Fokus nimmt), ginge er mit ihr verloren; er
springt auf den Umschalter in der Werkzeugleiste, von dem aus die Spalte zurückkommt. Lag er
woanders (ein Klick auf macOS fokussiert keinen Knopf, etwa während die Liste den Fokus hat),
bleibt er dort: Die Pfeiltasten der Liste sollen nach dem Schließen weiter wirken. Mit dem Fokus
zeigt der Umschalter seinen Tooltip („Kontaktspalte einblenden“), also wo die Spalte wiederkommt.

**3. Klick auf die ganze Popup-Karte.** Ein Klick auf die Fläche der Karte (Absender, Zeit,
Betreff, Ausschnitt, Konto, Grund bei nur lesendem Konto, Fehlerzeile, Rand) ruft dasselbe wie
„Lesen“ (`read_from_popup`: Hauptfenster nach vorn, Mail offen, Karte weg), nicht während „Lesen“
noch läuft. **Bedienelemente:** Die Karte prüft beim Klick, ob er in einem Bedienelement der
Karte begann (`button`, `a[href]`, Eingabefelder, `role="button"`, zwischen Ziel und Karte); dann
wirkt nur dieses. Das deckt „Löschen“, „Rückgängig“, Schließen und jedes spätere Element ab, ohne
dass jedes eigens `stopPropagation` braucht, und auch ein gesperrtes „Löschen“, das keinen eigenen
Handler ausführt. **Gelöscht:** Die Zeile „Gelöscht · …“ mit „Rückgängig“ hat keinen Klick, keine
Hand und keinen Ton; eine gelöschte Mail öffnet sich nie. **Aussehen:** über der Fläche die Hand
und ein leichter Ton (`hover`, mit `transition-colors` wie überall); über einem Knopf weichen
beide dessen Pfeil und Hover (`:has(button:hover)`), damit klar ist, was der Klick tut.
**Zugänglichkeit:** Die Karte bleibt ein `article`, benannt nach dem Absender, ohne Rolle,
`tabindex` oder Tastenhandler; kein Bedienelement liegt in einem anderen. Erwogen und verworfen:
die ganze Karte als Knopf (verschachtelte Knöpfe, ein Name aus dem ganzen Text) und „Lesen“ mit
einem über die Karte gespannten Pseudo-Element (die Fläche wäre Teil des Knopfs, sein Hover läge
über der ganzen Karte, der Tooltip der Zeit wäre verdeckt, und die Tests der Seite könnten den
Klick nicht prüfen). Tastatur und Bildschirmleser nehmen weiter „Lesen“; der Klick auf die Fläche
ist eine Abkürzung für die Maus. **Fokus:** unverändert (0051): Erscheinen und Überfahren nehmen
keinen Fokus; ein Klick auf die Fläche wirkt wie der auf „Lesen“ (`accept_first_mouse` gilt für
das ganze Fenster, der erste Klick zählt).

## Auf Windows zu prüfen

Klick auf die Fläche der Karte im Fenster mit `WS_EX_NOACTIVATE`, Hand und Ton unter WebView2, das
X der Kontaktspalte mit Maus und Tastatur (Checkliste Abschnitt 28).
