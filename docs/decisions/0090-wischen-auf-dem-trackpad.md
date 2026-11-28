# 0090 — Wischen auf dem Trackpad: Zeilen der Liste mit zwei Fingern bearbeiten

- **Datum:** 28.11.2026
- **Anlass:** Stufe 24, Punkt 4 (gewählt am 28.11.2026 aus der Ideenliste): „Mit zwei Fingern über
  eine Zeile der Liste wischen; nach links archivieren, nach rechts gelesen/ungelesen, beide
  Richtungen einstellbar. Hinter der Zeile erscheinen Farbe und Symbol der Aktion, ab einer Schwelle
  rastet sie ein; Loslassen vor der Schwelle bricht ab. Mac-Trackpad und Windows-Precision-Touchpads
  (waagrechte Scroll-Ereignisse), Mausrad bleibt unberührt. Nur lesende Konten: Wischen zeigt den
  bekannten Hinweis statt der Aktion.“ Vorbild Apple Mail, Spark, Canary und Mailbird.
- **Status:** umgesetzt von der ausführenden Sitzung. Ergänzt 0052 (Schnellaktionen in der Zeile),
  0065 (Aktionen in gemischten Listen), 0049 (aufgeklappte Gespräche) und 0061 (Tabelle). Die
  Bewegung beim Verlassen der Liste steht in 0091.
- **Code:** Kern `crates/mail-model/src/ui.rs` (`SwipeAction`, `SwipeActions`,
  `UiPreferences::swipe_actions`), `crates/mail-engine/src/ui_prefs.rs` (Schlüssel
  `ui.swipe_actions`, Lesen je Richtung), `settings_sync/record.rs` (`SYNCED_SETTINGS`),
  `diagnostics/mod.rs`; Oberfläche neu `features/messages/swipe/` (`gesture.ts` die Regeln der
  Geste ohne DOM, `useRowSwipe.ts` Ereignisse und Zeichnen, `plan.ts` welche Schnellaktion eine
  Richtung auf einer Zeile ist, `SwipeReveal.tsx` was hinter der Zeile liegt, `preference.ts` die
  Einstellung), `features/messages/MessageList.tsx` (`swipeTarget`, Hülle `data-swipe-content`),
  `features/mail/MailView.tsx`, `features/unified/MixedActions.tsx`, `UnifiedInbox.tsx`,
  `features/search/SearchResults.tsx`, `features/settings/ReadingSettings.tsx` (Block „Wischen auf
  dem Trackpad“), `settings/search/settingsIndex.ts`, `keyboard/uiPreferences.ts`,
  `useUiPreferencesSync.ts`, `styles/app.css`, `styles/tokens.css` (`--ui-text-on-status`), Texte
  `swipe.*` in `app/src/i18n/`.
- **Tests:** Kern `ui_prefs::tests::swipe_actions_default_to_archive_and_read_are_stored_and_synced`,
  angepasst `settings_sync::tests::capture`, `tests/settings_sync.rs` (die Einstellung geht mit auf
  das zweite Gerät); Vitest neu `swipe.test.tsx` (Geste: Achse, Marke, Zurückfedern, Nachlauf,
  beide Seiten, Rückfall auf senkrecht, Tabelle; in der Liste: Archivieren mit Rückgängig, Gelesen,
  vor der Marke nichts, nur lesend, eingestellte Aktionen, senkrechtes Rad, Einstellung),
  angepasst `contrast.test.ts`, `motion.test.tsx`, `ui-preferences.test.tsx`, `layout.test.tsx`;
  Desktop neu `swipe-motion.e2e.mjs`.

## Entscheidung

**1. Was eine Wischgeste ist.** Weder WebKit (macOS) noch WebView2 (Windows) sagen einer Seite,
wann die Finger das Trackpad berühren oder loslassen, und welche Ereignisse der Nachlauf danach
sind; beide liefern `wheel`-Ereignisse mit `deltaX`. Die Geste (`gesture.ts`) liest daher nur
Deltas und Pausen:

- Eine Geste beginnt mit dem ersten Ereignis nach einer Pause und endet mit der nächsten Pause
  (140 ms ohne Ereignis): Die Finger ruhen oder sind weg, und ein Nachlauf ist vorbei.
