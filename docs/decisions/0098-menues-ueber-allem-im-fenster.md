# 0098 — Menüs liegen über allem und bleiben im Fenster

- **Datum:** 09.12.2026
- **Anlass:** Stufe 29, Punkt 2. Meldung des Menschen (09.12.): „wenn ich in vicemail oben im
  header zb die mail addressen auswähle geht ein drop down auf das auf. das geht nach oben auf und
  aus dem bildschirm raus, check mal die ganzen menüs.“
- **Status:** entschieden vom Menschen (09.12.2026, Vorschlag ohne Einwand übernommen), umgesetzt
  in Stufe 29
- **Ändert:** die Platzierung der „…“-Menüs aus Stufe 21 (0063, `useMenuPlacement`: gemessen am
  Fenster, beschnitten um jede umgebende Spalte, die abschneidet oder scrollt, mindestens 96 px
  hoch) und die Regel aus 0086, dass die Felder der Vorlagen und der eigenen Erinnerungszeit
  immer über ihrem Symbol stehen. Die Kontextmenüs (0064) bleiben, wie sie sind; sie sind das
  Vorbild.
- **Code:** neu `app/src/components/floating.ts` (`placeFloating`, `useFloating`,
  `containsAcrossLayers`, `FLOATING_LAYER`); geändert `features/actions/OverflowMenu.tsx`,
  `features/composer/ComposerMenu.tsx`, `components/ChoiceMenu.tsx`,
  `features/unified/InboxScopeSwitcher.tsx`, `features/composer/FollowUpOption.tsx`,
  `features/composer/Composer.tsx` (Vorlagenliste, Tasten der Karte),
  `features/composer/RecipientField.tsx`, `features/settings/search/SettingsSearch.tsx`,
  `features/search/SearchBar.tsx`, `ContactSuggestions.tsx`, `RecentSearches.tsx`,
  `features/extras/MessageTools.tsx`, `features/contacts/groups/ContactsTransfer.tsx`,
  `app/SidebarColumn.tsx`, `features/redirect/RedirectDialog.tsx`,
  `components/useRovingFocus.ts`, `components/useTreeNavigation.ts`; entfernt
  `features/actions/useMenuPlacement.ts`.
- **Tests:** Vitest neu `floating.test.tsx` (Platzierung mit 2.000 zufälligen Fällen, Haken,
  Rollen, Tab-Reihenfolge, Ebenen in Ebenen, Composer und Spalte über dem Inhalt), angepasst
  `sidebar-menus.test.tsx`, `stage16-writing-a11y.test.tsx`, `stage20.test.tsx`,
  `extras-tools.test.tsx`, `send-archive-templates.test.tsx` und die Hilfen
  `support/composerMenus.ts`, `support/reading.ts`; Desktop neu `stage29-menus.e2e.mjs`.

## Befund

Nachgestellt mit dem Desktop-Test gegen den Stand von 0.1.7 (beide Fenstergrößen, Deutsch):

- **Kopf des Fensters.** Die beiden Segmente der Werkzeugleiste (über der Liste und über dem
  Lesebereich) schneiden ab (`overflow: hidden`, Stufe 23, 0084). Jedes Menü darin lag im Segment:
  die Wahl der Posteingänge („Alle Posteingänge ▾“ mit den Konten und ihren Adressen), das
  Ansichtsmenü, „Listenoptionen“, „Weitere Aktionen“ und „Exportieren“ der Kontakte. Unter der
  52 px hohen Leiste war von ihnen nichts zu sehen. Bekam ein Eintrag den Fokus, rollte der
  Browser das Segment zu ihm: Inhalt des Kopfs und Menü rutschten nach oben aus dem Fenster
  (gemessen: das Ansichtsmenü beginnt bei −16 px, von „Weitere Aktionen“ ist bei 900 × 600 nur der
  letzte Eintrag am oberen Rand zu sehen). Das ist die Meldung: Die Wahl der Posteingänge listet
  die Adressen der Konten.
- **Spalte.** Die Menüs der Zeilen öffneten richtig, ihr rechter Rand lag aber unter der
  Bildlaufleiste der Spalte.
- **Composer.** „Von“ blieb in beiden Größen im Fenster. Die Karte für eine eigene
  Erinnerungszeit und die Vorlagenliste liefen bei 900 px rechts aus dem Fenster (immer über dem
  Symbol, am Anfang ausgerichtet). Die Vorschläge unter „An“ schnitt der rollende Bereich der
  Felder ab.
- Die Auswahlmenüs (`ChoiceMenu`) prüften gar nichts. Die „…“-Menüs rechneten am sichtbaren
  Bereich der Spalten; in einer flachen Leiste konnte das nach oben ausfallen, und die
  Mindesthöhe von 96 px schob das Menü dann über den Fensterrand.

## Entscheidung

**1. Eine Platzierung für alles, was an einem Bedienelement aufgeht.** Die „…“-Menüs, die Menüs
des Composers, die Auswahlmenüs, die Wahl der Posteingänge, die Vorschläge unter den
Adressfeldern, im Suchfeld (Kontakte, letzte Suchen) und in der Suche der Einstellungen, die
Karte für eine eigene Erinnerungszeit, die Vorlagenliste und die Hinweise unter „Als .eml
sichern“ und „Importieren/Exportieren“ der Kontakte nutzen `useFloating` aus
`components/floating.ts`. Nicht dazu gehören die Kontextmenüs (am Zeiger, `placeMenu`, schon so
gebaut), die Tooltips (Radix, schon im Body), Dialoge und die schwebenden Wähler oben in der Mitte
(`FloatingPanel`) sowie die Auswahllisten und Datumswähler des Systems.