- Die Achse entscheidet das erste Ereignis und behält sie: Nur ein deutlich waagrechter Anfang
  (waagrecht mehr als das 1,5-Fache von senkrecht) wischt; alles andere bekommt der Browser und
  rollt wie immer. Beide Engines lassen eine Seite die übrigen Ereignisse einer Geste nur abbrechen,
  wenn sie das erste abgebrochen hat; deshalb fällt die Entscheidung sofort. Geht eine als waagrecht
  genommene Geste, bevor sich die Zeile sichtbar bewegt hat (10 px), doch nach oben oder unten,
  federt die Zeile zurück und die Liste rollt von Hand weiter (`scrollTop`). Senkrechtes Rollen wird
  nie abgebrochen.
- Mit Umschalt, Strg, Alt oder Cmd und bei Deltas in Zeilen oder Seiten (`deltaMode` ≠ 0) wischt
  nichts (Umschalt+Mausrad rollt seitwärts, Strg+Rad zoomt).
- Die Zeile folgt den Deltas so, wie Inhalt dem waagrechten Rollen folgt: mit „natürlichem
  Scrollen“ (macOS und Windows-Touchpads ab Werk) den Fingern. Links und rechts heißen deshalb nach
  der Richtung, in die die Zeile geht. Bis 1,5 Marken folgt sie 1:1, danach mit Widerstand.
- **Marke:** ein Viertel der Zeilenbreite, mindestens 64 und höchstens 128 px. Ab ihr rastet die
  Aktion ein (Farbe und etwas größeres Symbol), unter 85 % davon löst sie sich wieder (kein
  Flackern an der Marke). Endet die Geste eingerastet, läuft die Aktion; sonst federt die Zeile
  zurück. Eine lange Geste (2,5 Marken) läuft sofort, ohne auf das Ende des Nachlaufs zu warten.
- **Kein doppeltes Auslösen:** Nach dem Loslassen wird alles bis zur nächsten Pause geschluckt. Der
  Nachlauf einer Geste kann so nie die Zeile wischen, die gerade unter den Zeiger nachgerückt ist.
- Über einer Zeile, die nicht wischt (Abschnitt, Bündel, eine Zeile, auf der keine Richtung etwas
  tut), wird eine waagrechte Geste trotzdem abgefangen, damit die Web-Ansicht sie nicht als eigene
  Geste (Zurück/Vor) nimmt. Zusätzlich `overscroll-behavior: none` auf `html` und `body`.

**2. Dieselbe Aktion wie die Schnellaktion der Zeile.** Jede Richtung ist eine der
Schnellaktionen: Archivieren, Löschen (im Papierkorb endgültig löschen, nach der Frage, wie der Knopf
der Zeile), Gelesen/Ungelesen, Markieren, oder nichts. Die Liste bekommt dafür von ihrer Ansicht
denselben Kontext und Host wie die Schnellaktionen (`swipeTarget`): Outbox mit sichtbarem Zustand,
Rückgängig-Hinweis, in gemischten Listen das Konto und der Ordner der Zeile (0065), eine
Gesprächszeile wirkt auf ihr Gespräch, eine aufgeklappte Kindzeile auf ihre Mail allein (0049),
wie ihre Schnellaktionen. Die Auswahl bleibt, wie sie ist (wie beim Knopf in der Zeile). Ist die
Aktion auf der Zeile nicht verfügbar (Archivieren im Archiv), bewegt sich die Zeile in diese
Richtung nicht. **Nur lesende Konten:** Die Zeile bewegt sich, hinter ihr steht ein Schloss mit
„Nur lesend“ ohne Farbe; eingerastet losgelassen federt sie zurück, und der bekannte Hinweis sagt
warum (wie der gesperrte Knopf).

**3. Wie es aussieht** (ruhig, im Stil von 0083–0087). Die Zeile behält ihre Fläche und gleitet
über einen Bereich, der auf der freigelegten Seite das Symbol der Aktion zeigt (24 px vom Rand):
vor der Marke auf `band` mit dem Symbol in der Farbe der Aktion, das mit der Strecke einblendet;
eingerastet füllt sich der Bereich mit der Farbe der Aktion, Symbol und kurzer Name in der Schrift
dazu, das Symbol wird etwas größer. Farben: Archivieren `success`, Löschen `danger`,
Gelesen/Ungelesen `accent-fill` (wie der Ungelesen-Punkt), Markieren `warning` (wie die Fahne der
Zeile); Schrift `text-on-accent`, `text-on-danger` und neu `text-on-status` (hell Weiß, dunkel
`#14181e`, wie `text-on-danger`), alle Paare in `contrast.test.ts`. Der Name ist kurz („Gelesen“,
„Ungelesen“, „Entmarkieren“, `swipe.reveal.*`) und erscheint nur ganz: passt er nicht neben das
Symbol, rutscht er in eine abgeschnittene zweite Zeile. Zurückfedern dauert `base` (180 ms).

**4. Einstellung.** Einstellungen → Lesen, Block „Wischen auf dem Trackpad“, unter „Konversationen“
(wie diese eine Einstellung der Liste): „Nach links wischen“ und „Nach rechts wischen“, je
Archivieren, Löschen, Gelesen oder ungelesen, Markieren, Nichts. Standard links Archivieren, rechts
Gelesen oder ungelesen. Gespeichert im Kern als UI-Einstellung `UiPreferences.swipeActions`
(Schlüssel `ui.swipe_actions`, `{ left, right }`) und **zwischen Geräten abgeglichen** wie die
Textgröße und die Konversationsansicht: Wie man wischt, ist eine Gewohnheit, keine Eigenschaft des
Bildschirms. Eine Aktion, die diese Version nicht kennt (von einem neueren Gerät), gilt je Richtung
als deren Standard; die andere Richtung bleibt. Die Einstellungssuche findet Block und beide
Auswahlen.

**5. Tabelle.** Die Tabelle (0061) kann breiter als die Liste sein und rollt dann seitwärts. Ob
gewischt wird, entscheidet deshalb der Anfang der Geste: Rollt die Liste gerade seitwärts
(`scrollWidth` > `clientWidth`), bekommt der Browser die Geste wie bisher; sonst wischt die Zeile,
in Zeilen wie in der Tabelle.

**6. Was nicht wischt.** Bündel (Benachrichtigungen, Newsletter), Abschnitte, Ladezeilen und die
Zeilen „Alle zeigen“ haben keine Schnellaktionen und wischen nicht. Das Mausrad ändert nichts: Es
liefert senkrechte Deltas.

## Verworfen

- **Pointer-Ereignisse oder Touch-Ereignisse:** Ein Trackpad liefert in beiden Web-Ansichten keine
  Touch-Ereignisse, nur `wheel`.
- **Natives Erkennen im Kern oder in der Shell** (`NSEvent` mit Phase, `DirectManipulation` unter
  Windows): Es gäbe Phase und Nachlauf genau, braucht aber je Plattform eigenen Code im Fenster und
  einen Weg, die Zeile unter dem Zeiger zu finden; die Pausen reichen für eine ruhige Geste.
- **Wischen auch mit dem Mausrad (Umschalt+Rad):** Mit einer Maus gibt es Knöpfe und Kürzel; ein
  versehentliches Archivieren beim seitlichen Rollen wäre schlimmer.
- **Die Zeile in Echtzeit über React bewegen:** Ein Rendern je Ereignis kostet bei der langen
  Liste zu viel; die Zeile bewegt sich über das CSSOM, React zeichnet nur, wenn Seite oder
  Einrasten wechseln.
- **Auswahl beim Wischen ändern:** Apple Mail lässt sie stehen; der Knopf in der Zeile auch.

## Ungeprüft

- **Echtes Trackpad auf macOS und Precision-Touchpad unter Windows:** Hier nicht prüfbar. macOS
  lässt keine erzeugten Trackpad-Ereignisse ins Fenster; die Desktop-Tests schicken `wheel`-Ereignisse
  in der Seite (`swipe-motion.e2e.mjs`), die Vitest-Tests dieselben in jsdom. Gefühl der Marke, der
  Pause von 140 ms und des Nachlaufs auf echter Hardware: `docs/testing/windows-checklist.md`,
  Abschnitt 26, und ein Test von Hand auf dem Mac.
- **Wischen-für-Navigation von WebView2** (`IsSwipeNavigationEnabled`): Die Seite hat keinen
  Verlauf und fängt waagrechte Gesten über der Liste ab; ob WebView2 außerhalb der Liste trotzdem
  etwas zeigt, prüft die Windows-Liste.