**2. Über allem.** Die Ebene wird in `document.body` gerendert (Portal) und `fixed` über die
CSS-Variablen `--float-x` und `--float-y` gesetzt, per CSSOM (die CSP erlaubt keine
Stil-Attribute), mit `z-50` wie die Kontextmenüs. Keine Spalte, die abschneidet oder rollt, kann
sie mehr beschneiden.

**3. Am Fenster gemessen.** Unter dem Bedienelement (4 px Abstand bei Menüs, 8 px bei Karten und
Hinweisen), über ihm nur, wenn es darunter nicht ganz passt und darüber mehr Platz ist. So hoch
wie der Platz auf dieser Seite; ein langes Menü rollt in sich. Seitlich am Anfang oder am Ende
des Bedienelements ausgerichtet (wie bisher je Menü) und an den Fensterrändern zurückgeschoben.
Immer ganz im Fenster, mit 8 px Rand. Hat keine Seite Platz für drei Einträge (96 px), legt es
sich über sein Bedienelement und nimmt die Höhe des Fensters (nur in sehr kleinen Fenstern). Die
Mindesthöhe, die ein Menü über den Rand schieben konnte, gibt es nicht mehr.

**4. Wenn sich etwas bewegt.** Ändert sich die Fenstergröße oder der Inhalt (`ResizeObserver`),
wird die Ebene neu gesetzt. Rollt ein Bereich um das Bedienelement, folgt sie ihm. Ist das
Bedienelement aus dem sichtbaren Bereich gerollt, schließen Menüs und Vorschlagslisten. Die
Hinweise und die Karte für eine eigene Zeit bleiben und folgen ihm. Verworfen: bei jedem Rollen
schließen (ein Menü verschwände schon beim kleinsten Rollen der Liste darunter) und gar nicht
reagieren (das Menü bliebe stehen, während sein Knopf wegrollt).

**5. Es gehört weiter zu seinem Bedienelement.** `containsAcrossLayers` zählt eine offene Ebene
zu dem Element, an dem sie hängt, auch eine Ebene in einer Ebene. Ein Druck in ein Menü ist
deshalb nicht „außerhalb“: nicht für den Composer, nicht für die Spalte, die über dem Inhalt liegt
(auch nicht ihr Fokus), nicht für den Dialog „Umleiten“ und nicht für das Suchfeld. Tasten in
einem Menü des Composers bleiben im Composer; die Einzeltasten der Liste (E, # …) wirken nicht auf
die Mail dahinter. Die Tab-Reihenfolge bleibt, als stünde die Ebene direkt nach ihrem Bedienelement:
Menüs schließen mit Tab und geben den Fokus zuerst an ihren Knopf zurück, von dort geht der
Browser weiter. In Karten und Listen mit eigenen Tab-Stopps führt Tab vom Bedienelement hinein und
vom letzten Stopp hinter das Bedienelement, Umschalt+Tab vom ersten zurück.

**6. Sonst bleibt alles.** Aussehen (`surface-raised`, Haarlinie, `shadow-floating`, Rundung,
Breiten), keine Bewegung beim Öffnen (0091), Tastatur (Pfeile, Pos1 und Ende, Buchstaben im
Kontextmenü, Escape, Tab), Fokus zurück an den Knopf, ARIA (Menüknopf nach WAI-ARIA, ids,
`aria-expanded`, `aria-controls`), ein Klick außerhalb schließt. Neu ist nur: Auch die Wahl der
Posteingänge schließt bei einem Klick außerhalb, wie jedes andere Menü. Der Fokus geht ohne
Rollen auf einen Eintrag (`preventScroll`). Die Menüs der Spalte nehmen deren Breite
(`--ui-sidebar-width`) mit, die Vorschläge unter den Adressfeldern sind so breit wie der Inhalt
ihrer Zeile, die im Suchfeld so breit wie das Feld.

## Verworfen

- **Im Seitenfluss lassen und nur `fixed` setzen.** Ein Vorfahr mit `transform` oder
  `backdrop-filter` (die gleitende Karte, Mica unter Windows) wird wieder zum Bezugsrahmen, und
  Stapelkontexte wie die Karte (`z-20`) begrenzen die Ebene.
- **`overflow: hidden` der Werkzeugleiste aufheben.** Die Segmente müssen lange Titel in schmalen
  Fenstern abschneiden; die übrigen beschnittenen Menüs (Spalte, Felder des Composers) blieben.
- **Floating UI oder Popper als Abhängigkeit.** Sie setzen Stil-Attribute (CSP), und der eigene
  Code ist klein.

## Folgen

- Ein neues Menü nimmt `useFloating`, `FLOATING_LAYER` und `createPortal(…, document.body)`.
  Prüfungen „Druck oder Fokus außerhalb“ nehmen `containsAcrossLayers` statt `contains`.
- Tests finden Menüs im ganzen Dokument, nicht in ihrem Bedienelement oder im Composer.
- Der Desktop-Test `stage29-menus.e2e.mjs` öffnet jedes Menü der App bei 900 × 600 und
  1440 × 900 und prüft, dass es ganz im Fenster liegt und nichts es verdeckt.
