# Oberfläche

> **English note:** the German interface design document, part of the project log. See [README.md](README.md) for how the documentation is organised.

## Richtung

Hell, luftig, eine Zeile pro Mail, der Inhalt steht im Vordergrund. Die Vorlage liegt lokal unter
`design-reference/inbox-reference.jpg`. Sie ist ein Screenshot eines fremden Produkts und dient nur
als Orientierung für den Aufbau. Übernommen wird die Struktur, nicht das Aussehen: eigene Farben,
eigene Icons, eigene Typografie. Die Datei wird nicht eingecheckt und nirgends veröffentlicht.

Was aus der Vorlage übernommen wird:

- schmale Icon-Leiste links statt breiter Ordnerspalte (seit 23.11.2026 ist die Spalte mit Konten und
  Ordnern Standard und die Leiste ihre eingeklappte Form, siehe „Seitenspalte“)
- breite Liste mit einzeiligen Zeilen: Absender, Betreff, Vorschau, Zeit
- Abschnitte nach Tag („Heute“, „Gestern“), darüber ein abgesetzter Block „Priorität“
- gebündelte Zeilen für Benachrichtigungen und Newsletter mit Absender-Chips und Zählern
- Schnellaktionen, die beim Überfahren in der Zeile erscheinen
- KI-Assistent als Seitenpanel rechts, Ergebnisse als Karten mit „Entwurf öffnen“

Seit 23.11.2026 gibt es eine zweite Vorlage für die Qualität der Ausführung,
`design-reference/polish-reference.png` (ebenfalls fremd, nicht eingecheckt). Was daraus folgt,
steht im Abschnitt „Feinschliff 23.11.2026“ und in `docs/decisions/0031-feinschliff-der-oberflaeche.md`.

## Neues Erscheinungsbild (Stufe 23, Entscheidung 0083)

Richtung seit dem 26.11.2026: ein Mix aus Mailbird (helle, ruhige Flächen, eine eigene
einheitliche Schrift, dichte saubere Liste, großer Betreff, Anhänge als Karten, neue Mail als
schwebende Karte) und Canary Mail (Werkzeugleiste über die ganze Breite, Seitenleiste nach Konten
mit Symbolen in der Kontofarbe, Kontostreifen an der Zeile, kräftig gefüllte Auswahl, Bänder
„Heute/Gestern“, Kontaktspalte rechts, das dunkle Design). Übernommen werden Prinzipien, kein
Nachbau. Vorlage für Maße und Farben ist der freigegebene Entwurf
https://claude.ai/artifact/BuSPYpDvmSDm4s1JJoSZFX („ja das dunkle design finde ich super. das
nehmen wir.“). Umgesetzt in vier Schritten (Stufendatei 23, Punkt 2); Schritt 1, die Grundlage:

- **Schrift Inter**, mitgeliefert (`app/src/assets/fonts`, OFL 1.1, nie aus dem Netz), auf macOS
  und Windows gleich; die Systemschrift dahinter als Ersatz. Zeichenvarianten des Entwurfs:
  einstöckiges a, offene Ziffern. Gleich breite Ziffern für Zeiten und Zähler. Inhalt von Mails
  bleibt in der Systemschrift (`font-mail`): HTML-Mails ohne eigene Schrift, die Schreibfläche des
  Composers mit Zitat und Signatur. Reine Textmails folgen der Oberfläche.
- **Größen:** Zeilen 13 px (Absender ungelesen fett, gelesen halbfett), Vorschau 12 px, Zeit 11 px,
  Bänder und Abschnittsköpfe 11 px halbfett, Betreff im Lesebereich 26 px fett, Mailtext 14 px mit
  Zeilenhöhe 1,65.
- **Farben** wie im Entwurf (Tabelle unter „Tokens“): eine Fläche für Liste und Lesebereich,
  Seitenleiste und Werkzeugleiste eine Stufe daneben (hell dunkler, dunkel heller), Bänder, Karten,
  Chips und Knöpfe darüber, die Kontaktspalte dazwischen.
- **Formen:** Bedienelemente 7 px, Zeilen der Liste eckig und über die ganze Breite ausgewählt,
  Kacheln 8 px, Karten 10 px, schwebende Karten 14 px. Schatten nur für Schwebendes; Karten und
  Knöpfe liegen flach mit Haarlinie.

Was Schritt 1 schon anwendet: Kopf jeder Ansicht im Ton der Werkzeugleiste, Monatsabschnitte der
Liste als Bänder, aktiver Eintrag der Seitenleiste auf neutraler Fläche (Symbol im Akzent),
Zweitknöpfe auf `button`, KI-Panel auf `panel`. Was die Schritte 2 bis 4 umbauen, steht in
Entscheidung 0083. Schritt 2, die Seitenleiste, steht unter „Seitenleiste nach Konten“ (Entscheidung
0085); Schritt 3 (Werkzeugleiste über die ganze Breite, Zeilen, Lesebereich ohne Karte,
Kontaktspalte) unter „Werkzeugleiste, Liste, Lesebereich und Kontaktspalte“ (Entscheidung 0084).

## Seitenleiste nach Konten (Stufe 23, Entscheidung 0085)

Die Seitenspalte wie im freigegebenen Entwurf; Code `app/src/app/SidebarColumn.tsx`,
`AllAccountsTree.tsx`, `SidebarFooter.tsx`, `features/mailboxes/MailboxTree.tsx`,
`features/organize/folders.tsx` (Favoriten), `features/layout/sidebarFolds.ts`.

```
  (darüber in der Werkzeugleiste: Seitenleiste ausblenden, Neue Mail)
  Alle Konten                     ← mit einem Konto „Ansichten“
  ▭ Posteingang            18     ← vereint, nur ab zwei Konten; halbfett gezählt
  ◷ Später                        ← Ansichten vor der Linie „Mehr“ (Standard: Später, Markiert)
  ⚑ Markiert
  ➤ Gesendet                      ← nur ab zwei Konten
  › Mehr                          ← zu; darunter die übrigen Ansichten, Kontogruppen,
                                    gespeicherte Suchen, Aktivität, Ausgang
  Favoriten
  ▭ Messe 2027              3     ← Symbol in der Farbe seines Kontos
  ▪ Arbeit                        ← Kopf: Quadrat in der Kontofarbe, Listenname
  ▭ Posteingang            12     ← Symbole in der Kontofarbe
  ➤ Gesendet
  › Weitere Ordner                ← zu; alle übrigen Ordner als Baum
  ───────────────────────────────
  Abgeglichen um 18:04     ⟳  ⚙
```

**Was „Alle Konten“ zeigt** (Entscheidung 0087). Ab zwei Konten zeigt jede Zeile dort alle
sichtbaren Konten: der Posteingang den vereinten Posteingang, Später, Markiert, Gesendet und die
Ansichten unter „Mehr“ eine gemischte Liste wie der vereinte Posteingang (Kontostreifen, jede Zeile
handelt mit ihrem eigenen Konto, Nur-lesend je Konto); der Kopf der Liste sagt „Alle Konten“.
Gesendet im Abschnitt eines Kontos öffnet den Ordner dieses Kontos. Eine Zeile von „Alle Konten“
gilt nur als gezeigt, solange der Bereich „alle Konten“ ist; mit einem gewählten Konto (Punkt der
schmalen Leiste, Befehlspalette) zeigen die Ansichten dieses Konto, und der Kopf nennt es. Gesendet
aller Konten hat kein Sortieren, keinen Schnellfilter und keine Tabelle (der Ordner jedes Kontos
schon), den Umschalter „Gespräche“ aber immer in der Leiste.

**Maße.** Zeilen 28 px (`--ui-sidebar-row`), Text 13 px in `text-primary`, Symbol 16 px davor
(8 px Abstand), Zähler am Ende 12 px mit Tabellenziffern: leise in `text-tertiary`, nur
ungelesene Mails eines Posteingangs halbfett in `text-secondary`. Rundung 7 px, Innenabstand 8 px.
Abschnittsköpfe 11 px halbfett in `text-tertiary`, 24 px hoch, ihr Pfeil erscheint beim Überfahren
und bei Fokus (zugeklappt immer). 8 px zwischen den Abschnitten. Konten-Kopf: Quadrat 8 px
(Rundung 2 px, `rounded-mark`) in der Kontofarbe, dann der Listenname (0078). „Mehr“ und „Weitere
Ordner“: Pfeil an der Stelle des Symbols, Text `text-secondary`. Darunter 16 px Einzug je Ebene
(erste Ebene 24 px); der Pfeil eines Ordners mit Unterordnern sitzt in den 16 px vor seinem Symbol.

**Auswahl.** Die gezeigte Zeile liegt auf `rail-selected`, halbfett, ihr Symbol im Akzent (in den
Abschnitten der Konten und bei den Favoriten bleibt es in der Kontofarbe); kein Balken am Anfang.
Liegt die gezeigte Ansicht unter einem zugeklappten „Mehr“ oder „Weitere Ordner“, trägt diese Zeile
die Fläche (ohne `aria-current`), und Tab kommt dort an. Überfahren: `rail-hover`.

**Farben der Konten.** Symbole der Ordner eines Kontos und seiner Favoriten in der Kontofarbe
(`accountText`), das Quadrat am Kopf, die Punkte der schmalen Leiste. Die Farbe steht nie allein:
Der Kopf nennt das Konto, ein Favorit hat es im Namen; sichtbar steht der Kurzname des Kontos neben
einem Favoriten nur, wenn ein anderer Favorit gleich heißt.

**Zähler.** Posteingang aller Konten: ungelesene Mails der sichtbaren Konten. Konto zugeklappt: seine
Summe am Kopf. „Weitere Ordner“ zugeklappt: die ungelesenen Mails der eigenen Ordner darin.
Aktivität und Ausgang: wartend leise, was den Menschen braucht als rote Plakette; zugeklappt zeigt
„Mehr“ (und der Kopf „Alle Konten“) die rote Zahl, damit Fehler nie verborgen sind.

**Fuß.** Haarlinie (8 px vor den Rändern der Spalte), 11 px `text-tertiary`: „Abgeglichen um
18:04“ (Ende des letzten vollen Abgleichs des Kontos, das am längsten nicht abgeglichen hat; nicht
heute: „am 25.11. um 18:04“), während eines
Abgleichs „Gleicht ab …“, ein Konto offline „Club: Offline“ (Wolke, `text-secondary`), eines ohne
Abgleich „Arbeit: Kein Abgleich“ (Ausrufezeichen, `danger`), mehrere „2 Konten: …“, alle offline
„Offline“; der Tooltip nennt die Konten. Daneben zwei 24-px-Symbolknöpfe, ein Tab-Stopp: „Jetzt
abgleichen“ (jedes Konto einen vollen Durchgang, ein getrenntes verbindet sich neu; wie „Ordner vom
Server neu laden“) und Einstellungen.

**Gemerkt** auf diesem Gerät (`UiPreferences.sidebarFolds`): „Alle Konten“, „Mehr“, Favoriten, jedes
Konto und seine „Weiteren Ordner“, offen oder zu; gespeichert wird nur, was vom Standard abweicht.

**Schmale Leiste.** Gleiche Gliederung als Symbole: Posteingang, die Ansichten vor der Linie,
Gesendet; Haarlinie; die Ansichten unter „Mehr“, Entwürfe, Archiv, Papierkorb, Ordner. Unten die
Konten als Punkte, die Zahl ihrer ungelesenen Mails darunter (11 px, `text-secondary`, ab 1.000
„999+“; das Zeichen für offline oder Fehler oben am Rand; der Name sagt die Zahl so, wie sie
dasteht, ab 1.000 also „999+ ungelesen“, WCAG 2.5.3), Aktivität, Ausgang, Einstellungen. Aktiv: `rail-selected` und Symbol im Akzent, kein Balken.

## Werkzeugleiste, Liste, Lesebereich und Kontaktspalte (Stufe 23, Schritt 3, Entscheidung 0084)

**Werkzeugleiste.** Eine Leiste von 52 px über das ganze Fenster auf `toolbar`, darunter eine
Haarlinie. Auf macOS ist sie die Titelleiste: Die Ampeln sitzen mittig an ihrem Anfang, Ziehen auf
freier Fläche bewegt das Fenster. Auf Windows liegt sie unter der nativen Titelleiste auf Mica.
Abschnitte: über der Seitenleiste (so breit wie sie) Seitenleiste ein/aus und Neue Mail (gerahmt,
32 × 28); über der Liste (endet, wo die Liste neben dem Lesebereich endet) der Kopf der Liste; über
dem Lesebereich die Aktionen der offenen Mail als verbundene Gruppen, dann das Suchfeld (öffnet die
Suche über der Liste, zeigt ihr Kürzel), KI-Panel und Kontaktspalte. Bedienelemente 28 px, Symbole
16 px. Schmaler: Suche 180 px unter 1440 px, nur ihr Symbol unter 1120 px; „n ungelesen“ entfällt
unter 1120 px und wo der Abschnitt über der Liste schmaler als 360 px ist (mit der schmalen Leiste
beginnt er erst nach den Ampeln und dem ersten Abschnitt), „Gespräche“ unter 1600 px; Aktionen
wandern ins Menü „Weitere Aktionen“. Die
Ansichten zeichnen ihren Kopf und die Aktionen in die Leiste (`ToolbarPortal`); in der
Tab-Reihenfolge kommt die Leiste zuerst.

**Zeilen.** Haarlinie unter jeder Zeile, dreizeilig 72 px, Bänder 28 px, Vorlauf 8 px (Punkt 16 px
vom Rand). Auswahl: gefüllt mit `accent-fill` und `text-on-accent`, solange die Liste den Fokus hat,
sonst neutral (`selected-muted`). Kontostreifen in gemischten Listen (siehe „Zeile“, Konto).

**Lesebereich.** Ohne Karte und ohne eigene Leiste: oben „■ Konto · Ordner · n Mails“ mit leisen
Knöpfen Sichern, Drucken, Schließen; Betreff 26 px fett; die anderen Mails des Gesprächs als Zeilen
(früher darüber, später darunter; ein Klick öffnet sie hier); Kopf mit Name und Adresse, „an dich“,
Datum rechts; Text auf der Fläche (angepasste dunkle Mails auf `surface`); darunter „n Anhänge ·
Alle speichern“ und Karten je Datei auf der Tönung ihres Typs mit Plakette; unten, außerhalb des
Scrollbereichs, die Schnellantwort als gerahmtes Feld. Im Nachrichtenfenster bleibt die Leiste des
Lesebereichs.

**Kontaktspalte.** 264 px auf `panel` rechts vom Lesebereich: Name, Adresse, „Mail schreiben“,
„Alle Mails“ (Suche `kontakt:`), Notiz, neueste Mails, Gruppen, alles aus dem Kontaktverzeichnis
dieses Rechners. Ein- und ausblenden in der Leiste, gespeichert mit dem Layout des Fensters; nur in
Mailansichten und wo Seitenleiste, Liste (in ihrer Breite), Lesebereich (360 px), Spalte und
offenes KI-Panel Platz haben. Seit Stufe 27 (0093) schließt auch ein X oben rechts in der Spalte
(„Kontaktspalte ausblenden“): ein leiser Knopf wie Schließen im Lesebereich (28 px, Symbol 16 px,
`text-tertiary`, beim Überfahren `hover` und `text-primary`, Tooltip), mittig zur ersten Zeile
(Name, ohne Mail der Hinweis), das Symbol bündig mit dem rechten Rand des Inhalts. Er schaltet
denselben gemerkten Zustand wie der Knopf in der Leiste; lag der Tastaturfokus in der Spalte,
springt er auf diesen Knopf, sonst bleibt er, wo er war. Solange die neue Mail als Karte über dem Lesebereich liegt, tritt sie
mit ihrem Knopf zur Seite (Nachtrag zu 0086).

## Benachrichtigungen und Newsletter in der Liste (Stufe 24, Entscheidung 0089)

Im Posteingang eines Kontos und in „Alle Posteingänge“ (jede Liste davon: sortiert, „Nur
ungelesene“, „Ungelesene zuerst“, andere Sortierung, Schnellfilter; Zeilen und Tabelle), solange
„Posteingang sortieren“ an ist:

- **Symbol:** Benachrichtigungen haben eine Glocke, Newsletter eine Zeitung vor dem Absender, in
  seiner Spalte, 8 px Abstand, 16 px, Strich 1,75, `text-tertiary`; Tooltip „Benachrichtigung“
  bzw. „Newsletter“.
- **Ruhig:** Absender `text-secondary`, normal, auch ungelesen; Betreff nie fett, ungelesen
  `text-primary`, gelesen `text-secondary`; Vorschau wie immer. Ungelesen zeigt der Punkt; der
  Betreff in der Primärfarbe trägt es weiter, wo das Kästchen den Punkt ersetzt.
- **Kräftig bleiben** Mails von Personen, noch nicht eingeordnete Mails und Mails wichtiger
  Absender (gleich welcher Kategorie, ohne Symbol).
- **Bündelzeile:** dasselbe Symbol, Name `text-secondary` normal; ungelesen zeigen Punkt, Zähler
  („3 · 2 neu“) und die Chips der Absender mit Ungelesenem (`text-primary`).
- **Gespräche** nehmen die Kategorie ihrer Zeilenmail (der neuesten im Posteingang), wie die
  Bündel.
- **Name der Zeile:** „Ungelesen, Benachrichtigung, Google Kalender, …“; das Symbol ist nie das
  einzige Zeichen.
- Gefüllte Auswahl, Kontostreifen, Dichte und Farbthemen wie bei jeder Zeile. Ist die Einordnung
  aus, sieht jede Zeile aus wie bisher.

## Aufbau

Seit Stufe 23 (Schritt 3, Entscheidung 0084):

```
┌──────────────────┬───────────────────────────┬───────────────────────────────────────────────┐
│ ●●●     [▤] [✎]  │ Alle Posteingänge ▾  98 … │ [↩ ↩↩ ↪] [▣ 🗑 ◷ ⊘] [⚑ …]   [⌕ Suchen ⌘F] [▥] │ 52 px
├──────────────────┼───────────────────────────┼─────────────────────────────────┬─────────────┤
│ Seitenleiste     │ Heute                     │ ■ Konto · Ordner · 3 Mails      │ Kontakt-    │
│ (oder schmale    │ ● Absender        10:42  ▌│ Betreff (26 px fett)            │ spalte      │
│  Leiste)         │   Betreff   [3] 📎 ⚑     ▌│ Du          Danke! …   24. Nov. │ 264 px      │
│                  │   Vorschau …             ▌│ Name adresse          Datum  …  │ Name        │
│                  │ Gestern                   │ Text …                          │ Adresse     │
│                  │ ● Absender …             ▌│ [PDF] [XLS] Anhänge             │ Notiz, Mails│
│                  │                           │ [↩ Antworten an …            ]  │ Gruppen     │
└──────────────────┴───────────────────────────┴─────────────────────────────────┴─────────────┘
```

Davor (bis Stufe 22):

```
┌────┬──────────────────────────────────────────────┬───────────────┐
│    │ Posteingang ▾                    ⌕   ✎       │               │
│ I  │ Fokussiert                                   │  KI-Panel     │
│ c  ├──────────────────────────────────────────────┤  (einklappbar)│
│ o  │ ⚡ Priorität                                  │               │
│ n  │  ● Absender   Betreff  Vorschau…      11:50  │               │
│ -  │ Heute                                        │               │
│ L  │  ● Absender   Betreff  Vorschau…      16:09  │               │
│ e  │  ● Benachrichtigungen 116  [Chip] [Chip] …  ›│               │
│ i  │ Gestern                                      │               │
│ s  │  ● Absender   Betreff  Vorschau…     27. Okt │               │
│ t  │                                              │               │
│ e  │                                              │               │
└────┴──────────────────────────────────────────────┴───────────────┘
```

**Seitenspalte** (Standard, 240 px, siehe „Seitenspalte“ und seit Stufe 23 „Seitenleiste nach
Konten“): „Alle Konten“ mit „Mehr“, Favoriten, je Konto ein Abschnitt, unten der Abgleich und
Einstellungen. Eingeklappt bleibt die **Icon-Leiste** (56 px). Von oben: vereinter Posteingang,
dann die Ansichten vor der Linie „Mehr“ (Stufe 23; Standard Später, Markiert), Gesendet,
Haarlinie, die Ansichten unter „Mehr“ in der gewählten Reihenfolge (Stufe 17, „Ansichten
bearbeiten“; Standard: Warten auf Antwort, Aufgaben, Zum Lesen und Angeheftete Anhänge (Stufe 16,
0033 und 0036), Anhänge, Angepinnt, gespeicherte Ansichten, Kontakte (Stufe 17, 0050)), dann fest
Entwürfe, Archiv, Papierkorb, Ordner (klappt die Spalte auf). Markiert ist die Markierung des
Servers aus allen Ordnern außer Papierkorb und Spam (24.11.2026). Unten:
Konten-Umschalter (je Konto ein Punkt in seiner Farbe, 12 px, Name als Tooltip und zugänglicher Name;
keine Initialen, Stufe 22, Entscheidung 0072; seit Stufe 23 mit der Zahl seiner ungelesenen Mails),
Aktivität, Ausgang, Einstellungen. Jedes Icon hat einen Tooltip
mit Name und Tastenkürzel. Spalte und Leiste stehen nie nebeneinander.

**Kopf der Liste.** Seit Stufe 23 (0084) in der Werkzeugleiste über der Liste: Titel der Ansicht
(13 px halbfett), beim Posteingang die Wahl der Konten oder Kontogruppe als Menü („Alle
Posteingänge ▾“), das Konto nur, wo es mehrere gibt, „98 ungelesen“; am Ende der Knopf des
Schnellfilters, das Ansichtsmenü (Sortieren, Zeilen oder Tabelle, Spalten), „Listenoptionen“ und ab
1600 px „Gespräche“. Suche und Neue Mail stehen in der Leiste selbst (siehe „Werkzeugleiste, Liste,
Lesebereich und Kontaktspalte“).

**Liste.** Abschnitt „Priorität“ auf getönter Fläche, höchstens drei Zeilen und „Alle anzeigen (n)“.
Danach Abschnitte nach Datum: Heute, Gestern, Diese Woche, dann nach Monat. Bündel sind eine Zeile
mit Symbol, Name, Zähler und Chips der häufigsten Absender; ein Klick klappt sie an Ort und Stelle auf.
Seit Stufe 24 (0089) sind Bündel, Benachrichtigungen und Newsletter ruhiger als Mails von Personen
(siehe „Benachrichtigungen und Newsletter in der Liste“).

**Zeile.** Höhe 44 px (komfortabel) oder 34 px (kompakt). In schmaler Liste 76 px mit drei Zeilen
(komfortabel) oder 52 px mit zwei Zeilen ohne Vorschau (kompakt).

| Element | Verhalten |
|---|---|
| Markenspalte | schmal und fest am Zeilenanfang nach dem Vorlauf (`--ui-row-lead`, 16 px), so breit wie das Auswahlkästchen (`--ui-row-mark`, 16 px), auf der Linie von Titel und Abschnitten: ungelesen der Punkt (8 px, `accent`, mittig; schmale Liste: mittig zur ersten Zeile), beim Überfahren und bei Mehrfachauswahl (dann in jeder Zeile) an seiner Stelle das Kästchen (16 px). Ungelesen ist außerdem halbfett, nie nur der Punkt (Benachrichtigungen und Newsletter seit Stufe 24: Betreff in der Primärfarbe statt fett, 0089). Eine gelesene Zeile lässt die Spalte leer; 8 px danach beginnt der Absender. Kein Avatar (Stufe 22, Entscheidung 0072; vorher 32-px-Avatar mit Initialen, Stufe 21: Kästchen an seiner Stelle) |
| Absender | feste Spalte, halbfett wenn ungelesen, sonst mittel; in schmaler Liste so breit wie die Namen. Benachrichtigungen und Newsletter (Stufe 24, 0089): Glocke bzw. Zeitung davor, Absender gedämpft und normal |
| Betreff | Haupttext (mittel, wenn ungelesen; bei Benachrichtigungen und Newslettern nie fett, gelesen gedämpft, 0089), danach bei Konversationen „n Antworten“ mit Pfeil als Pille (Stufe 17) und Anhang-Symbol |
| Vorschau | gedämpft, abgeschnitten |
| Konto | nur wo sich Konten mischen (vereinter Posteingang, Ansichten, Suche über Konten): seit Stufe 23 (0084) ein 3-px-Streifen in der Kontofarbe am rechten Rand der Zeile (6 px vom Rand, 8 px oben und unten), der keinem Text Platz nimmt und beim Überfahren bleibt. Der Kontoname ist sein Tooltip und steht im Namen der Zeile; die offene Mail nennt ihr Konto über dem Betreff, die Tabelle in ihrer Spalte. Vorher (Stufe 8 bis 22) Punkt und Name vor der Zeit |
| Zeit | rechtsbündig, Tabellenziffern; heute Uhrzeit, dieses Jahr Tag und Monat („9. Okt.“), davor mit Jahr („6. Sept. 2025“) |
| Schnellaktionen | beim Überfahren und bei Tastaturfokus als schwebende Leiste am Zeilenende: Löschen, Archivieren, Gelesen, Markieren, Anpinnen, Verschieben, Später. Seit Stufe 18 (Entscheidung 0052) an der Stelle von Markierungen, Konto und Zeit in der Zeile selbst, nicht darübergelegt: Der Text davor weicht (erst die Vorschau, dann das Wort der Pille „n Antworten“, dann der Betreff; in der schmalen Liste der Absender in der ersten Zeile), Auswahlkästchen und Pille liegen nie darunter. Ziele 24 px, die Leiste so hoch wie die kleinste Zeile erlaubt; in der schmalen Liste in der ersten Zeile (Absender und Zeit), 4 px darüber hinaus, nie in der Zeile mit der Pille. Seit Stufe 21 (Entscheidung 0065) auch im vereinten Posteingang und in Suchergebnissen, mit Konto und Ordner jeder Zeile (nur lesende Konten gesperrt mit Grund); das Konto wich dann wie die Zeit, seit Stufe 22 (Entscheidung 0072) bleibt es vor der Leiste stehen |
| Wischen | seit Stufe 24 (0090) mit zwei Fingern auf dem Trackpad (macOS, Windows-Precision-Touchpad): die Zeile folgt, dahinter Symbol der Aktion; ab der Marke (ein Viertel der Zeile, 64 bis 128 px) rastet sie ein und füllt sich mit ihrer Farbe; losgelassen läuft die Aktion wie ihre Schnellaktion, vorher federt die Zeile zurück. Standard links Archivieren, rechts Gelesen/Ungelesen; einstellbar unter Einstellungen → Lesen (siehe „Wischen und weiche Bewegungen“) |

Ist die Liste schmaler als 720 px, werden Zeilen mehrzeilig: Absender und Zeit oben, darunter der
Betreff, darunter die Vorschau (nur komfortabel).

**Lesebereich.** Seit Stufe 23 (0084) ohne Karte und ohne eigene Leiste (siehe „Werkzeugleiste,
Liste, Lesebereich und Kontaktspalte“). Öffnet rechts neben der Liste; die Liste wird schmaler und zweizeilig. Alternativ
unten oder anstelle der Liste. Seit Stufe 18 (Aufgabe F, Entscheidung 0054) hat die Liste rechts
und unten immer ihr Maß, auch ohne Auswahl, und das Öffnen eines Ordners oder einer Ansicht zeigt
gleich die oberste Mail (bei einem Gespräch die, die ein Klick zeigen würde), ohne den Fokus zu
bewegen. So gezeigt gilt sie noch nicht als geöffnet: „Beim Öffnen als gelesen markieren“ greift
erst, wenn der Nutzer sie selbst wählt oder im Lesebereich mit ihr arbeitet. Ist nichts gewählt (leerer
Ordner, nach „Schließen“), steht an der Stelle des Lesebereichs leise „Keine Mail ausgewählt“.
Suchergebnisse wählen nichts von selbst. Kopf mit Betreff, Absender, Empfängern, Zeit und Kontofarbe; Aktionen
als Symbolleiste. Immer genau eine Mail; die anderen Mails eines Gesprächs klappen in der Liste auf
(Stufe 17, „Gespräche aufklappen“).

**Grenze zwischen Liste und Lesebereich (Stufe 18).** Steht der Lesebereich rechts, lässt sich die
Breite der Liste an der Grenze ziehen, steht er unten, ihre Höhe; anstelle der Liste gibt es keine
Grenze. Derselbe Griff wie am Rand der Seitenspalte (`ResizeHandle`): 8 px zum Greifen über der
Haarlinie, beim Überfahren und Ziehen eine Linie in `accent-fill`, Doppelklick setzt den Standard.
Ein Fenster-Trenner nach WAI-ARIA (`role="separator"`, „Breite der Liste“ bzw. „Höhe der Liste“,
Wert in px, `aria-controls` auf die Liste): ← → (rechts) bzw. ↑ ↓ (unten) ändern um 16 px, Pos1 und
Ende auf Minimum und das, was gerade passt; Eingabe hat keine Wirkung. Standard 384 × 320 px,
Grenzen des Kerns 320 bis 1.600 px Breite, 160 bis 1.600 px Höhe, in px bei 100 % Schrift (wächst
mit der Schriftgröße). Der Lesebereich behält immer mindestens 360 px Breite bzw. 240 px Höhe
(`--ui-reading-min-width`, `--ui-reading-min-height`): Wird das Fenster kleiner, zeichnet das
Stylesheet die Liste kleiner, der gespeicherte Wert bleibt; Wert, Ende und ein Ziehen beginnen bei
dem, was zu sehen ist. Die Zeilen wechseln wie bisher an 720 px Listenbreite zwischen ein- und
mehrzeilig. Gesetzt wird das Maß per CSSOM an der Fläche von Liste und Lesebereich (CSP),
gespeichert mit dem Layout des Fensters (`WindowLayout.listWidth`, `listHeight`, nur auf diesem
Gerät), sobald es 400 ms ruht. Vorher nahm die Liste neben dem Lesebereich fest 24 rem, höchstens
45 % der Breite, darunter 40 % der Höhe. Geprüft in `list-resize.test.tsx` und mit echtem Zeiger in
`columns.e2e.mjs`.

**KI-Panel.** 380 px, rechts, einklappbar. Bezieht sich auf den gewählten Thread. Gespräch oben,
Eingabefeld unten, Ergebnisse als Karten. Bei schmalem Fenster liegt es über dem Lesebereich.
Ohne eingerichtete KI ist das Panel nicht sichtbar.

**Verfassen.** Seit Stufe 23 (Entscheidung 0086) eine schwebende Karte über dem Lesebereich, die
Liste bleibt sichtbar und bedienbar; oder eigenes Fenster. Betreff als Titel, Empfänger und
Absender als Chips, kompakte Formatierungsleiste und Sendezeile unten, alles Weitere im „…“-Menü
(Abschnitt „Neue Mail als Karte“). Dateien, die auf das Fenster gezogen werden, werden angehängt
(Rich Text: Bilder in den Text); solange Dateien über dem Fenster sind, zeigt ein gestrichelter
Streifen über den Anhängen „Lass die Dateien los, um sie anzuhängen.“ Wo nichts Dateien nimmt,
zeigt der Zeiger „nicht erlaubt“ und Loslassen tut nichts (Stufe 23, 0082).

## Tokens

Alle Werte sind CSS-Variablen in `app/src/styles/tokens.css`. Komponenten benutzen nur Tokens, nie
feste Farben oder Abstände.

| Gruppe | Tokens |
|---|---|
| Flächen | `canvas` (Rahmen, Mulden in Karten), `rail` (Seitenleiste), `rail-hover`, `rail-selected` (aktiver Eintrag), `toolbar`, `band` (Bänder der Liste), `panel` (Spalte rechts), `button` (Zweitknöpfe), `surface-list` (Listenspalte), `surface` (Lesebereich), `surface-raised` (Karten), `priority-tint`, `selected`, `selected-muted` (gewählte Zeile einer Liste ohne Fokus, Stufe 23), `hover`, `badge` (Pillen, Chips) |
| Linien | `border`, `border-subtle` (Haarlinien zwischen Bereichen), `border-strong`, `priority-border`, `focus-ring` |
| Text | `text-primary`, `text-secondary`, `text-tertiary`, `text-on-accent` |
| Akzent | `accent` (Text, Symbole, Schalter), `accent-fill` (Füllung des Hauptknopfs und kleiner Marken, dazu `text-on-accent`), `accent-soft`, `danger` (mit `text-on-danger`), `success`, `warning`; seit Stufe 24 (0092) `warning-soft` und `warning-line` (Fläche und Haarlinie einer Warnung in Bernstein) |
| Bedienelemente | `track` (Spur von Segmentschaltern und Schaltern), `brand-ink` („Vice“ in der Wortmarke) |
| Konten | acht unterscheidbare Kontofarben, in beiden Modi geprüft |
| Dateitypen | `file-pdf`, `file-doc`, `file-sheet`, `file-image`, `file-archive` (Plakette, mit `text-on-file`) und je `-tint` (Karte), Stufe 23 |
| Schrift | Inter, mitgeliefert (Stufe 23), dahinter die Systemschrift (SF Pro, Segoe UI Variable); Mailinhalt in der Systemschrift (`font-mail`); Größen 11, 12, 13, 14, 16, 20, 26, 28; Gewichte 400, 500, 600, 700 |
| Abstand | Raster aus 4 px: 4, 8, 12, 16, 20, 24, 32, 40, 48; andere Stufen erzeugen kein CSS und sind per Test verboten (Stufe 21, siehe „Abstände“) |
| Rundung | 7 (Bedienelemente, Einträge der Seitenleiste), 0 (Zeilen der Liste), 8 (`tile`: Kacheln, Anhangskarten, Einträge der schmalen Leiste und schwebender Listen), 10 (Karten), 14 (schwebende Karten, Panels, Fenster in der App), 2 (`mark`: Quadrat der Kontofarbe), 4 (`chip`: Zähler in Zeilen); Pillen rund (Stufe 23) |
| Schatten | nur Schwebendes: schwebend (Menüs, Schnellaktionen), Panel; `shadow-row` und `shadow-card` zeichnen seit Stufe 23 nichts (Karten und Knöpfe flach mit Haarlinie) |
| Bewegung | 120, 180, 240 ms, weich auslaufend; bei „Bewegung reduzieren“ keine. Seit Stufe 24 (0091): 120 Zähler und Farben, 180 Zeilen, Seitenleiste, Zurückfedern, Karte hinaus, 240 Karte herein |

Startwerte (seit Entscheidung 0083, Stufe 23; vorher 0053): die Farben des freigegebenen
Entwurfs, kühle Grautöne, hell Weiß und helles Blaugrau, dunkel bläuliche Grautöne (Fläche
`#14181e`); ein einzelner Akzent, Blau (Blaugrün, Violett, Rosé, Orange und Grün bleiben wählbar,
eine gespeicherte Wahl bleibt). Die Prioritätskarte ist in beiden Modi eine erhabene, kühle Karte;
die Farbe trägt ihr Symbol. Der Akzent ist ein Token und in einer Zeile änderbar. Der dunkle Modus
ist kein invertierter heller: eigene Flächenstufen, eigener Akzentton, Kontrast nach `docs/SPEC.md`.
Hell, Dunkel und System lassen sich auch aus der Befehlspalette umschalten (Gruppe Layout).

| Stufe | Hell | Dunkel |
|---|---|---|
| `surface`, `surface-list` (Liste und Lesebereich) | `#ffffff` | `#14181e` |
| `canvas` | `#f6f7f9` | `#14181e` |
| `rail` (Seitenleiste) / `rail-selected` | `#f2f4f7` / `#e2e8f1` | `#1a1f27` / `#2a3341` |
| `toolbar` / `band` / `panel` | `#f7f8fa` / `#f6f7f9` / `#f8f9fb` | `#1a1f27` / `#1b2129` / `#171c23` |
| `surface-raised` (Karten, Menüs) | `#ffffff` | `#1b2129` |
| `button` / `border` | `#ffffff` / `#dde1e7` | `#232a34` / `#333b48` |
| `badge` (Chips) / `border-subtle` (Linien) | `#eef1f5` / `#e5e8ec` | `#252c37` / `#29303b` |
| Text primär / sekundär / tertiär | `#131a24` / `#455061` / `#5b6676` | `#e8edf3` / `#bcc5d0` / `#98a3b0` |
| `accent` / `accent-fill` (Blau) | `#1360d3` / `#1463d8` | `#6aa8ff` / `#2563eb` |
| `selected` (Blau) | `#e3ecfa` | `#172747` |

Alle Werte und die übrigen Tokens: `tokens.css` und Entscheidung 0083 (vorher 0053).

HTML-Mails werden auf ihrem eigenen Hintergrund gezeigt und im dunklen Modus nicht umgefärbt.
Nennt eine HTML-Mail keine Schrift, steht sie in der Systemschrift der App statt in Times (siehe
„Nach den README-Bildern“). Reine Textmails folgen dem Thema.

## Feinschliff 23.11.2026

(Seit Stufe 23, Entscheidung 0083, gelten für Flächen, Schatten, Schrift und Größen der Zeile die
Werte aus „Neues Erscheinungsbild“; die Struktur unten bleibt.)

Ziel: die Qualität der zweiten Vorlage erreichen, ohne ihr Aussehen zu übernehmen (Entscheidung 0031).

**Flächen und Tiefe.** Drei tonale Stufen von außen nach innen: Leiste am dunkelsten, Listenspalte
leicht getönt, Lesebereich am hellsten; Karten (`surface-raised`) darüber. Bereiche trennt eine
Haarlinie (`border-subtle`) statt einer harten Linie. Erhabene Elemente bekommen weiche Schatten:
`shadow-card` für die Prioritätskarte und Kacheln leerer Zustände, `shadow-floating` für die
Schnellaktionen. Im dunklen Modus dieselben Stufen, die Leiste fast schwarz, Schatten kräftiger.

**Schrift in der Zeile.** Absender 14 px halbfett (ungelesen) oder mittel, Betreff mittel (ungelesen)
oder normal, Vorschau 13 px gedämpft, Zeit 12 px mit Tabellenziffern, ungelesen dunkler. In der
schmalen Liste drei Zeilen: Absender und Zeit, Betreff mit Plaketten, Vorschau.

**Keine Bilder.** Keine Avatare, Initialen, Kontakt- oder Kontobilder (Stufe 22, Entscheidung 0072;
ersetzt die Avatar-Tönungen von 0031 und die Kontaktbilder von 0050). Absender und Kontakte stehen
mit ihrem Namen da; Konten zeigen ihre Farbe als Punkt neben dem Namen (Seitenspalte, schmale
Leiste, Einstellungen → Konten, Kontoetikett in Zeilen gemischter Listen). Bilder in Mails und Anhänge bleiben.

**Priorität.** Eine erhabene Karte mit Haarlinie und weichem Schatten (seit 0053 kühl statt warm
getönt), Titel mit Blitz in der Warnfarbe, höchstens drei Zeilen, „Alle anzeigen (n)“ mittig als
Abschluss.

**Bündel.** Wie eine Zeile: die Markenspalte (ungelesen der Punkt), dann wo der Absender steht das
Symbol (16 px, `text-secondary`, Glocke bzw. Zeitung) mit Name und Zähler „6 · 2 neu“, Absender-Chips
mit Anzahl (ohne Mini-Avatar, Stufe 22), „+n“ für den Rest, Pfeil.
In schmaler Liste stehen die Chips unter dem Namen und umbrechen.

**Leiste und Kopf.** Schmale Symbolleiste mit Tooltips (Name und Tastenkürzel), aktive Ansicht mit
weicher Akzentfläche und Balken am Rand. Kopf ruhig: Titel 16 px halbfett, darunter eine kleine
Zeile (Konto oder Auswahl), rechts nur Symbole.

**Plaketten.** Kleine runde Pillen (`badge`) für die Zahl der Antworten eines Gesprächs (seit Stufe
17 mit Pfeil zum Aufklappen); Anhang als Symbol.

**Barrierefreiheit.** Bündel, „Alle anzeigen“ und „Zurück zum Posteingang“ sind Einträge der Liste
(Pfeiltasten, Enter, Leertaste), keine Buttons in der `listbox`. Jede Zeile wird über ihren Inhalt
benannt (sichtbarer Text in Lesereihenfolge plus verborgene Zustände), nicht über `aria-label`.

**Nicht übernommen.** Team-Funktionen (Zuweisen, Geteilt, Kommentare, Präsenz), fremde Farben,
Icons, Logos und Illustrationen, eine dunkle Leiste im hellen Modus, Absenderbilder.

### Lesebereich, Konversation und Verfassen

**Karten.** Seit Stufe 23 (0084) keine Karte mehr: Die Mail liegt unter einer Haarlinie auf der
Fläche des Lesebereichs, höchstens 720 px breit (`reading-column`), 40 px vom Rand; darüber „Konto ·
Ordner“ und der Betreff (26 px fett). Es steht immer genau eine offene Mail da (Stufe 17); die
anderen eines Gesprächs stehen als einzeilige Zeilen um sie und klappen in der Liste auf. Textmails
14 px mit 1,65; HTML-Mails auf ihrem weißen Blatt ohne eigenen Rahmen. Die leise Zeile „Antworten,
Allen antworten, Weiterleiten“ unter der Mail entfällt (Leiste, Kürzel, Schnellantwort unten).

**HTML-Mails im dunklen Design (Stufe 21, Entscheidung 0066).** Standard ist „angepasst“: Der Kern
macht helle Hintergründe dunkel und dunkle Schrift hell (Farbton bleibt, Bilder bleiben, der
Kontrast jedes Paars bleibt mindestens 4,5 : 1, wo er es war). Eine weiße Mail liegt dann genau auf
der Fläche des Lesebereichs (`surface`, seit Stufe 23, Schritt 3 `#14181e`; vorher auf der Karte),
ihre Standardschrift ist `text-primary`, Links `accent`; Mail und Lesebereich sind eine Fläche, wie
bei Textmails. Mails mit eigenen dunklen
Farben (`color-scheme: light dark`) behalten diese, Mails mit `only light` und die Einstellung „Immer auf
weißem Grund“ (Einstellungen → Lesen) bekommen das weiße Blatt wie bisher. Über der Mail neben
„HTML/Text“ der Umschalter „Originalfarben“ (Symbol Palette, gedrückt = weißes Blatt), nur im
dunklen Design; er gehört zur Mail. Gedruckt wird eine angepasste Mail in Originalfarben. Die
Hervorhebung der Suche nimmt auf dem dunklen Grund die Suchfarben des Designs.

**Kopf der Karte.** Name und echte Adresse des Absenders bleiben immer sichtbar (gefälschte Namen
zeigen so ihre Adresse), daneben Datum und „…“ (Allen antworten, Als Anhang weiterleiten, In neuem
Fenster). Empfänger und Konto sind eine Zeile „an dich, Ethan Bennett +1“, bei mehreren Konten mit
Kontopunkt und Kontoname; eine abweichende Antwortadresse steht in der Warnfarbe in derselben Zeile.
Klick oder Enter klappt die vollständige Liste (An, Cc, Bcc, Antwort an, Konto) auf. Die Kategorie
ist ein kleiner Chip „Noch nicht eingeordnet · Warum hier?“; „Warum hier?“ bleibt ein Button mit
`aria-expanded`. Den Chip gibt es nur, solange „Posteingang sortieren“ an ist (Stufe 27, 0093): Aus
(und solange die Einstellung noch nicht geladen ist) steht er weder im Lesebereich noch im
Nachrichtenfenster; wieder an, ist er ohne neues Öffnen zurück. Der Schalter HTML/Text sitzt klein
über dem Text der Mail, nicht in der Leiste.

**Symbolleiste.** Seit Stufe 23 (0084) in der Werkzeugleiste über dem Lesebereich, drei verbundene
Gruppen (gemeinsamer Rahmen, Knöpfe 34 × 28): Antworten, Allen antworten, Weiterleiten (bei Entwürfen
„Entwurf bearbeiten“) · Archivieren, Löschen (im Papierkorb endgültig löschen), Später, Spam (im Spam
„Kein Spam“) · Markieren mit „Weitere Aktionen“. Alles andere, auch Gelesen/Ungelesen, steht immer
im Menü „Weitere Aktionen“ (…) mit Kürzel am Rand. Ist der Bereich zu schmal, wandern
auch Hauptaktionen ins Menü, Archivieren und Löschen zuletzt. Das Menü gehört zur Pfeiltasten-
Reihenfolge der Leiste (Pfeil nach unten öffnet, Escape schließt und gibt den Fokus zurück); die
Buttons im Menü bleiben verborgen im Dokument, Tastenkürzel und Befehlspalette gelten unverändert.

**KI im Lesebereich.** Darf die KI für das Konto arbeiten, stehen unter der offenen Mail Chips
„Antwort vorschlagen“ und „Konversation zusammenfassen“; sie starten die Funktionen des KI-Panels
(Vorschlag als bearbeitbare Karte, Entwurf erst über „Entwurf öffnen“). Ist das Panel eingeklappt,
schwebt unten rechts „Frag etwas …“ mit Vorschlägen beim Fokus. Die Leiste sendet nichts selbst:
Enter klappt das Panel auf, das die Frage über seinen eigenen Ablauf stellt (Zustimmung vor der
ersten Anfrage an einen Cloud-Anbieter, Anzeige der Übertragung). Ohne KI oder ohne Freigabe des
Kontos gibt es weder Chips noch Leiste.

**Verfassen.** (Seit Stufe 23, Entscheidung 0086, gilt der Abschnitt „Neue Mail als Karte“: kein
Segmentschalter mehr, das Kürzel steht im Tooltip von „Senden“.) Felder mit Haarlinien und
gedämpften Beschriftungen, Empfänger als runde Chips, Rich Text/Text als kleiner Segmentschalter,
Editor mindestens einige Absätze hoch (in niedrigen Fenstern scrollt der Bereich als Ganzes),
Senden als Akzentbutton mit leisem Kürzel daneben.
Gesendete Mails tragen keine Text- oder Hintergrundfarbe und sagen `color-scheme: light dark`
(0067): Sie lesen sich beim Empfänger hell wie dunkel; Codeblöcke haben eine graue Linie statt
eines hellgrauen Grunds.

## Gestaltungsdurchgang 23.11.2026 (Orange, alle Ansichten)

(Seit Entscheidung 0053 ist Blau der Standard-Akzent; Orange bleibt wählbar und so gestaltet wie
hier beschrieben. Blau hat ebenso zwei Stufen: `accent` `#0b5cc2` / `#4493f8`, `accent-fill`
`#1665d8` / `#1f6feb` mit weißer Schrift.)

Ziel: Jede Ansicht wirkt so fertig wie Liste und Lesebereich nach dem Feinschliff, im neuen
Standard-Orange (Entscheidung 0038), hell und dunkel. Geprüft mit Bildschirmfotos bei 1440 × 900
und 900 × 600 (Harness im Scratchpad, nicht im Repo).

**Orange als Akzent.** Das Thema „orange“ hat jetzt zwei Stufen. `accent-fill` ist reines
Markenorange `#ff7a00` in beiden Modi; darauf steht Schrift im Fast-Schwarz des Logos
(`text-on-accent` `#1a1208`, 7:1). So sieht der Hauptknopf aus wie das App-Symbol: Orange auf Nacht.
`accent` ist für Text, Links, Symbole, Schalter und Ränder: hell ein gebranntes Orange `#ad4700`
(≥ 4,5:1 auf jeder Fläche, auch auf der Leiste), dunkel ein helles `#ff8f33`. Weiche Flächen:
`accent-soft` `#fce8d5` / `#3a2716`, ausgewählte Zeile `selected` `#fbeadb` / `#33261a`, Fokusring
`#cc5a00` / `#ff9a40` (≥ 3:1 auf allen Flächen). Reines Orange erscheint nur auf Hauptknopf,
Auswahlkästchen, Senden-Knopf der KI-Leiste, Farbmuster und dem Balken der aktiven Ansicht; nie
großflächig. Die anderen Themen haben `accent-fill` gleich `accent`. Der Danger-Knopf hat eine
eigene Schriftfarbe `text-on-danger` (hell weiß, dunkel fast schwarz), weil `text-on-accent` jetzt
vom Thema abhängt. `app/tests/contrast.test.ts` prüft alle neuen Paare in jedem Thema.

**Bedienelemente.**

| Element | Gestaltung |
|---|---|
| Hauptknopf | `accent-fill`, Schrift `text-on-accent`, Schatten `shadow-row`, 32 px hoch |
| Zweitknopf | Fläche `button` (Stufe 23), Haarlinie `border`, ohne Schatten |
| Leiser Knopf | Text im Akzent, Fläche nur beim Überfahren |
| Gefahr | `danger` mit `text-on-danger` |
| Segmentschalter | eingelassene Spur (`track`) ohne Rand; die gewählte Option ist ein erhabener Knopf mit Haarlinie im Akzent (≥ 3:1 zur Spur), Beschriftung in Primärfarbe. Ersetzt die volle Akzentfläche, die in jedem Einstellungsabschnitt zu laut war |
| Schalter | 40 × 24 px, an: `accent`, aus: Spur mit Rand `border-strong`, Knopf mit Haarschatten |
| Felder, Auswahllisten | 32 px, `surface-raised`, Rand `border-strong` (3:1), Fehler in `danger` |
| Tastenkappen | `badge`-Fläche statt Rahmen (Befehlspalette, Tastenübersicht) |
| Status-Pillen | runde Pillen auf `badge` (Ausgang, Aktivität), „wird gesendet“ auf `accent-soft` |

**Flächen.** Datensätze (Aktivität, KI-Anbieter, MCP-Clients, Sync-Fragen, Identitäten,
Kontogruppen, Signaturen, Vorlagen, Regeln, Serverangaben, Kontenliste) sind Karten wie im
Lesebereich: `surface-raised`, Haarlinie `border-subtle`, `shadow-card`, Rundung 10. Hinweise
(`Notice`, Erklärkästen) bleiben eingelassen auf `canvas` mit `border-subtle`. Die Kontenliste ist
eine Karte mit Haarlinien zwischen den Zeilen.

**Einstellungen.** Die Abschnittsliste liegt auf der Tönung der Listenspalte (`surface-list`, Breite
14 rem), jeder Eintrag mit kleinem Symbol (dekorativ, der Name steht daneben); aktiv: `selected`,
Balken im Akzent, Symbol im Akzent. Der Abschnittstitel ist 20 px halbfett, der Inhalt hat 40 px
seitlichen Abstand. Die Legende der Serverangaben steht in der Karte statt auf ihrem Rand.

**Einstellungen durchsuchen** (Stufe 22, Entscheidung 0073). Über der Abschnittsliste ein Suchfeld
(32 px, Lupe, „Einstellungen durchsuchen …“, Haarlinie `border`, `surface-raised`, mit ✕ zum Leeren,
sobald Text drinsteht). Tippen zeigt darunter schwebend die Treffer (`surface-raised`,
`shadow-floating`, 26 rem breit, höchstens 28 rem hoch, dann scrollend), nach Abschnitten gruppiert
in der Reihenfolge der Liste, je Gruppe der Abschnittsname (12 px `text-secondary`), je Treffer Titel
(13 px) und Beschreibung (12 px `text-secondary`, höchstens zwei Zeilen), die Fundstellen markiert
(`accent-soft`); der Name eines Abschnitts findet den Abschnitt („Die ganze Seite“). Gefunden wird
über Titel und Beschreibung in der eingestellten Sprache, ohne Groß-/Kleinschreibung und Akzente,
jedes Wort muss vorkommen. Pfeiltasten bewegen durch die Treffer (der Fokus bleibt im Feld), Eingabe
oder Klick springt hin: der Abschnitt öffnet, die Option steht in der Mitte, ihr Bedienelement bekommt
den Fokus (sonst die Zeile), und sie ist zwei Sekunden lang mit `accent-soft` hinterlegt (8 px um
sie herum, ein- und ausgeblendet wie jede Farbe, bei „Bewegung reduzieren“ ohne Übergang; kein
weiches Scrollen). Escape leert das Feld, Cmd/Ctrl+F (das Kürzel der Suche) setzt in den Einstellungen
den Fokus hinein. Ohne Treffer sagt eine Statuszeile „Keine Einstellung zu „…“ gefunden.“

**Befehlspalette und Tastenübersicht.** 12 % der Fensterhöhe vom oberen Rand (`palette-top`), Schatten
`shadow-panel`, Zeilen 40 px mit Rundung 8; die Übersicht zweispaltig, sobald Platz für zwei Spalten
mit je 18 rem ist.

**Marke.** `components/Brand.tsx` enthält App-Symbol und Wortmarke aus `docs/brand/` als
Inline-SVG (nur Attribute, kein `<style>`, kein Netz; die IDs der Verläufe bekommen je Instanz ein
Präfix). „Vice“ der Wortmarke nimmt `brand-ink` (hell Ink `#1f2328`, dunkel Weiß), alles Blau
bleibt unverändert. Seit 25.11.2026 ist das Logo blau statt orange (Entscheidung 0068, vom Menschen
freigegeben): dieselben Formen in den Blautönen von GitHub, passend zur Farbwelt aus 0053. Die
Farben von `Brand.tsx` müssen denen von `docs/brand/` gleichen (Test). Der Name kommt immer aus
`config/product.ts`.

- **Ohne Konto** (nach dem geführten ersten Start ohne Konto oder nach „Einrichtung überspringen“,
  siehe „Erster Start“): Wortmarke (48 px hoch), „Noch kein Konto“, Hauptknopf „Konto
  hinzufügen“, darunter eine Karte mit vier Zusagen, die ab dem ersten Konto stimmen (zuerst nur
  lesend, kein Cloud-Dienst dazwischen, keine Telemetrie, Passwort im Schlüsselbund).
- **Über**: Karte mit App-Symbol (72 px) und dem Schriftzug der Wortmarke (das Zeichen ist
  weggeschnitten, damit das V nicht zweimal neben dem Symbol steht; die Umrisse sind dieselben),
  darunter die Kurzbeschreibung; dann Version, Commit, Build-Datum, Plattform, Lizenz und die
  Adresse des Quellcodes (`PROJECT_URL`) mit „Adresse kopieren“. Die App öffnet keine Webseiten
  selbst, deshalb ist die Adresse kein Link. Der Bereich „Updates“ (Stufe 15) folgt unverändert.

**Überlagerungen.** Befehlspalette, Tastenübersicht und Bestätigungsdialoge liegen über einem
abgedunkelten Hintergrund (`scrim`: hell 28 % kühles Schwarz, dunkel 60 % Fast-Schwarz, seit 0053). Er erscheint
ohne Bewegung, also auch bei „Bewegung reduzieren“ gleich; ein Klick darauf schließt wie bisher ein
Klick außerhalb. Das Feld der Palette ist eine Zeile mit Lupe auf der Spur (`track`); der Fokusring
liegt auf dieser Zeile, solange das Feld den Fokus hat, statt als Rahmen am abgeschnittenen Rand
des Panels.

**Schreibbereich.** Der Editor des Verfassens (Rich Text und Text) ist 8 px von den Rändern
eingerückt (seit Stufe 23, 0086, im Composer 16 px, der Text steht damit auf den 24 px der Karte),
gerundet wie eine Karte und reicht bis zur Anhangsleiste (mindestens 12 rem). Der
Fokusring (2 px, `focus-ring`, ≥ 3:1) umrahmt damit die ganze Schreibfläche wie ein Textfeld statt
als eckiger Kasten an den Rändern des Fensters; ein Klick irgendwo in die Fläche erreicht den Text.

**Leiste in niedrigen Fenstern.** Die obere Gruppe der Leiste scrollt (nie seitwärts); ihre Ränder
blenden innerhalb des 12-px-Abstands aus, sodass ein angeschnittener Eintrag als „mehr“ lesbar ist.
Die schmale Leiste zeigt keinen Scrollbalken (unter Windows würde er die Symbole aus der Mitte
schieben); Mausrad, Trackpad und die Pfeiltasten erreichen jeden Eintrag, und die aktive Ansicht wird in den
sichtbaren Bereich gerückt, auch wenn ein Kürzel sie öffnet. Die aufgeklappte Seitenleiste behält
einen schmalen Balken. Einträge in ein „Mehr“-Menü zu falten hätte eine Messung der Höhe gebraucht,
die es in den Tests ohne Layout nicht gibt.

**Rückfragen an Ort und Stelle.** `InlineConfirm` (KI-Zustimmung, MCP, Einstellungs-Sync) und das
Entfernen eines Kontos sind erhabene Karten mit einem Balken in der Tonfarbe am Anfang und dem
Symbol am Titel (Gefahr: Warndreieck, Akzent: Info) statt eines farbigen Rahmens um den ganzen Text.

**Weitere Abschnitte einer Seite.** Auf der Seite „Posteingang“ sind „Ungelesene oben“, „Deine
Einordnungen“, „Blockierte Absender“, „Spamfilter“ (Stufe 22) und „Lokale Regeln“
Unterabschnitte: 16 px mit Haarlinie darüber (`SettingsSection sub`), nicht 20 px wie der
Seitentitel.

**Auswahllisten.** Native `<select>` bleiben: Ein gestaltetes Auswahlfeld mit eigenem Popup passt
weder in `ComboBox` (Filterfeld mit Liste) noch in `ChoiceGroup` (Segmente) und wäre ein neues
Bedienelement mit eigener Tastaturbedienung. Sie haben einheitlich 32 px, `surface-raised` und den
Rand `border-strong`; das Aufklappmenü zeichnet das System.

**Korrigiert.** Klassen, die es im Token-Theme nicht gibt und die deshalb nichts bewirkten
(`top-16`, `min-h-9`, `h-7`, `h-9`, `w-7`, `gap-1.5`, `py-1.5`, `px-1.5`, `mt-0.5`, `sm:` und `md:`
ohne Breakpoints), sind durch Rasterstufen ersetzt: Die Befehlspalette klebte am oberen Rand, einige
Knöpfe und Reiter hatten keine feste Höhe. Die .eml-Ansicht steht in derselben mittigen Spalte wie
der Lesebereich. Das blaue Löschkreuz der Engine im Suchfeld ist ausgeblendet (die App hat ein
eigenes).

## Nach den README-Bildern (23.11.2026)

Die Bildschirmfotos für die README (`docs/images/`, `app/tests/e2e/readme-shots.e2e.mjs`) haben
Mängel gezeigt, die so behoben sind:

- **Schrift in HTML-Mails.** Jedes `srcdoc` bekommt nach der CSP einen Grundstil
  (`mail_content::MAIL_DEFAULT_STYLE`): `font-family` wie `--ui-font-family-mail` (die
  Systemschrift; seit Stufe 23 nicht die Schrift der Oberfläche), als `:where(html)`
  ohne Spezifität und vor dem Stil der Mail, die ihn so immer überschreibt. Sonst nichts (Größen,
  Farben und Abstände bleiben die der WebView, mit denen Mail-Layouts rechnen).
- **Zeilen ohne Vorschau.** Ältere Mails als die vorab geladenen haben keine Vorschau. In der
  schmalen Liste stehen ihre zwei Zeilen mittig in der festen Höhe von 76 px (die Zeile richtet
  ihren Inhalt mittig aus, das war schon so); kein Platzhalter wie „Keine Vorschau“, der in einer
  langen älteren Liste in jeder Zeile stünde. Die feste Höhe der virtuellen Liste bleibt.
- **Datum in der Zeile.** Vor diesem Jahr mit Jahr und Monatsnamen („6. Sept. 2025“ statt
  „06.09.25“): eine Schreibweise, auch wo keine Monatsüberschrift darübersteht.
- **Suchtreffer** stehen in einer Liste ohne Monatsüberschriften. Sie sind nach Datum geordnet,
  aber über Jahre verteilt, und bekamen sonst oft jeder eine eigene Überschrift; jede Zeile nennt
  ihr Datum.
- **Leiste des Lesebereichs.** Ist kein Platz für das Wort „Nur lesend“, steht nur das Schloss,
  mit Wort und Erklärung als Tooltip (für Screenreader bleibt der Text), statt „Nur l…“. Das Wort
  wird gemessen, auch wenn es nur verborgen ist, damit die Leiste zwischen beiden Zuständen nicht
  springt.
- **KI-Panel.** Wartet ein Zustimmungsschritt (Zusammenfassung, Antwortvorschlag), ist das
  Fragefeld darunter eingeklappt (es bleibt bestehen, eine angefangene Frage geht nicht verloren):
  der Schritt hat die ganze Höhe des Panels. Host und Modell stehen nur in der Zeile „An wen“,
  die Größe der Anfrage ohne sie. Chips, Panel und Befehlspalette benennen dieselbe Aktion gleich:
  „Konversation zusammenfassen“ und „Antwort vorschlagen“ (englisch „Summarise conversation“ und
  „Suggest a reply“). In einer Konversation stehen die Chips unter der geöffneten Mail, auch wenn
  das nicht die Mail der Zeile ist; das Panel arbeitet mit der Konversation der Zeile.
- **Signatur beim Verfassen.** Im Rich Text steht sie direkt unter dem Text, in der Schreibfläche,
  mit ihrer Formatierung (fett, kursiv, Listen, Ausrichtung; Links als Text, ohne Bilder), aus dem
  bereinigten HTML des Kerns als React-Elemente gebaut, nie als rohes HTML. Steht die Antwort über
  dem Original, folgt das zitierte Original darunter in derselben Fläche: Text, Signatur und
  Original scrollen als ein Dokument, statt dass die Schreibfläche zu einem kleinen eigenen
  Scrollbereich schrumpft. Der Text hat dann mindestens 6 rem, die Fläche reicht weiter bis zur
  Anhangsleiste; ein Klick in den leeren Teil setzt den Cursor ans Ende des Texts, und der
  Fokusring umrahmt die ganze Fläche. Reiner Text zeigt Signatur und Original weiter unter dem Feld.
- **KI über MCP.** Pfade im Benutzerordner (Hilfsprogramm, Verbindungspunkt) stehen ab `~/…`, damit
  ein Bildschirmfoto oder eine geteilte Ansicht keinen Benutzernamen zeigt; „Ganzen Pfad kopieren“
  kopiert den vollen Pfad.
- **Befehlspalette.** „Gehe zu Alle Posteingänge“ / „Go to All inboxes“: der Name der Ansicht wie in
  der Seitenspalte, wie bei den anderen „Gehe zu“-Einträgen.

## Seitenspalte: Konten und Ordner (23.11.2026)

Wunsch: eine Spalte links mit den Konten und ihren Ordnern, wie Mailbird, Outlook oder Thunderbird.
Die bisherige ausklappbare Seitenleiste ist dazu umgebaut (`app/src/app/SidebarColumn.tsx`).

**Aufbau von oben** (bis Stufe 22; seit Stufe 23 gilt „Seitenleiste nach Konten“ oben, die Regeln
dieses Abschnitts für Konten, Ordner, Ziehen, Menüs und Breite gelten weiter). Kopfzeile so hoch wie der Kopf der Liste (unter macOS liegen dort die
Fensterknöpfe), rechts der Knopf „Seitenleiste ausblenden“. Dann „Alle Posteingänge“ mit der Zahl
der ungelesenen Mails aller nicht ausgeblendeten Konten, darunter die Kontogruppen (nur ab zwei
Konten oder mit Gruppen). Dann „Ansichten“: Später, Aufgaben, Zum Lesen, Angeheftete Anhänge,
Markiert, Angepinnt, Gespeicherte Ansichten, Kontakte (0050); welche davon in welcher Reihenfolge, stellt jeder selbst
zusammen (Stufe 17, „Ansichten bearbeiten“ unten). Gesendet, Entwürfe, Archiv und Papierkorb stehen nicht dort, sondern
in jedem Konto: Der Kern kennt vereinte Ansichten nur für den Posteingang (`UnifiedView`). Dann
gespeicherte Suchen, Favoriten, danach je Konto ein Baum. Unten, mit Haarlinie abgesetzt, Aktivität,
Ausgang und Einstellungen mit ihren Zählern. Ohne Konto: Ansichten, der Hinweis „Noch kein Konto“
und die untere Gruppe; keine Zahlen.

**Konto.** Die Zeile des Kontos ist die Wurzel seines Baums (seit Stufe 23 ein Kopf wie die
Abschnitte: Quadrat in der Kontofarbe, Name 11 px; die Summe der Ungelesenen nur zugeklappt; darunter
Posteingang, Gesendet und „Weitere Ordner“): Pfeil, Kontofarbe als Punkt, Name
(halbfett), bei Problemen ein ruhiges Zeichen (offline: Wolke durchgestrichen, gedämpft; Fehler:
Ausrufezeichen in `danger`), rechts die Summe der Ungelesenen in Posteingang und eigenen Ordnern
(nicht Spam, Papierkorb, Gesendet, Entwürfe, nicht Gmails „Alle Nachrichten“ und „Markiert“, die
andere Ordner wiederholen). Name der Zeile und Tooltip: „Name (Adresse), n ungelesen“, bei Problemen
dazu Zustand und Grund („offline: Die Verbindung zum Server wurde unterbrochen.“). Die Farbe steht nie
allein. Ein Klick, Eingabe, Leertaste, ← und → klappen das Konto zu und auf; der Zustand gilt bis
zum Beenden der App. Seit Stufe 18 (Aufgabe D) hat auch die Zeile des Kontos ein „…“ wie die
Ordner (über dem Zähler, Umschalt+F10 und Kontextmenütaste öffnen es): „Neuer Ordner …“ legt einen
Ordner oben im Konto an (bei Servern, die alle Ordner unter `INBOX.` führen, dort), „Ordner vom
Server neu laden“ liest die Ordnerliste des Servers sofort neu (sonst bei jedem vollen Abgleich,
alle 3 Minuten), sodass Ordner, die ein anderes Programm angelegt oder gelöscht hat, ohne Neustart
erscheinen bzw. verschwinden.

**Reihenfolge und Name der Konten (Stufe 22, Entscheidung 0078).** Die Konten stehen in der
Reihenfolge, die der Mensch wählt, überall gleich (Spalte, schmale Leiste, Einstellungen → Konten,
jede Kontoauswahl); neue Konten hinten. Verschieben: die Kontozeile ziehen (eine Linie in
`accent-fill`, 4 px, in der Lücke vor oder hinter einem Konto zeigt den Platz; Ordner nehmen ein
Konto nie), „Nach oben“/„Nach unten“ im „…“ der Kontozeile (am Ende nicht verfügbar), Alt+↑/↓ auf
der Zeile, in Einstellungen → Konten zwei kleine Pfeilknöpfe je Konto. Stufe 23 (0082), wie in
Thunderbird: Die Linie steht vor dem ersten Konto, dessen Mitte unter dem Zeiger liegt, sonst hinter
dem letzten; wo sich nichts ändern würde (über dem gezogenen Konto, direkt daneben), zeigt sich keine
Linie und Loslassen tut nichts, ebenso außerhalb der Liste. Das gezogene Konto bleibt mit 50 %
Deckkraft an seinem Platz, bis es losgelassen wird; Escape bricht ab. In der schmalen Leiste lassen
sich die Farbpunkte der Konten genauso ziehen (Linie 4 px in der Lücke zwischen den Punkten),
Alt+↑/↓ auf dem Punkt verschiebt ebenso. Der Fokus bleibt am Konto bzw.
am Knopf, eine Statuszeile sagt „Club steht jetzt an Stelle 2 von 3.“. Der Name in der Liste:
Doppelklick auf die Kontozeile, F2 oder „Umbenennen“ im „…“ machen den Namen zum Feld an seiner
Stelle (halbfett wie der Name, 2 px Rahmen in `accent`, die Adresse als Platzhalter); Enter oder
Verlassen speichert, Escape bricht ab, leer heißt: die Adresse zeigen. Auf der Seite des Kontos das
Feld „Name in der Liste“ mit dem Satz, dass wer eine Mail bekommt, ihn nie sieht. Neue Konten zeigen
ihre Adresse, bis sie einen Namen bekommen.

**Ordner.** Rollen zuerst in fester Reihenfolge Posteingang, Entwürfe, Gesendet, Archiv, Spam,
Papierkorb (dann Markiert und Alle Nachrichten), danach die eigenen Ordner als Baum, je Ebene
16 px eingerückt (als Innenabstand, damit Fläche und Balken über die ganze Zeile gehen). Seit
Stufe 23 stehen Posteingang und Gesendet allein, alle anderen unter „Weitere Ordner“ (Rollen
zuerst, dann die eigenen Ordner; eigene Ordner unter Posteingang oder Gesendet, etwa bei Servern
mit `INBOX.` vor allem, rücken dort zu den anderen eigenen Ordnern, der Pfad steht im Tooltip). Symbole
16 px, Rollen mit eigenem Symbol. Zähler rechtsbündig mit Tabellenziffern; ein Ordner mit
Ungelesenen hat den Namen in Primärfarbe, der Posteingang zusätzlich einen halbfetten Zähler. Der
„…“-Knopf erscheint beim Überfahren und bei Tastaturfokus über dem Zähler (der so lange verschwindet)
und nimmt dem Namen keine Breite. Sein Menü ist seit Stufe 21 (Entscheidung 0063) so breit wie die
Zeilen der Spalte, höchstens 16 rem, nie breiter; lange Einträge brechen um statt abgeschnitten zu
werden (die Zeile wächst: eine Zeile 32 px, zwei 44 px), und es zeigt alle Einträge, wo das
Fenster Platz hat; das „…“ bleibt sichtbar, solange sein Menü offen ist. Die Spalte rollt nie waagerecht (`overflow-x: clip` im
Bildlaufbereich). Wie jedes Menü liegt es seit Stufe 29 (0098) über allem und bleibt im Fenster:
ohne Platz darunter öffnet es sich über dem Knopf, an den Seiten wird es zurückgeschoben, und
passt es nirgends ganz, rollt es (siehe „Menüs und Aufklappmenüs“).
Ein nicht verfügbarer Eintrag nennt seinen Grund als zweite Zeile (12 px, `text-secondary`).
Ordnerzeilen sind Ziele zum Ablegen gezogener Mails.

**Mails auf Ordner ziehen (Stufe 22, Entscheidung 0081).** Aus jeder Liste (Ordner, Ansichten,
„Alle Posteingänge“, Suchergebnisse), auch mehrere Zeilen aus mehreren Konten, auf jeden Ordner der
Spalte, die Favoriten und in der schmalen Leiste Posteingang, Archiv und Papierkorb (dort jeweils der
Ordner dieser Rolle im Konto jeder Zeile). Das Ziehbild ist eine kleine Karte mit der Zahl („3
Mails“). Ablegen verschiebt ohne Frage, mit gedrückter Wahltaste (macOS) bzw. Strg (Windows) wird
kopiert; der Zeiger zeigt es, und neben dem Ordner unter dem Zeiger steht eine kleine Karte (12 px,
Symbol in `accent`): „3 Mails nach Projekte verschieben“ bzw. „… kopieren“. Ein Ordner, der die
Zeilen nicht nimmt (Konto nur lesend; beim Verschieben auch das Konto, aus dem eine Zeile kommt),
zeigt beim Überfahren eine gestrichelte Umrandung in `danger`, der Zeiger „nicht erlaubt“ und die
Karte mit Rand in `danger` den Grund („Nicht hierher: Für Club sind Änderungen ausgeschaltet.“).
Der Text der Karte steht zugleich in einer Statusregion. Ein zugeklappter Ordner oder ein
zugeklapptes Konto klappt nach 700 ms auf, die Spalte rollt an ihren Rändern (40 px) mit. Danach ein
Hinweis für den ganzen Ablauf mit „Rückgängig“ (Verschieben im selben Konto) oder „Aktivität zeigen“
(Kopien, Übertragungen in andere Konten). „Verschieben nach …“ im Menü fragt weiter, bevor eine Mail
das Konto wechselt (0033); beim Ziehen ist das Ablegen die Antwort.

**Als gelesen markieren (Stufe 21, Entscheidung 0063).** „Ordner als gelesen markieren“ ist der
erste Eintrag im „…“ jedes Ordners (Baum und Favoriten; ebenso per Rechtsklick, Umschalt+F10 und
Kontextmenütaste), „Alle als gelesen markieren“ der erste im „…“ der Kontozeile (Posteingang und
eigene Ordner, was ihr Zähler zählt) und im neuen „…“ von „Alle Posteingänge“ und den Kontogruppen
(die Posteingänge ihrer sichtbaren Konten). Symbol: Doppelhaken. Ohne ungelesene Mail fehlt der
Eintrag; bei einem nur lesenden Konto bleibt er, als nicht verfügbar markiert, mit der zweiten Zeile
„Änderungen sind für dieses Konto ausgeschaltet.“, und ein Klick zeigt den Hinweis mit „Änderungen
erlauben …“. Der Zähler fällt sofort; der Hinweis „N Mails in Ordner als gelesen markiert“ hat
„Rückgängig“. In der Aktivität steht der Vorgang mit der Zahl der Mails.

**Ordner anlegen (Stufe 18, Aufgabe D).** „Neuer Unterordner …“ im „…“ jedes Ordners, der Ordner
enthalten darf (der Server hat ein Trennzeichen; `\Noinferiors` weist der Kern ab), dazu die
Einträge „Neuer Ordner in „Konto“ …“, „Neuer Unterordner in „Ordner“ …“ (offener Ordner) und
„Ordner von „Konto“ vom Server neu laden“ in der Befehlspalette. Ein schwebendes Feld wie beim
Umbenennen fragt den Namen und prüft ihn wie der Kern: nicht leer, ohne das Trennzeichen des
Servers, an dieser Stelle noch nicht vergeben („Hier gibt es schon einen Ordner „…“.“). Angelegt
wird über die Outbox (`CreateMailbox`, IMAP und JMAP): ein Hinweis „Ordner „…“ wird angelegt“, der
Vorgang in der Aktivität; sobald der Server ihn hat, steht er im Baum unter seinem Elternordner und
nimmt Mails auf. Bei nur lesenden Konten bleiben die Einträge sichtbar, sind als nicht verfügbar
markiert und sagen beim Klick warum (wie Umbenennen und Löschen); „Neu laden“ geht immer.

**Abschnitte.** „Ansichten“, „Gespeicherte Suchen“ und „Favoriten“ (seit Stufe 23 „Alle Konten“
und „Favoriten“, 11 px, gemerkt auf dem Gerät) haben ein leises Etikett (12 px,
halbfett, `text-tertiary`), das die erste Zeile ihres Baums ist: Klick, Eingabe, ← und → klappen den
Abschnitt ein. Der Pfeil erscheint beim Überfahren und bei Fokus, eingeklappt immer (wie die
Seitenleisten von macOS). So bleibt die Spalte kompakt, ohne zusätzliche Tab-Stopps. „Alle
Posteingänge“ hat kein sichtbares Etikett (eine verborgene Überschrift für Screenreader).

**Zeilen.** Seit Stufe 23 (0085) 28 px, Text 13 px in Primärfarbe, die gezeigte Zeile auf
`rail-selected`, halbfett, ohne Balken; Abstand zwischen allen Abschnitten 8 px (siehe
„Seitenleiste nach Konten“). Bis Stufe 22: 32 px, Rundung 6, ruhend `text-secondary`, die gezeigte
Zeile mit Balken in `accent-fill`, Abstand zwischen Abschnitten 20 px, Kontobäume 12 px.

**Breite.** Standard 240 px, mit dem Griff am rechten Rand zwischen 200 und 320 px (Doppelklick:
Standard). Der Griff ist ein Fenster-Trenner nach WAI-ARIA (`role="separator"`, Wert in px):
← und → ändern um 16 px, Pos1 und Ende auf Minimum und Maximum, Eingabe klappt die Spalte ein. Die
Breite wird in px bei 100 % Schrift gehalten und wächst mit der Schriftgröße (rem); gesetzt wird sie
per CSSOM an der Spalte, nicht als Stil-Attribut (CSP). Gespeichert wird sie mit dem Layout des
Fensters im Kern (`WindowLayout.sidebarWidth`, nur auf diesem Gerät), sobald sie 400 ms ruht: ein
Ziehen ist eine Speicherung. Die Spalte ist im Kern standardmäßig sichtbar
(`WindowLayout.sidebarExpanded`).

**Ein- und ausklappen.** Knopf in der Kopfzeile (seit Stufe 23, 0084: in der Werkzeugleiste über
der Spalte, links von „Neue Mail“; er bleibt dort stehen, wenn die Spalte einklappt, und heißt
dann „Seitenleiste einblenden“), Cmd/Strg+Umschalt+S (Befehl „Seitenleiste ein- oder
ausblenden“ im Aktionsverzeichnis, änderbar, wirkt mit Modifier auch in Textfeldern; im Editor des
Verfassens bleibt es „Durchgestrichen“, der Editor behandelt es zuerst), Eintrag in der
Befehlspalette (Gruppe Layout) und in der Leiste der Eintrag „Ordner“. Gespeichert wird der Zustand
mit dem Layout des Fensters (`sidebarExpanded`). Wird mit der Tastatur umgeschaltet, landet der
Fokus auf dem Gegenstück (Leiste „Ordner“ bzw. „Seitenleiste ausblenden“); nach einem Klick nicht,
damit kein Tooltip aufspringt.

**Schmale Fenster.** Unter 1100 px Fensterbreite mit Lesebereich rechts (880 px mit Lesebereich unten
oder anstelle der Liste; beides mal Schriftgröße/100) klappt die Spalte von selbst zur Leiste, der
gespeicherte Zustand bleibt. „Ordner“ oder das Kürzel öffnen sie dann über dem Inhalt
(`shadow-panel`, die Leiste darunter ist `inert`, kein Griff). Escape schließt sie und gibt den Fokus
an „Ordner“ zurück; ein Klick oder Fokus außerhalb und das Öffnen einer Ansicht schließen sie auch.
Nie eine waagrechte Bildlaufleiste; bei 900 × 600 bleibt alles erreichbar.

**Tastatur.** Jeder Baum ist ein Tab-Stopp (siehe unten); Kopfknopf und Griff sind je einer. Mit
einem Konto kostet die Spalte 5 Stopps (Seitenleiste ausblenden, Griff, Ansichten, Konto mit
Ordnern, Fuß). Mit zwei Konten, Favoriten, Gruppen und gespeicherten Suchen sind es seit Stufe 23
7 (vorher 8): Gruppen und gespeicherte Suchen stehen unter „Mehr“ im Baum „Alle Konten“. Seit dem
Zusammenführen der Schritte (0084) steht „Seitenleiste ausblenden“ in der Werkzeugleiste, die in der
Tab-Reihenfolge zuerst kommt; die Spalte selbst hat dann 4 bzw. 6 Stopps.

## Ansichten bearbeiten (Stufe 17)

Wunsch vom 24.11.2026: Die Ansichten der Spalte stellt jeder selbst zusammen, was er nicht braucht,
fliegt raus. Code: `app/src/features/layout/columnViews.ts` (die eine Liste der Ansichten, Auflösung,
Speichern), `EditViewsDialog.tsx`.

**Zugänge.** Am Etikett „Ansichten“ ein „…“ (24 px, `OverflowMenu small`), sichtbar beim Überfahren
und solange das Etikett den Fokus hat, wie der Pfeil daneben; nicht im Tab-Ablauf. Jede Ansicht hat
das „…“ der Ordnerzeilen (über dem Zeilenende) mit „In der Seitenleiste ausblenden“ und „Ansichten
bearbeiten …“. Umschalt+F10, Kontextmenütaste und Rechtsklick öffnen diese Menüs. Dazu die
Befehlspalette (Gruppe Layout, „Ansichten bearbeiten …“). Nach „Ausblenden“ geht der Fokus zur
nächsten Ansicht (sonst zur vorigen, sonst zum Etikett), ein Live-Bereich sagt „Später ausgeblendet.
„Ansichten bearbeiten …“ blendet sie wieder ein.“

**Dialog.** Wie Tastenübersicht und Palette: 12 % vom oberen Rand, abgedunkelter Hintergrund
(`scrim`), Breite `--ui-dialog-width` (28 rem, wie der Bestätigungsdialog), `surface-raised`,
Haarlinie `border`, Rundung 16, `shadow-panel`, Innenabstand 24 px. Kopf: Titel „Ansichten
bearbeiten“ 16 px halbfett, darunter in 13 px `text-secondary`, was der Dialog tut und dass
ausgeblendete Ansichten in der Befehlspalette bleiben und ihre Kürzel behalten; rechts ein X. Darunter
die Liste, eine Zeile je Ansicht, 40 px hoch, Rundung 8, Überfahren `hover`: Griff (GripVertical,
16 px, `text-tertiary`, Mauszeiger „greifen“), Kästchen im Akzent (`accent-accent`), Symbol 16 px
und Name 13 px (ausgeblendet: Symbol `text-tertiary`, Name `text-secondary`), am Ende „nach oben“
und „nach unten“ als 32-px-Symbolknöpfe (an den Enden abgeblendet). Die gezogene Zeile liegt auf
`selected` mit `shadow-floating`. Unter der Liste ein Hinweis in 12 px `text-tertiary` („Zieh eine
Ansicht am Griff oder drück ⌥↑ bzw. ⌥↓ …“, unter Windows „Alt+↑“). Fuß: links „Auf Standard
zurücksetzen“ (Zweitknopf, abgeblendet, solange der Standard gilt), rechts „Fertig“ (Hauptknopf).
Lehnt der Kern ab, steht die Fehlermeldung über der Liste und die vorige Auswahl gilt wieder.

**Vorschau.** Jede Änderung wirkt sofort: Spalte und Leiste hinter dem Dialog sind die Vorschau.
Beim Ziehen wandert die Ansicht in Dialog, Spalte und Leiste mit und wird beim Loslassen gespeichert;
ein abgebrochenes Ziehen stellt die Reihenfolge wieder her. Gezogen wird mit Fensterereignissen statt
Pointer-Capture (die Zeile wandert im DOM, das beendet eine Capture) und ohne HTML5-Drag-and-drop.

**Tastatur.** Der Fokus beginnt auf der ersten Ansicht. Tab geht von Kästchen zu Kästchen (die
Pfeilknöpfe sind nur für die Maus), Leertaste blendet ein und aus, Alt+↑/Alt+↓ verschiebt die
Ansicht, der Fokus bleibt auf ihr und ein Live-Bereich sagt „Markiert, Platz 2 von 8“. Tab bleibt im
Dialog, Escape, „Fertig“, X und ein Klick daneben schließen ihn; der Fokus kehrt zurück, wo er war
(sonst zum Etikett „Ansichten“). Kürzel der Ansicht dahinter wirken nicht, solange er offen ist.

**Linie „Mehr“ (Stufe 23, Entscheidung 0085).** Die Liste hat einen Eintrag mehr: die Linie
„Unter ‚Mehr‘“ (11 px halbfett, `text-tertiary`, mit Haarlinie, Griff und Pfeilknöpfen, kein
Kästchen). Ansichten davor stehen in „Alle Konten“, danach unter „Mehr“; Standard: Später und
Markiert davor. Mit der Maus lässt sich die Linie ziehen wie eine Ansicht, mit der Tastatur wandern
die Ansichten über sie hinweg (Alt+↑/↓); die Ansage nennt die Seite („Markiert, unter „Mehr“,
Platz 1 von 9“). Eine Liste von vor Stufe 23 (ohne Linie) behält Auswahl und Reihenfolge: Später
und Markiert kommen nach vorn, alles andere unter „Mehr“.

**Leiste und leere Auswahl.** Die schmale Leiste zeigt dieselbe Auswahl in derselben Reihenfolge,
gegliedert wie die Spalte (siehe „Seitenleiste nach Konten“); Posteingang, Gesendet, Entwürfe,
Archiv, Papierkorb und Ordner bleiben fest. Ausgeblendete Ansichten bleiben über die Befehlspalette („Gehe zu …“) und ihre Kürzel
erreichbar. Ist keine Ansicht eingeblendet, steht unter dem Etikett leise „Keine Ansicht
eingeblendet.“ (12 px, `text-tertiary`) und ein leiser Knopf „Ansichten bearbeiten …“ im Akzent
(ein Tab-Stopp mehr, nur in diesem Zustand) statt eines leeren Bands.

**Gespeichert** als UI-Einstellung im Kern (`UiPreferences.columnViews`, Schlüssel `ui.column_views`,
mit dem Einstellungs-Sync): alle Ansichten in der gewählten Reihenfolge mit `shown`; `[]` ist der
Standard, auch nach „Auf Standard zurücksetzen“. Eine Ansicht, die eine spätere Version neu bringt,
steht hinter der, der sie im Standard folgt, und ist eingeblendet; Einträge, die diese Version nicht
kennt (ein neueres Gerät), bleiben beim Speichern erhalten.

## Tastatur: Tab-Stopps, Bäume und Leiste

Tab springt von Bereich zu Bereich, die Pfeiltasten bewegen innerhalb eines Bereichs (Roving
Tabindex: genau ein Eintrag je Bereich hat `tabindex="0"`). Vorher war jeder Ordner mit seinem „…“
ein eigener Tab-Stopp; bei aufgeklappter Seitenleiste brauchte die echte App 46 Tastendrücke bis zur
Liste. Mit der Seitenspalte sind es mit einem Konto 11 vom Fensteranfang: Seitenleiste ausblenden,
Griff, Ansichten, Konto mit Ordnern, untere Gruppe, Kopf der Liste (Nur ungelesene, Listenoptionen,
Konversationen, Suche, Neue Mail), Liste. Jeder weitere Baum kostet einen Stopp, jedes weitere Konto einen (sein
Baum mit dem Konto als Wurzel), egal wie viele Ordner es hat.

**Bäume der Seitenspalte** (WAI-ARIA Tree View, Variante Navigation). Posteingänge (vereinter
Posteingang und Kontogruppen), Ansichten, gespeicherte Suchen, Favoriten und jedes Konto mit seinen
Ordnern sind je ein eigener Baum (`role="tree"`), kein gemeinsamer Baum mit Gruppen. Begründung:
Jeder Abschnitt bleibt ein benannter Bereich mit Überschrift, den Screenreader über Bereiche und
Überschriften direkt anspringen; Tab wird zum Sprung „nächster Abschnitt“, statt durch alle Favoriten
und Posteingänge zu den Ordnern des zweiten Kontos zu pfeilen. Seit der Seitenspalte ist das Konto
die Wurzel seines Baums (Ebene 1, seine Ordner ab Ebene 2): Der Kontoknopf hat nur noch eine Aufgabe,
Auf- und Zuklappen, genau die eines Baumknotens. Ebenso ist das Etikett von Ansichten, gespeicherten
Suchen und Favoriten die Wurzel ihres Baums.

| Taste | Wirkung im Baum |
|---|---|
| ↓ / ↑ | nächste / vorige sichtbare Zeile (kein Umlauf); öffnet nichts |
| → | zugeklappten Ordner, Konto oder Abschnitt aufklappen; aufgeklappten: zum ersten Eintrag darunter |
| ← | aufgeklappten Ordner, Konto oder Abschnitt zuklappen; sonst zum übergeordneten (bis zum Konto) |
| Pos1 / Ende | erste / letzte sichtbare Zeile |
| Buchstabe, Ziffer | nächste Zeile, deren Name so beginnt; schnell getippte Zeichen (500 ms) bilden ein Suchwort, findet es nichts, beginnt das Zeichen eine neue Suche; derselbe Buchstabe wiederholt geht weiter; Groß- und Kleinschreibung und Akzente zählen nicht |
| Eingabe, Leertaste | Ordner bzw. Ansicht öffnen (ein Platzhalter ohne Mails, ein Konto und ein Abschnittsetikett klappen auf und zu) |
| Umschalt+F10, Kontextmenütaste | Menü „…“ der Zeile, Fokus auf dem ersten Eintrag; Escape gibt den Fokus an die Zeile zurück; Rechtsklick öffnet dasselbe Menü |
| Alt+↑ / Alt+↓ | nur Favoriten: Eintrag verschieben, der Fokus bleibt auf ihm |
| Tab | verlässt den Baum; Tab hinein landet auf der gezeigten Zeile (`aria-current`), sonst auf der ersten |

Buchstaben sind im Baum Typeahead und keine Kürzel (`c`, `r` usw. wirken dort nicht); Satzzeichen
(`/` Suche, `?` Tastenübersicht) und Kürzel mit Cmd/Strg wirken weiter.

Semantik: Die Zeilen sind flach im DOM (`li role="treeitem"` direkt im Baum), die Hierarchie steht
in `aria-level`, `aria-posinset` und `aria-setsize` (wie FlatTree in Fluent UI); so umrahmt der
Fokusring eine Zeile und nie den aufgeklappten Teilbaum. Ordner mit Unterordnern haben
`aria-expanded`, die gezeigte Zeile `aria-current="page"`. Kein `aria-selected`: Im Navigationsbaum
folgt das Öffnen nicht dem Fokus (ein Ordner lädt erst mit Eingabe, Leertaste oder Klick). Der Name
der Zeile ist der sichtbare Text plus Zustände („Projekte, Farbe Grün, 2 ungelesen“). Der Pfeil vor
dem Namen ist für die Maus (Tooltip „Unterordner … zeigen“); der „…“-Knopf erscheint beim
Überfahren und solange die Zeile den Tastaturfokus hat und steht nicht in der Tab-Reihenfolge.
Gezogene Mails werden auf der Zeile selbst abgelegt.

**Leiste.** Die Ansichten oben und die Gruppe unten (in der schmalen Leiste die Konten, dazu
Aktivität, Ausgang, Einstellungen; in der Seitenspalte seit Stufe 23 der Fuß mit „Jetzt
abgleichen“ und Einstellungen, waagerecht) sind je eine senkrechte
Symbolleiste (`role="toolbar"`, `aria-orientation="vertical"`, „Mail-Ansichten“ und „Aktivität und
Einstellungen“): ↑/↓ und Pos1/Ende bewegen, Eingabe und Leertaste wirken wie bei jedem Knopf. Tab
kommt auf der aktiven Ansicht an, unten ohne aktive Ansicht auf dem gewählten Konto. Cmd/Strg+1 bis
8 bleiben, Cmd/Strg+Umschalt+S klappt die Seitenspalte ein und aus.

**Geprüft, unverändert.** Die Abschnittsliste der Einstellungen ist schon ein Stopp (Reiter mit
Pfeiltasten), danach kommt der Inhalt des Abschnitts. Im Lesebereich ist die Symbolleiste ein Stopp;
bis zum Text der Mail folgen „Als .eml speichern“, „Drucken“, „Schließen“, Empfänger, „…“ der Karte,
„Warum hier?“ und HTML/Text, zusammen 9 Tastendrücke. Das sind einzelne Bedienelemente eines
Dokuments, keine Liste; Eingabe auf einer Zeile der Liste setzt den Fokus ohnehin in den Lesebereich.

## Konversationsansicht (Entscheidung 0039)

**Standard an.** Listen zeigen eine Zeile je Konversation: Posteingang eines Kontos und vereinter
Posteingang (mit Priorität, Angepinntem, Zurückgekehrtem und Bündeln), normale Ordner, „Nur
ungelesene“, „Ungelesene oben“, „Alle anzeigen“ der Priorität und Suchtreffer. Später, Angepinnt,
Aufgaben und die Lese-Liste bleiben je Mail. Die Einstellung ist eine Oberflächen-Einstellung des
Kerns und wird wie die Schriftgröße zwischen Geräten abgeglichen.

**Zeile.** Steht an der neuesten Mail der Konversation im gezeigten Ordner. Absender-Spalte: bei
mehreren Absendern ihre Namen in der Reihenfolge des Gesprächs („Anna, Ada Lovelace, Bob“), sonst
der Absender. Betreff seit Stufe 17 (Feinschliff 24.11.2026) wie in Thunderbird der des Gesprächs:
der Betreff seiner ältesten Mail ohne Antwort- und Weiterleitungs-Präfixe („Re:“, „AW:“, „Fwd:“,
„WG:“, „Re[2]:“ …; Etiketten wie „[liste]“ bleiben), nicht der der neuesten Antwort; eine Mail allein
behält ihren Betreff samt Präfix. Die Suche findet weiter jeden Betreff; in Suchtreffern bleiben
die Markierungen, wo der gezeigte Betreff der des Treffers ist, sonst fehlen sie im Betreff. Nach dem
Betreff seit Stufe 17 „n Antworten“ mit Pfeil (siehe „Gespräche aufklappen“). Ungelesen (Punkt,
halbfett), Markierung und Büroklammer, sobald eine Mail der Konversation es ist bzw. hat. Der Name
der Zeile enthält den sichtbaren Text in derselben Reihenfolge, „n Antworten“ eingeschlossen. Eine Konversation steht nur einmal in der Liste: Steht
sie im Block „Priorität“, wiederholt sie sich darunter nicht. Suchtreffer: der neueste Treffer einer
Konversation ist ihre Zeile.

**Öffnen.** Seit Stufe 17 (Entscheidung 0049): Die Zeile öffnet im Lesebereich eine Mail, die
älteste ungelesene des Gesprächs, sonst die neueste, auch im vereinten Posteingang und in
Suchtreffern. Sie bleibt offen, solange die Zeile gewählt ist, auch wenn sie danach gelesen ist oder
eine neue Antwort die Zeile übernimmt.

**Aktionen.** Aktionen an der Zeile (Schnellaktionen, Auswahlleiste, Tastenkürzel, Ziehen auf einen
Ordner, Palette auf der Zeile) gelten der ganzen Konversation; welche Mails, entscheidet der Kern:
Archivieren, Löschen, Verschieben, Spam, Schlagwörter und Zurückstellen nehmen ihre Mails im
gezeigten Ordner; Gelesen, Markierung entfernen, Nicht mehr anpinnen und Nicht mehr zurückstellen
alle ihre Mails; Ungelesen, Markieren, Anpinnen, Aufgabe und Lese-Liste die Mail der Zeile. Die
Symbolleiste im Lesebereich wirkt auf die offene Mail allein. Öffnen markiert (mit „Beim Öffnen als
gelesen markieren“) seit Stufe 17 nur die gezeigte Mail als gelesen; „Gelesen“ an der Zeile
weiter die ganze Konversation. Aktionen an einer aufgeklappten Mail wirken auf sie allein.

**Umschalten.** Schalter „Konversationen“ im Kopf der Liste (gedrückt = an), Eintrag „Einzelne Mails
zeigen“/„Konversationen zeigen“ im Menü „Listenoptionen“ und in der Befehlspalette (Gruppe
Layout), Einstellungen → Lesen → „Konversationen“. Lehnt der Kern die Änderung ab, gilt der alte
Wert wieder und Lesen nennt den Grund.

## Gespräche aufklappen (Stufe 17, Entscheidung 0049)

Wunsch vom 24.11.2026 mit einem Bildschirmfoto von Thunderbird: ein Gespräch einmal in der Liste,
„3 Antworten“ mit Pfeil, aufgeklappt alle Mails eingerückt darunter mit einer feinen gepunkteten
Linie, rechts nur die gewählte Mail. Übernommen ist die Funktion, nicht das Aussehen.

**Pille „n Antworten“.** Nach dem Betreff (in der schmalen Liste in der Betreffzeile) statt der
Zahl der Mails: ein Pfeil nach rechts (12 px, Strich 2,25) und „3 Antworten“ (12 px mittel,
Tabellenziffern), 20 px hoch, rund, Fläche `badge`, Schrift `text-secondary`, beim Überfahren
`text-primary`. Aufgeklappt zeigt der Pfeil nach unten und die Pille nimmt den Akzent:
`accent-soft` mit Schrift `accent` (geprüft in `contrast.test.ts`). Der Pfeil dreht ohne Bewegung
(nur Farbübergänge, `motion.test.ts`). Tooltip „Antworten zeigen“ bzw. „Antworten ausblenden“. Ein
Klick klappt auf oder zu und wählt nichts; er ist ein Ziel für die Maus wie das Auswahlkästchen.
Die Schnellaktionen beim Überfahren liegen nie darüber (Stufe 18, Entscheidung 0052): Ein Klick auf
die Pille klappt auch dann auf und zu, wenn die Maus über der Zeile steht.
Der Betreff geht vor (Feinschliff 24.11.2026): Fehlt Platz, gibt erst die Pille ihr Wort ab („3
Antworten“, „3 Antw…“, „3“), dann erst wird der Betreff gekürzt; Pfeil und Zahl bleiben immer. Die
Pille schiebt nie die Zeit (sie steht in der breiten Liste in der Betreffspalte, in der schmalen in
der zweiten Zeile).

**Kindzeilen.** Eine Zeile je Mail des Gesprächs, älteste zuerst, in jeder Listenbreite einzeilig:
36 px komfortabel, 28 px kompakt (`--ui-child-row-height`). Von links: die Markenspalte wie in jeder
Zeile, auf der Linie (ungelesen der Punkt, beim Überfahren und bei Mehrfachauswahl das Kästchen;
seit Stufe 22 ohne Mini-Avatar), der Absender, wo die Absender der Gesprächszeile beginnen (13 px, halbfett wenn ungelesen, sonst normal; in jeder Breite so breit
wie der Name, höchstens ein Drittel), liegt die Mail in einem anderen Ordner als die Zeile, dessen
Name als Pille (`badge`, 12 px, „Gesendet“, „Entwürfe“, „Posteingang“), dann der Anfang des
Textes (13 px; `text-secondary` wenn ungelesen, sonst `text-tertiary`; ohne Vorschau der Betreff);
Absender, Pille und Text mit 8 px Abstand, der Text nimmt den Rest bis zu Symbolen und Zeit und wird
erst gekürzt, wenn er nicht mehr passt (Feinschliff 24.11.2026; vorher stand der Absender in der
breiten Liste in der festen Spalte und kürzte den Text früh). Dann Büroklammer, Markierung,
ausstehende Änderung und die Zeit (12 px, Tabellenziffern, ungelesen mittel in Primärfarbe).
Fläche, Auswahl (`selected`), Überfahren (`hover`), Fokusring und Schnellaktionen wie bei jeder
Zeile, auch in den Karten von Priorität und Bündeln.

**Gelöschtes (Stufe 27, Entscheidung 0095).** Eine Mail, die nur noch im Papierkorb oder im Spam
liegt, gehört nur dort zum Gespräch; in jeder anderen Ansicht verlässt sie es samt Zahl der Pille,
Ungelesen und Absendern (wie bei Gmail und Thunderbird). Wird eine Kindzeile gelöscht, verschwindet
sie also, die Zahl sinkt, und bleibt nur eine Mail, wird das Gespräch zur einzelnen Zeile;
„Rückgängig“ bringt sie zurück. Ist der gelöschte Entwurf gerade im Composer offen, steht dort oben
ein ruhiger Hinweis (`Notice` „info“): „Dieser Entwurf wurde gelöscht. Er wird nicht mehr als
Entwurf aufbewahrt. Schreibst du weiter, wird er als neuer Entwurf gesichert.“ Der Composer bleibt
offen und bearbeitbar.

**Linie.** 1 px gepunktet in `border-strong` (Punkte wirken leiser als die Farbe), mittig unter der
Markenspalte (`--ui-tree-line-start`, seit Stufe 22; vorher unter dem Avatar). In der aufgeklappten
Zeile beginnt sie an der Marke, in der breiten wie in der schmalen Liste: breit in der Mitte der
Zeile, schmal in der Mitte der ersten Zeile (in einem Kasten vom oberen Rand des Inhalts bis zum
unteren der Zeile, so braucht sie keine Höhen); der Punkt für ungelesen deckt ihren Anfang. Sie läuft
ohne Lücke durch jede Kindzeile und endet in der Mitte der letzten, unter deren Marke. Ladezeilen
und Hinweise liegen auf derselben Linie.

**Laden und Fehler.** Die Mails laden beim Aufklappen. Solange: eine Kindzeile mit zwei ruhigen
Balken (`badge`, `hover`) und für Bildschirmleser „Konversation wird geladen“; die Zeile ist
`aria-busy`. Scheitert es: „Die Konversation konnte nicht geladen werden. Erneut versuchen“ in
`danger`, beim Überfahren unterstrichen, als Baumeintrag (Eingabe, Leertaste, Klick). Hat das
Gespräch mehr als 1.000 Mails, steht über den neuesten 1.000 „Zeigt die neuesten 1.000 von n Mails.“
(12 px, `text-tertiary`).

**Baum.** Die Liste ist in der Konversationsansicht ein `tree` (sonst eine `listbox`), flach im DOM
wie die Bäume der Seitenspalte; Ebene, Position und Größe der Geschwister an jeder Zeile,
`aria-expanded` an Gesprächen mit Antworten und an Bündeln (deren Mitglieder Ebene 2, deren Mails
Ebene 3). Der Name einer Kindzeile ist ihr sichtbarer Text in Lesereihenfolge plus Zustände
(„Ungelesen, Anna, in Gesendet, Montag?, 09:12“).

| Taste | Wirkung in der Liste der Gespräche |
|---|---|
| → | zugeklapptes Gespräch oder Bündel aufklappen; aufgeklapptes: zur ersten Zeile darunter |
| ← | aufgeklapptes Gespräch oder Bündel zuklappen; sonst zur Zeile, zu der die Zeile gehört |
| ↓ / ↑, j / k | nächste / vorige sichtbare Zeile, Kindzeilen eingeschlossen (Lade- und Hinweiszeilen nicht) |
| Umschalt + ↓ / ↑ | Auswahl über Gesprächs- und Kindzeilen erweitern |
| Eingabe | die Mail der Zeile öffnen und den Fokus in den Lesebereich |

Klappt ein Gespräch zu, während der Cursor auf einer seiner Mails steht, geht er auf die
Gesprächszeile. Aufgeklappte Gespräche bleiben aufgeklappt, gewählte gewählt, während die Liste
nachlädt, neu sortiert oder eine neue Antwort die Zeile übernimmt.

**Rechts.** Immer genau eine Mail (siehe „Konversationsansicht“, „Öffnen“). Aus der früheren
Ansicht des ganzen Gesprächs bleiben Titel, KI-Chips (das Panel arbeitet mit dem Gespräch der
Zeile), Antwortzeile und Schnellantwort; eine KI-Quelle aus dem offenen Gespräch klappt es in der
Liste auf und wählt ihre Zeile.

**Geprüft** in den Desktop-Tests (`conversations.e2e.mjs`) hell und dunkel bei 1200 × 800, axe ohne
schwere Befunde, Bildschirmfotos `conversations-*.png` (nicht eingecheckt). Seit dem Feinschliff
misst der Test in der breiten und der schmalen Liste: Betreff des Gesprächs, Betreff erst gekürzt,
wenn das Wort der Pille weg ist, Zeit ganz in der Zeile, Linie von der Marke (vor Stufe 22: vom
Avatar) bis zur letzten Mail ohne Lücke, Absender der Kindzeilen so breit wie ihr Name, Text bis zum
Rand; im vereinten Posteingang mit zwei Konten Namen erst gekürzt, wenn das Konto nur noch Punkt ist.

## Erster Start (Stufe 15, Entscheidung 0044)

Eine neue Installation (kein Konto, erster Start nie beendet) zeigt statt des Rahmens eine
geführte Einrichtung. Ruhig und kurz: eine Karte, fünf Schritte, jeder überspringbar.

**Aufbau.** Fläche `canvas`; oben ein Band so hoch wie der Kopf der Liste (unter macOS liegen dort
die Fensterknöpfe, das Band verschiebt das Fenster), rechts darin der leise Knopf „Einrichtung
überspringen“ (nicht auf dem letzten Schritt). Darunter mittig eine Karte (`surface-raised`,
Rundung 16, `shadow-panel`, höchstens 40 rem breit und `first-start-height` 44 rem hoch, in
niedrigen Fenstern so hoch wie der Platz): oben die Schrittleiste, in der Mitte der Schritt (scrollt
allein), unten die Fußzeile mit „Zurück“ links und dem Hauptknopf rechts. Die Karte hat auf jedem
Schritt dieselbe Höhe, damit die Schrittleiste nicht springt. Linien in der Karte in `border`
(nicht `border-subtle`, das auf `surface-raised` im dunklen Modus verschwindet).

**Schrittleiste.** Fünf gleich breite Segmente (Willkommen, Konto, Darstellung, Optional, Fertig):
ein 4-px-Balken (erledigt und aktuell `accent-fill`, offen `track`) und der Name darunter (12 px;
aktuell halbfett in Primärfarbe, erledigt sekundär, offen tertiär). Als Liste in einer `nav`
„Schritte der Einrichtung“; der aktuelle Schritt hat `aria-current="step"`, erledigte tragen
„, erledigt“ für Screenreader. Die Leiste ist keine Navigation zum Anklicken: Vor und zurück
geht es über die Fußzeile.

**Schritte.**

| Schritt | Inhalt | Fußzeile |
|---|---|---|
| Willkommen | Wortmarke, „Willkommen“, ein Satz, was die App ist, ein Satz zum Ablauf, die vier Zusagen als Gruppe mit Haarlinien; mittig | „Los geht’s“ |
| Konto | „Dein erstes Konto hinzufügen“ und ein Satz; das Formular der Kontoeinrichtung ohne eigenen Titel, „Zurück zu den Konten“ und „Abbrechen“. Nach dem Hinzufügen ersetzt eine Erfolgsmeldung das Formular („… ist eingerichtet“, liest vorerst nur), der Fokus liegt darauf | Zurück, „Später einrichten“ (Zweitknopf); nach dem Konto „Weiter“ |
| Darstellung | Thema als drei Kacheln mit Symbol (System, Hell, Dunkel) wie die Akzent-Kacheln darunter (`AccentPicker` unverändert); beides gilt sofort | Zurück, Weiter |
| Optional | Eine Gruppe mit drei Zeilen (Symbolkachel, Titel, ein Satz): Einstellungs-Sync mit „Jetzt einrichten“ (ohne Konto nur der Hinweis, dass er eins braucht; eingeschaltet „An“ mit Haken), KI nur als Satz, wo man sie einschaltet (zuerst MCP), Updates als Schalter „Automatisch nach Updates suchen“ (aus, Text wie unter Über; fehlt in Builds ohne Updater). „Jetzt einrichten“ zeigt die Seite des Einstellungs-Sync im Schritt; der erste Knopf der Fußzeile heißt dann „Zurück zur Einrichtung“ | Zurück, Weiter |
| Fertig | Haken in einem Kreis (`accent-soft`), „Alles bereit“, ein Hinweis: das Konto liest nur, Änderungen erlaubt man unter Einstellungen → Konten → Konto → „Änderungen erlauben“ (ohne Konto: wo man eins hinzufügt); „Alles … später in den Einstellungen“; mittig | Zurück, „Posteingang öffnen“ bzw. „… verwenden“ |

**Verhalten.** Der Fokus geht bei jedem Schritt auf dessen Überschrift (`h1`, nicht in der
Tab-Reihenfolge, ohne Ring, weil sie kein Bedienelement ist); der Schritt beginnt oben. Besuchte
Schritte bleiben verborgen erhalten, so behält das Formular bei Zurück und Weiter seine Eingaben.
Escape tut nichts. Die Update-Frage gilt als beantwortet, sobald der Schritt „Optional“ nach vorn
verlassen oder von dort übersprungen wird; danach kommt die Karte nach dem ersten Konto nicht mehr.
Wer vorher überspringt, bekommt sie wie bisher nach dem ersten Konto (0037). Keine Bewegung außer
den Farbübergängen der Bedienelemente; „Bewegung reduzieren“ des Systems schaltet auch die ab
(0030). Kann das Ende nicht gespeichert werden, steht der Fehler über der Fußzeile, und der
Schritt bleibt.

**Geprüft** in Hell und Dunkel bei 1200 × 800 (Standardfenster der Desktop-Tests) und 900 × 600:
nichts scrollt seitwärts, die Karte bleibt im Fenster, Fußzeile und „Einrichtung überspringen“
bleiben sichtbar; bei 900 × 600 scrollen Willkommen, Konto und Optional in der Karte.

## Kontakte (Stufe 17, Entscheidung 0050)

Wunsch vom 24.11.2026: jede Adresse wird Kontakt, eine schön gestaltete Kontaktseite mit guter
Suche, Spam-Adressen sperren. Die eigenen Bilder dieses Wunschs sind seit Stufe 22 wieder entfernt
(Entscheidung 0072: „Alles mit Bildern raus aus dem Client.“).

**Ansicht.** „Kontakte“ ist eine eigene Ansicht (Spalte nach „Gespeicherte Ansichten“, Leiste,
Befehlspalette), über alle Konten, mit eigenem Kopf („Kontakte“, darunter „Aus den Mails auf diesem
Gerät“). Links die Liste (22 rem, Fläche `surface-list`, Haarlinie zum Detail), rechts der gewählte
Kontakt (Fläche `surface`, Inhalt höchstens `--ui-content-max-width`, 32 px Rand).

**Suche und Filter.** Oben in der Liste ein Suchfeld mit Lupe („Name, Adresse oder Domain“, Label
für Bildschirmleser „Kontakte durchsuchen“), sucht nach 120 ms Tipp-Pause; darunter das Kästchen
„Listen und Systemadressen zeigen“ (aus: nur Personen). Pfeil runter springt vom Feld in die Liste,
Escape leert das Feld.

**Zeile.** Name (14 px mittel; kein Avatar, Stufe 22) mit Pillen „Liste“/„System“ (`badge`) und „Spam“ (`danger` auf zartem Rot), darunter
die Adresse (12 px `text-secondary`), rechts das Datum der letzten Mail (12 px, Tabellenziffern, wie
die Zeitspalte der Mailliste). Gewählt `selected`, sonst beim Überfahren `hover`, abgerundet wie
Listenzeilen. Die Liste ist eine `listbox` mit `aria-activedescendant`: Pfeiltasten, Pos1, Ende,
Bild auf/ab wählen und zeigen den Kontakt, Eingabe setzt den Fokus auf seinen Namen. Am Ende
„Weitere Kontakte zeigen“.

**Kontakt.** Oben Name (20 px halbfett), Pillen, Adresse (14 px), bei Listen und Systemadressen
ein Satz, was das heißt (kein Bild, Stufe 22). Darunter eine Reihe Knöpfe: „Mail schreiben“ (Hauptknopf), „Alle Mails
anzeigen“ (Suche `from:` über alle Konten), „Als Spam markieren“ bzw. „Kein Spam“, „Name
bearbeiten“. Dann Abschnitte mit 14-px-Überschrift: „Adressen“ (Karte mit einer Zeile je Adresse:
Adresse, darunter „12 gesendet · 30 empfangen · in 2 weiteren · zuletzt 20.11.2026“, „Trennen“ an
zusammengeführten), „Notiz“ (Textfeld, „Notiz speichern“, Hinweis zum Sync) und „Letzte Mails“
(Karte mit bis zu acht Mails, Betreff, Anfang, Datum; ein Klick öffnet die Mail im eigenen Fenster).

**Als Spam markieren.** Sperrt sofort. Liegen Mails davon in Konten mit Schreibzugriff, fragt ein
neutraler Dialog „Auch 3 vorhandene Mails in den Spam-Ordner verschieben?“ mit „In den
Spam-Ordner“ und „Liegen lassen“ (Ausnahme von „ein Dialog nur bei endgültigem Löschen“ wie die
Frage beim Verschieben zwischen Konten: es geht um viele Mails auf dem Server). Der Hinweis unten
sagt, was geschah, und was in Konten ohne Schreibzugriff geblieben ist; „Rückgängig“ hebt Sperre
und Verschieben auf.

**Leer.** Ohne Kontakte: „Noch keine Kontakte“ mit dem Satz, woher sie kommen (keine Beispiele).
Ohne Treffer: „Kein Kontakt passt zu „…“.“ Rechts ohne Auswahl „Wähle einen Kontakt“.

**Einstellungen → Kontakte** erklärt kurz, verweist mit „Kontakte öffnen“ auf die Ansicht und
behält die Vorschläge für Doppelte.

## Popup für neue Mails (Stufe 18, Entscheidung 0051)

Wunsch vom 24.11.2026: Kommt neue Mail an, öffnet sich unten rechts am Bildschirmrand ein Popup
mit Absender, kurzem Textausschnitt und den Knöpfen „Lesen“ und „Löschen“.

**Fenster.** Ein eigenes Fenster ohne Rahmen, 360 px breit, 16 px über Dock bzw. Taskleiste und
vom rechten Rand des Arbeitsbereichs, immer oben, auf jedem Space. Die Fläche ist
`surface-raised`; Rundung 16 (`radius-panel`, auf macOS über die Inhaltsebene, unter Windows 11
vom System) und der Schatten des Systems. Die Höhe folgt den Karten. Es nimmt nie den Fokus: kein
Tastaturfokus, kein Aktivieren der App beim Erscheinen; der erste Klick trifft den Knopf.

**Karte.** Eine je Mail, neueste oben, höchstens drei, getrennt durch Haarlinien
(`border-subtle`), Innenabstand 12/16 px:

```
┌──────────────────────────────────────────────┐
│ Bob Example                         15:04  × │
│ Mittagessen morgen?                          │
│ Hallo Alice, hast du morgen Zeit für …       │
│ … zweite Zeile des Ausschnitts               │
│ ● In Arbeit                                  │
│ [Lesen] [Löschen]                            │
├──────────────────────────────────────────────┤
│ 2 weitere im Posteingang                     │
└──────────────────────────────────────────────┘
```

- Kein Bild und keine Initialen (Stufe 22, Entscheidung 0072): der Text beginnt am Rand der Karte.
- Absender 14 px halbfett (Name, sonst Adresse, sonst „Unbekannter Absender“), Zeit 12 px
  `text-secondary` mit Tabellenziffern wie die Zeitspalte, daneben Schließen (×, 24 px).
- Betreff 13 px mittel, eine Zeile; Ausschnitt 13 px `text-secondary`, höchstens zwei Zeilen,
  reiner Text; fehlt er noch, rückt er nach, sobald der Body da ist.
- Nur bei mehreren Konten: Punkt in der Kontofarbe und „In <Konto>“ (12 px).
- „Lesen“ ist der Hauptknopf, „Löschen“ der Zweitknopf (32 px). Nur lesendes Konto: „Löschen“
  gesperrt, darunter in 12 px der Grund („Nur lesendes Konto: Zum Löschen musst du Änderungen
  unter Einstellungen → Konten erlauben.“), mit dem Knopf über `aria-describedby` verbunden.
- Gelöscht: die Karte wird eine Zeile „Gelöscht · <Betreff>“ mit „Rückgängig“ (leiser Knopf) und
  Schließen und geht nach fünf Sekunden auf dem Bildschirm.
- Verborgene Inhalte: „Neue Nachricht“, keine Zeile mit Betreff oder
  Ausschnitt, nur „Lesen“; bei mehreren Konten das Konto.
- Ein Fehler steht unter den Knöpfen in `danger` („Hat nicht geklappt: …“, `role="alert"`).
- **Ganze Karte** (Stufe 27, 0093): Ein Klick irgendwo auf die Fläche der Karte (Absender, Zeit,
  Betreff, Ausschnitt, Konto, Rand) wirkt wie „Lesen“; „Löschen“, Schließen und jedes andere
  Bedienelement der Karte behalten nur ihre eigene Wirkung, auch gesperrt. Über der Fläche die
  Hand und ein leichter Ton (`hover`); über einem Knopf weichen beide dessen Pfeil und Hover.
  Gelöscht (Zeile mit „Rückgängig“) öffnet ein Klick nichts, ohne Hand und Ton. Die Karte bleibt
  ein `article` ohne Rolle und Tab-Stopp; Tastatur und Bildschirmleser nehmen „Lesen“.

**Mehr als drei.** Unter den Karten eine Zeile „N weitere im Posteingang“ (13 px, Akzent), die
das Popup schließt und den Posteingang zeigt.

**Zeit.** Nach zehn Sekunden auf dem Bildschirm blendet sich das Popup aus, nie, solange der
Zeiger darauf ist; jede neue Mail beginnt die Zeit von vorn. Es zählt nur sichtbare Zeit: Liegt
der Sperrbildschirm darüber oder schläft der Bildschirm, wartet das Popup auf den Menschen. Kommt eine Minute lang kein Zeichen vom Zeiger, gilt er als
fort (ein Fenster, das nie Key wird, hört womöglich nicht jedes Verlassen). Keine eigene Bewegung: Karten erscheinen und gehen sofort
(Entscheidung 0030).

**Bildschirmleser.** Das Popup ist der Hauptbereich „Neue Mail“ (unsichtbare Überschrift erster
Ebene), jede Karte ein `article`, benannt nach dem Absender; eine höfliche Live-Region sagt „Neue Nachricht von <Absender>: <Betreff>“
(bei mehreren „N neue Nachrichten“, bei verborgenen Inhalten nur „Neue Nachricht“). Das Fenster
nimmt den Fokus nicht; alles, was es anbietet, geht auch im Hauptfenster.

**Einstellungen → Mitteilungen.** Unter „Neue Mails“ die Wahl „Neue Mails zeigen als“: „Popup von
<Produkt>“ (Standard) oder „Mitteilung des Systems“.

## Im Hintergrund, Symbol und Zähler (Stufe 21, Entscheidungen 0068 bis 0070)

**Fenster schließen.** Schließen (roter Knopf, ⌘W, Alt+F4) lässt die App weiterlaufen; das Fenster
verschwindet ganz (unter Windows auch der Taskleisten-Knopf). Beim ersten Mal bleibt es einmal
offen und erklärt im Dialog der App (`ConfirmDialog`, neutral, Symbol „Info“): Titel
„Vice Mail läuft weiter“, ein Absatz je System (wie man das Fenster wieder öffnet und wie man
beendet) und der Satz, wo man es ändert. Knöpfe: Abbrechen (Fokus, Escape), „Vice Mail beenden“
(zweiter Knopf), „Weiterlaufen“ (Hauptknopf). Danach nie wieder auf diesem Gerät. Ein neues
Fenster öffnet sich an Ort und Größe des alten (maximiert bleibt maximiert).

**Symbol in der Menüleiste (macOS).** Die einfarbige Glyphe aus `docs/brand/glyph-mono.svg` als
Vorlagenbild, 18 pt hoch: macOS färbt sie für helle und dunkle Menüleisten, sie folgt dem
Hervorheben beim Klick. Die Zahl ungelesener Mails steht als Text rechts daneben (Systemschrift),
ohne Zahl nur die Glyphe. Ein Klick öffnet das Menü.

**Symbol im Infobereich (Windows).** Das farbige App-Symbol in seiner eigenen kleinen Größe
(16/20/24/32 px bei 100–200 %), die Zahl in einem roten Abzeichen unten rechts, 5/8 des Symbols
hoch: ein Kreis oder eine Pille, so breit wie die breiteste Zahl gleicher Länge, höchstens „99+“,
mit einem Pixel Abstand vom Symbol ausgeschnitten; wo runde Enden zu wenig Platz lassen, mit
engeren Ecken, damit eine Ziffer nie kleiner ist als zwei. Ziffern wie in der Taskleiste (unten).
Der Tooltip nennt die Zahl („Vice Mail: 3 ungelesen“). Linksklick öffnet das Fenster, Rechtsklick
das Menü.

**Menü.** „Vice Mail öffnen“, „Neue Nachricht“, Trenner, „Mitteilungen pausieren ›“ (Für
1 Stunde, Bis morgen, Trenner, während einer Pause die graue Zeile „Pausiert bis 14:30“, dann
„Mitteilungen fortsetzen“, nur während einer Pause wählbar), Trenner, „Vice Mail beenden“. Texte
in der Sprache der Oberfläche (Englisch in Titel-Schreibung wie in macOS-Menüs), Uhrzeit im
12- oder 24-Stunden-Format der Sprache.

**Zähler auf dem Taskleisten-Knopf (Windows).** Rot (`#D93025`, weiße Ziffern 4,6:1) in genau
der Größe, in der Windows ihn zeigt (16 logische Pixel: 16/20/24/28/32/40 px). Stufe 22
(Entscheidung 0080): Ziffern aus Selawik Semibold (Microsofts quelloffener Ersatz für Segoe UI),
für genau diese Pixelgröße eingepasst: Grundlinie, Ziffernhöhe und Striche auf ganzen Pixeln, nur
Bögen und Schrägen mit weichen Pixeln, Weiß in linearem Licht ins Rot gemischt. Ein Kreis für eine
Ziffer; für zwei Ziffern und „99+“ ein Rechteck mit runden Ecken so breit wie das Bild, wenn es
größere Ziffern fasst. Alle Zahlen gleicher Länge in derselben Größe (die Zahl springt nicht),
immer mit rotem Rand um die Ziffern. Bei 100 %: 9 px hohe Einzelziffern, 8 px zwei Ziffern, 6 px
„99+“. Das „+“ sind zwei Balken auf dem Pixelraster. Bilder aller Zahlen bei 100–200 %:
`badge::tests::write_previews`.

**Einstellungen.** Allgemein → „Im Hintergrund“ (Überschrift 14 px wie „Standard-Mail-App“):
Schalter „Weiterlaufen, wenn das Fenster geschlossen wird“ mit Beschreibung je System, unter
macOS „Symbol in der Menüleiste zeigen“, unter Windows stattdessen ein Satz zum Symbol im
Infobereich, „Mit dem System starten“ (in Entwicklungs-Builds gesperrt, mit Grund). Mitteilungen
→ „Mitteilungen pausieren“ direkt unter dem Hauptschalter: Beschreibung, während einer Pause die
Statuszeile mit durchgestrichener Glocke („Pausiert bis 14:30“, `role="status"`), Knöpfe „Für
1 Stunde“, „Bis morgen früh“ (sekundär) und „Fortsetzen“ (leise, nur während einer Pause).

## Windows 11: Mica, Titelleiste, Andock-Layouts (Stufe 22, Entscheidung 0079)

**Rahmen.** Unter Windows bleibt die native Titelleiste mit den nativen Knöpfen; beim Überfahren
von Maximieren zeigt Windows die Andock-Layouts. Unter Windows 11 liegt Mica in der Titelleiste
jedes App-Fensters (hell oder dunkel wie die App, mit ihr wechselnd). Im Hauptfenster läuft das
Material ohne Naht links herunter: Rahmen, schmale Leiste und angedockte Spalte der Konten und
Ordner sind durchsichtig (`data-chrome`), ihre Texte, Symbole, Zähler und Fokusringe stehen auf
Mica (geprüft gegen das dunkelste helle und das hellste dunkle Mica, 4,5:1 und 3:1). Überfahren und
Auswahl in der Spalte behalten ihre Flächen (`rail-hover`, seit Stufe 23 `rail-selected`).

**Undurchsichtig** bleiben Liste, Lesebereich, Composer, Einstellungen, KI-Seitenleiste, Menüs,
Dialoge, Hinweise und die Spalte, wenn sie in einem schmalen Fenster über dem Inhalt liegt. Fenster
für Mails, Entwürfe, `.eml` und Quelltext haben Mica nur in der Titelleiste; das Popup für neue
Mails bleibt, wie es ist.

**Ohne Mica** (Windows 10, Transparenzeffekte aus, Kontrastdesign, macOS) sieht alles aus wie
vorher: dieselben Flächen aus `tokens.css`, keine Durchsicht. Wird Transparenz ausgeschaltet oder
ein Kontrastdesign eingeschaltet, während ein Fenster offen ist, werden Rahmen, Leiste und Spalte
sofort wieder undurchsichtig.

## Sortieren, Tabelle und Schnellfilter (Stufe 19, Entscheidungen 0061, 0062)

Wunsch vom 24.11.2026 nach dem Vergleich mit Thunderbird: die Liste sortieren, als Tabelle zeigen
und schnell filtern.

**Ansichtsmenü im Kopf.** In Ordnern, Posteingängen und vereinten Ansichten steht vor dem Menü
„Listenoptionen“ ein Knopf mit dem Pfeil der Richtung (seit Stufe 23 in der Werkzeugleiste nur das
Symbol, vorher mit dem Namen des Schlüssels „Datum“), sein Name sagt die ganze Reihenfolge
(„Sortiert nach Datum, Neueste zuerst“). Sein Menü (Menüknopf nach
WAI-ARIA, `menuitemradio`/`menuitemcheckbox` in benannten Gruppen, Häkchen in Akzentfarbe):

```
 Sortieren nach        Reihenfolge          Breite Liste als     Spalten (nur Tabelle)
 ✓ Datum               ✓ Neueste zuerst     ✓ Zeilen             ✓ Markiert
   Absender              Älteste zuerst       Tabelle            ✓ Anhang
   Empfänger (Gesendet, Entwürfe)                                ✓ Absender
   Betreff               (Namen, Betreff: A bis Z / Z bis A;       Empfänger
   Größe                  Größe: Größte / Kleinste zuerst)       ✓ Konto (gemischte Konten)
                                                                 ✓ Datum  ✓ Größe
```

Das Menü darf fast die Höhe des Fensters nehmen, bevor es rollt. Ein anderer Schlüssel beginnt in seiner Richtung (Namen und Betreff A bis Z, Datum und Größe
absteigend). Gespeichert je Ansicht auf diesem Gerät; „neueste zuerst“ ist der Standard. In einer
anderen Reihenfolge hat die Liste keine Datumsabschnitte, keine Bündel und keinen Block oben;
„Ungelesene oben“ steht im Menü „Listenoptionen“ dann gesperrt mit dem Zusatz „nur bei ‚Neueste
zuerst‘“.

**Tabelle.** Die breite Liste (ab 720 px, also nicht neben dem Lesebereich) als Tabelle. Über der
Liste die Spaltenköpfe, 32 px hoch auf `surface-list` mit Haarlinie darunter, Text 12 px
halbfett `text-tertiary`, der sortierte Kopf `text-primary` mit Pfeil (↑ aufsteigend, ↓
absteigend). Sortierbare Köpfe sind Knöpfe; Markiert und Anhang zeigen nur ihr Symbol. Spalten:

| Spalte | Breite (Standard) | Inhalt |
|---|---|---|
| Auswahlkästchen | 16 px | die Markenspalte jeder Zeile: ungelesen-Punkt, wird beim Überfahren zum Kästchen; nach dem Vorlauf der Zeile (16 px) wie in der Liste, der Kopf mit gleichem Platzhalter (Stufe 22) |
| Markiert, Anhang | 32 px, fest | Fahne in `warning`, Büroklammer in `text-tertiary` |
| Absender (Gesendet, Entwürfe: Empfänger) | 200 px | wie die Spalte Absender der Zeile, halbfett wenn ungelesen |
| Empfänger | 200 px, aus | alle Empfänger, `text-secondary` |
| Betreff | der Rest, mindestens 160 px | Betreff, Pille „n Antworten“, Markierungen; beim Überfahren die Schnellaktionen am Ende der Zelle |
| Konto | 120 px, nur wo sich Konten mischen | Punkt in der Kontofarbe und Kurzname |
| Datum | 136 px | wie die Zeitspalte der Zeile |
| Größe | 88 px | „12 kB“ in der Sprache der Oberfläche, rechtsbündig |

Zeilenhöhe, Auswahl, Fokusring und Schnellaktionen wie bei den Zeilen. Die Mails eines
aufgeklappten Gesprächs bleiben einzeilige Kindzeilen (Stufe 17) und stehen nicht in den Spalten;
Bündel und der Block oben (nur bei „neueste zuerst“ im Posteingang) werden wie in den Zeilen
gezeichnet. Die Zellen sind ein
CSS-Grid aus `--table-columns`, das Kopf und Zeilen teilen (per CSSOM gesetzt, CSP), beide mit
demselben Rand für die Bildlaufleiste. Am Ende jeder ziehbaren Spalte ein Griff wie an der
Grenze zum Lesebereich (8 px, Linie in `accent-fill` beim Überfahren und Ziehen; ← → 16 px, Pos1
und Ende auf 48 bzw. 800 px, Doppelklick auf den Standard); gespeichert, sobald er 400 ms ruht.
Für Bildschirmleser ist der Kopf eine Tabelle mit einer Kopfzeile (`columnheader`, `aria-sort`),
die Liste bleibt `listbox` oder Baum mit denselben Namen der Zeilen wie bisher. Auch unter
Einstellungen → Darstellung: „Darstellung der Liste: Zeilen / Tabelle“.

**Schnellfilter.** Eine Leiste über der Liste derselben Ansichten, 40 px auf `surface-list` mit
Haarlinie (`border-subtle`) darunter, Innenabstand 4/16 px. Seit Stufe 23 (0084) eingeklappt: Der
Filterknopf in der Werkzeugleiste über der Liste zeigt sie (ihr Textfeld bekommt den Fokus) und
klappt sie wieder ein; solange ein Filter gesetzt ist, bleibt sie und der Knopf zeigt es;
Cmd/Ctrl+Umschalt+K zeigt sie auch:

```
 (o Ungelesen) (o Markiert) (o Mit Anhang) (o Von Kontakten) (o Schlagwort ▾)  [o Diese Mails filtern     ]  12 Treffer  × Zurücksetzen
```

- `o` steht für das Symbol (Lucide, 16 px): Brief, Fahne, Büroklammer, Person, Etikett, Lupe.
- Schalter als Chips, 32 px hoch (wie die Knöpfe des Kopfes), rund (`rounded-full`), Haarlinie `border`; an: Akzentrand,
  `accent-soft`, Text in `accent` mittel (`aria-pressed`). „Schlagwort“ ist ein Chip mit Menü: „Kein
  Schlagwortfilter“ und die Schlagwörter der Ansicht; gewählt heißt der Chip „Schlagwort: Projekt“.
- Textfeld 32 px, mindestens so breit wie die Absenderspalte, nimmt den Rest der Zeile: Lupe,
  Platzhalter „Diese Mails filtern“, Name „Nach Absender, Betreff und Text filtern“. Suchsprache
  wie in der Suche.
- Solange etwas gesetzt ist: die Trefferzahl (12 px, `text-secondary`, Tabellenziffern, höfliche
  Live-Region) und „Zurücksetzen“ (leiser Knopf in Akzentfarbe). Findet nichts: die leere Ansicht
  „Keine passenden Mails“ mit dem Hinweis, den Filter zu ändern oder zurückzusetzen.
- Schmaler als 800 px (`--ui-filter-compact-below`, etwa neben dem Lesebereich) zeigen die Chips
  nur ihr Symbol: 32 × 32 px, rund, der Name bleibt ihr Name für Screenreader und steht als
  Tooltip; das Feld ist dann mindestens 160 px breit (`--ui-field-min-width`), der Platzhalter
  endet mit „…“. So bleibt die Leiste bei 384 px eine Zeile und endet auf einer Linie mit der
  Symbolleiste des Lesebereichs (Stufe 21, Entscheidung 0071; vorher drei Zeilen). Noch schmaler
  bricht das Feld in die nächste Zeile um.
- „Nur ungelesene“ (Stufe 16) ist der Chip „Ungelesen“; der Schalter im Kopf entfällt.
- Tastatur: Chips und Schlagwort sind eine Werkzeugleiste (ein Tab-Stopp, ← →), Feld und
  „Zurücksetzen“ eigene Stopps; Escape im Feld leert den Text, ein zweites den Filter;
  Cmd/Ctrl+Shift+K setzt den Fokus ins Feld.

## Kontextmenü der Mails (Stufe 21, Entscheidung 0064)

Rechtsklick auf eine Zeile, die Kontextmenü-Taste oder Umschalt+F10 auf der Cursorzeile öffnen in
jeder Liste (Ordner, vereinter Posteingang, Ansichten wie Später oder Markiert, Suchergebnisse,
Tabelle) ein Menü in der Art von Thunderbird:

```
 ┌──────────────────────────────────┐
 │  ↩   ▭   ⛉   🗑                  │  Antworten, Archivieren, Spam, Löschen (feste Plätze)
 ├──────────────────────────────────┤
 │ 👁 Öffnen                      › │  Im Lesebereich, In neuem Fenster
 │ ↩ Antworten und Weiterleiten   › │  Antworten, Allen, Weiterleiten, Als Anhang, Umleiten
 ├──────────────────────────────────┤
 │ ✉ Als gelesen markieren     ⇧I   │
 │ ⚑ Markieren                    › │  gelesen, ungelesen, markieren, Markierung entfernen
 │ 📌 Anpinnen                      │
 │ 🕓 Zurückstellen               › │  Zeiten wie im Auswahlfenster, Datum und Uhrzeit wählen …
 │ ☑ Als Aufgabe markieren          │
 │ 📖 Zum Lesen vormerken           │
 │ ✉ Erinnern, wenn keine Antwort › │  (eigene Mails)
 ├──────────────────────────────────┤
 │ ⇥ Verschieben in               › │  Ordner wählen … (V), Ordner des Kontos, andere Konten ›
 │ ⧉ Kopieren in                  › │  Ordner dieses und anderer Konten
 │ 🏷 Schlagwörter                 › │  Schlagwörter der Ansicht mit Häkchen, bearbeiten …
 ├──────────────────────────────────┤
 │ Als neu bearbeiten · Quelltext anzeigen ⌘U · Als .eml-Datei speichern … · Drucken … │
 ├──────────────────────────────────┤
 │ 🔒 Nur lesend: …  Änderungen erlauben …  │  (nur bei einem Konto ohne Schreibzugriff)
 └──────────────────────────────────┘
```

- **Ziel.** Die Auswahl, wenn die Zeile dazugehört, sonst die Zeile allein: Sie bekommt einen
  gestrichelten Ring (`focus-ring`), die Auswahl bleibt, nichts wird geöffnet oder als gelesen
  markiert. Kindzeilen wirken allein, Gesprächszeilen auf ihr Gespräch.
- **Einträge** aus dem Aktionsverzeichnis wie die Symbolleiste: Was hier nicht passt, fehlt (in der
  Symbolzeile bleibt es gesperrt an seinem Platz); was ein nur lesendes Konto nicht darf, steht
  gesperrt mit dem Grund als Tooltip und Beschreibung, ein Untermenü, das nur Schreibendes enthält,
  als Ganzes. Kürzel leise rechts (12 px, `text-tertiary`).
- **Aussehen** wie die Menüs der App: `surface-raised`, Haarlinie `border`, `shadow-floating`,
  Rundung 10, Innenabstand 4 px; Einträge 32 px, 13 px Text, Symbole 16 px in `text-secondary`,
  Fokus und Überfahren `hover`, Häkchen in `accent`, Trennlinien `border-subtle`; Symbolzeile aus
  32-px-Knöpfen mit 20-px-Symbolen. Breite 240 bis 352 px (`--ui-context-menu-width`, `-max-width`),
  Unterordner 16 px je Ebene eingerückt.
- **Lage.** Am Zeiger, nach links oder oben geklappt, wo es aus dem Fenster ragen würde, sonst an
  den Rand geschoben (4 px Abstand); höher als das Fenster rollt es. Untermenüs neben ihrem Eintrag,
  links, wo rechts kein Platz ist. Über allem anderen, per CSSOM platziert (CSP).

| Taste | Wirkung im Menü |
|---|---|
| ↓ / ↑ | nächster / voriger Eintrag (die Symbolzeile ist ein Halt), mit Umlauf |
| ← / → in der Symbolzeile | voriges / nächstes Symbol |
| →, Eingabe, Leertaste auf „… ›“ | Untermenü öffnen, Fokus auf seinem ersten Eintrag |
| ←, Escape im Untermenü | Untermenü schließen, Fokus auf seinem Eintrag |
| Escape, Tab | Menü schließen, die Liste hat den Fokus wieder |
| Pos1 / Ende | erster / letzter Eintrag |
| Buchstabe | nächster Eintrag, der so beginnt (derselbe noch einmal: weiter) |
| Eingabe, Leertaste | Eintrag ausführen (gesperrte tun nichts) |

## Menüs und Aufklappmenüs (Stufe 29, Entscheidung 0098)

Alles, was an einem Bedienelement aufgeht, liegt über allem und bleibt ganz im Fenster, in jeder
Fenstergröße: die „…“-Menüs (Werkzeugleiste, Kopf der Liste, Lesebereich, Spalte), die Menüs des
Composers („Von“, Absatzformat, „Weitere Formatierung“, Senden später, Erinnern, „…“), die
Auswahlmenüs (Ansichtsmenü, Schlagwort im Schnellfilter), die Wahl der Posteingänge („Alle
Posteingänge ▾“), die Vorschläge unter den Adressfeldern, im Suchfeld und in der Suche der
Einstellungen, die Karten für Vorlagen und eine eigene Erinnerungszeit und die Hinweise unter
„Als .eml sichern“ und „Importieren/Exportieren“.

- **Lage.** Unter dem Bedienelement, 4 px Abstand (Karten und Hinweise 8 px), am Anfang oder Ende
  ausgerichtet wie bisher. Über ihm nur, wenn es darunter nicht ganz passt und darüber mehr Platz
  ist. An den Seiten zurückgeschoben, 8 px Rand zum Fenster. Ist es höher als der Platz auf seiner
  Seite, wird es so hoch wie dieser Platz und rollt in sich. Hat keine Seite Platz für drei
  Einträge (96 px), liegt es über seinem Bedienelement in Fensterhöhe (nur in sehr kleinen
  Fenstern).
- **Ebene.** Im Body, `fixed`, per CSSOM gesetzt (CSP), `z-50` wie das Kontextmenü; keine Spalte,
  die abschneidet oder rollt, schneidet es ab. Die Spalte und die Werkzeugleiste rollen nie mehr
  mit, wenn ein Eintrag den Fokus bekommt.
- **Bewegung.** Keine beim Öffnen. Ändert sich die Fenstergröße oder der Inhalt, steht es neu.
  Rollt der Bereich um seinen Knopf, folgt es ihm; ist der Knopf aus dem Blick gerollt, schließen
  Menüs und Vorschläge, Hinweise und die Zeitkarte bleiben.
- **Aussehen und Bedienung** wie bisher: `surface-raised`, Haarlinie, `shadow-floating`, Rundung
  10; Tastatur, Fokus zurück an den Knopf, Klick außerhalb schließt (seit Stufe 29 auch die Wahl
  der Posteingänge). Tab schließt ein Menü, der Fokus geht über den Knopf weiter zum nächsten
  Element; in Karten mit eigenen Knöpfen führt Tab vom Bedienelement hinein und wieder hinaus.

## Lernender Spamfilter (Stufe 22, Entscheidung 0077)

**Einstellungen → Posteingang → „Spamfilter“** (Unterabschnitt nach „Blockierte Absender“):

- Schalter „Lernender Spamfilter“, Standard aus; die Beschreibung sagt, was er tut, dass er **nur
  läuft, solange die App läuft (auch im Hintergrund)** und dass das Gelernte **auf diesem Gerät**
  bleibt.
- Eingeschaltet darunter: „Bisher gelernt: N Spam- und M andere Mails.“ (13 px `text-primary`) und
  eine Zeile `text-secondary`, ob er neue Mails schon prüft oder wie viele er dafür noch braucht.
- Eine Karte (Haarlinie `border-subtle`, Rundung 10) „Aus vorhandenen Mails lernen“ mit Satz und
  Zweitknopf „Jetzt lernen“; während des Lernens „Anhalten“, darunter „Lernt … 600 von 1.500 Mails“
  (`role="status"`) und ein nativer Fortschrittsbalken (4 px, Akzent) wie bei mbox; danach, wie es
  endete, und wie viele Mails ausgelassen wurden.
- „Für diese Konten verwenden“: je Konto ein Kästchen mit der Adresse; bei Konten ohne
  Schreibzugriff darunter eingerückt (12 px `text-secondary`, an das Kästchen gebunden), dass
  Spam-Verdacht dort nur markiert wird.
- „Gelerntes vergessen …“ als Zweitknopf, sobald etwas gelernt ist; die einzige Rückfrage des
  Abschnitts (`ConfirmDialog`, Gefahr), weil das Gelernte endgültig weg ist.

**Listenzeilen.** Wie „Zurück“ eine kleine Pille an den Markierungen der Zeile, 12 px, Haarlinie
`border`, Rundung voll, Symbol 12 px: „Spam?“ mit Schild-Warnsymbol in `text-warning`, solange der
Filter eine Mail nur verdächtigt (Konto ohne Schreibzugriff oder ohne Spam-Ordner); „Spamfilter“
mit durchgestrichenem Schild in `text-secondary` für Mails, die er verschoben hat, nur im
Spam-Ordner. Der Name der Zeile sagt dasselbe in Worten („Spam-Verdacht (Spamfilter)“, „Vom
Spamfilter hierher verschoben“).

**Lesebereich.** Eine ruhige Notiz wie bei blockierten Absendern (`role="note"`, `canvas`,
Haarlinie `border-subtle`, 13 px `text-secondary`) über der Mail: „Der Spamfilter hält diese Mail
für Spam (zu 99,7 % sicher).“ bzw. „… hat diese Mail in den Spam-Ordner verschoben …“; rechts leise
Knöpfe in Akzentfarbe „Kein Spam“ und, wo das Konto schreiben darf und einen Spam-Ordner hat, „In
den Spam-Ordner“. Bei Konten ohne Schreibzugriff darunter in 12 px `text-tertiary`, dass die Mail
nur auf diesem Gerät markiert ist. Nie „100 %“: der Wert ist auf 99,9 % begrenzt.

**Hinweis.** Hat der Filter neue Mails verschoben: „Der Spamfilter hat N neue Mails in den
Spam-Ordner verschoben“ mit „Rückgängig“ (holt sie zurück und lehrt ihn „kein Spam“), als Zeile
darunter, was „Rückgängig“ tut. Nur markiert: „… als Spam-Verdacht markiert“, ohne Knopf. „Kein
Spam“ in der Notiz eines nur markierten Mails: „Als kein Spam markiert“ mit „Rückgängig“.

## Abstände (Stufe 21, Entscheidung 0071)

Rückmeldung zu 0.1.1: „stimmen da die Abstände überall, damit das Programm polished aussieht?“
Ein Durchgang über alle Ansichten, hell und dunkel, bei 1280 × 800 und 900 × 600, gemessen und als
Test festgehalten (`app/tests/e2e/spacing.e2e.mjs`, Bilder in `tests/e2e/screenshots/spacing-*`).

**Nur Stufen, die es gibt.** Das Theme kennt nur das 4-px-Raster, die Schriftgrößen und die vier
Rundungen. Eine Klasse mit einer anderen Stufe (`gap-1.5`, `h-7`, `ps-14`, `max-h-64`, ein
blankes `rounded`) erzeugt kein CSS und fällt still weg; so fehlten Innenabstände, Höhen und
Einzüge an 24 Stellen. `app/tests/spacing-scale.test.ts` fragt Tailwind mit `app.css`, welche
Abstands-, Größen-, Schrift- und Rundungsklassen im Code CSS erzeugen, und nennt Datei und Zeile
jeder anderen. Zwischenwerte, die es braucht, kommen aus Tokens (`calc()` mit `--ui-space-*` oder
einem eigenen Token), nie als feste Pixel.

**Leisten.** Was oben am Fenster steht, ist seit Stufe 23 (0084) 52 px hoch (`--ui-header-height`,
`--ui-toolbar-height`): die Werkzeugleiste über die ganze Breite, Kopf des Verfassens und des
KI-Panels (vorher 56 px mit einem Kopf je Ansicht und einem Kopf der Seitenspalte, davor 48 px).
Seit Stufe 23 sind die Bedienelemente der Werkzeugleiste 28 px; gleiche Höhen gelten je Zeile einer
Leiste. Bis Stufe 22 galt: Die Leisten
direkt darunter, die nebeneinander stehen (Schnellfilter, Symbolleiste des Lesebereichs), sind
gleich gebaut: 4 px, Bedienelemente 32 px, 4 px, Haarlinie `border-subtle`; sie enden auf einer
Linie (vorher 48 px gegen drei Zeilen Filter). Alle Bedienelemente einer Leiste sind gleich hoch
und teilen ihre Mitte, auch „Änderungen erlauben …“ in der Symbolleiste (32 px statt 16 px).
Gerahmte Felder und Auswahllisten sind 32 px.

**Symbol und Text.** 8 px zwischen Symbol und Beschriftung in Knöpfen, Menüeinträgen (Kontextmenü,
„…“-Menüs, Auswahlmenüs), Zeilen der Seitenspalte und der Einstellungen, der Befehlspalette und den
Zeitwahlen (vorher teils 12 px, im Sortierknopf 4 px). 4 px nur in runden Chips (Schnellfilter,
KI-Chips, Pille „n Antworten“) und kleinen Knöpfen mit 12-px-Text.

**Kanten.** Was in einer Spalte untereinander steht, beginnt auf einer Linie: in der Liste der
Titel der Ansicht in der Werkzeugleiste und die Bänder („Heute“, 16 px), die Markenspalte der Zeilen
auf ihrem Vorlauf (8 px; seit Stufe 23, vorher alle drei auf 24 px; seit Stufe 22 statt der
Avatare); in der
Seitenspalte die Etiketten („Ansichten“) und die Symbole der Zeilen (20 px); in der Befehlspalette
die Gruppen („Treffer“) und die Symbole; der Inhalt der Aktivität im Einzug des Kopfes (24 px).
Ein leiser Knopf allein unter Text („← Alle Konten“, „Erneut prüfen“ beim Speicher) steht mit seinem
Symbol oder Text auf der Kante, nicht mit seinem Innenabstand.

**Nichts angeschnitten.** Text endet sichtbar mit „…“ oder gar nicht abgeschnitten; Chips und
Pillen nie. Das Wort der Pille „n Antworten“ weicht wie bisher zuerst („3 Antworten“, „3 Antw…“,
„3“), zeigt aber nie weniger als 2,5 em (vorher blieb ein Rest der Auslassungspunkte: „› 1 .“).
Anhänge im Lesebereich sind Karten von 224 px (seit Stufe 23, ihre Knöpfe liegen beim Überfahren
über ihrem Ende; vorher 320 px, davor 256 px, der Name hatte neben den vier Knöpfen kaum 60 px); das Datum im Kopf einer Mail bricht in einer schmalen Karte um, statt über ihren Rand
zu laufen. Deutsche Einträge, die mit „…“ enden, haben davor ein geschütztes Leerzeichen, damit
die Punkte nie allein in eine zweite Zeile rutschen.

**Ecken.** Karten in einer Ecke des Fensters stehen 24 px von beiden Rändern: die Frage nach
Updates und die mbox-Aufträge unten links (vorher am Rand bzw. 16 px), wie die Sendehinweise unten
rechts.

## Kontakte in der Suche (Stufe 22, Entscheidung 0074)

Das Suchfeld ist eine Combobox. Unter dem leeren Feld stehen wie bisher die letzten Suchen, beim
Tippen bis zu drei Kontakte in derselben schwebenden Fläche (`surface-raised`, Rand
`border-strong`, `shadow-floating`, Ecke `rounded-card`): ein leises Etikett „Kontakte“ (12 px,
`text-secondary`), je Kontakt eine Zeile (mindestens 40 px) mit Personensymbol, Name in 13 px und
darunter der Adresse in 12 px `text-secondary`; hat der Kontakt mehrere Adressen, steht „und n
weitere Adressen“ dahinter. Die gewählte Zeile `bg-selected`, Überfahren `bg-hover`. Die Fläche
überdeckt nur den Anfang der Treffer; die Volltextsuche läuft darunter weiter. Der Fokus bleibt im
Feld: Pfeile wählen, Eingabe übernimmt, Escape schließt erst die Liste. Die Wahl schreibt
`kontakt:<Adresse>` (englisch `contact:`) ins Feld, das als Chip „Kontakt: …“ erscheint, und stellt
den Bereich auf „Allen Konten“.

Treffer mitten im Wort markiert die Liste an der Stelle, an der der Begriff steht („M**uster**“),
nicht das ganze Wort.

## Neue Mail als Karte (Stufe 23, Entscheidung 0086)

Schritt 4 des neuen Erscheinungsbilds, nach dem freigegebenen Entwurf (Teil `role="dialog"`).

**Karte.** Im Hauptfenster liegt der Composer als schwebende Karte über dem Lesebereich:
`surface-raised`, Haarlinie `border-subtle`, Rundung 14 (`rounded-panel`), `shadow-panel`; 20 px
von oben und unten, 24 px von den Seiten. Steht der Lesebereich rechts der Liste, beginnt die
Karte, wo die Liste endet, direkt unter der Werkzeugleiste über die ganze Breite (dort bleiben die
Aktionen der offenen Mail bedienbar); sie folgt dem Ziehen der Grenze, dem Layout und der Ansicht.
Die Kontaktspalte tritt währenddessen zur Seite, wie im Entwurf (Nachtrag zu 0086). Nie schmaler als 22,5 rem, ab 60 rem mittig im Bereich. Ohne
Lesebereich neben der Liste (unten, an ihrer Stelle, andere Ansichten) steht sie am Ende des
Fensters, höchstens 46 rem breit. Liste, Seitenleiste und Werkzeugleiste bleiben bedienbar. Ein
Dialog ohne `aria-modal`: Tab geht an den Enden im Kreis, Escape schließt (der Entwurf bleibt), der
Fokus geht zurück; die Kürzel der App (⌘K) wirken weiter, die Einzeltasten der Liste nicht.

**Verkleinern.** Zur schmalen Leiste (20 rem, 48 px hoch) unten rechts, oben gerundet, mit dem
Titel als Knopf „Vergrößern: …“ und Schließen. Der Entwurf, der Editor und sein Verlauf bleiben;
zurück geht der Fokus dorthin, wo zuletzt gearbeitet wurde. Dateien über dem Fenster holen die
Karte zurück. Im eigenen Fenster füllt dieselbe Karte das Fenster, ohne Verkleinern.

**Kopf.** Betreff als Titel: Feld ohne Rahmen, 20 px fett, Platzhalter „Betreff“; daneben der
Speicherstand in 11 px `text-tertiary` (höchstens 11 rem, sonst „…“ mit dem ganzen Text als
Tooltip), „In eigenem Fenster öffnen“, „Verkleinern“, „Schließen“ (32 px, `text-tertiary`).
Innenabstand 16 px oben, 8 px unten, 24 px links, 16 px rechts; Haarlinie darunter.

**Felder.** An, Cc, Bcc und Von je eine Zeile: Etikett 12 px `text-tertiary` (48 px breit), Chips
13 px auf `badge`, rund, ohne Haarlinie, 24 px hoch; Haarlinie unter jeder Zeile, 24 px Einzug.
„Cc“ und „Bcc“ als kleine Textlinks (12 px, `accent`) am Ende der An-Zeile. „Von“ unter „An“: Chip
mit einem Quadrat in der Kontofarbe (8 px, Ecken 2 px) und „Name · Adresse“, bei mehr als einer
Adresse insgesamt mit ▾ und Menü (Stufe 29, 0097): je Konto eine Gruppe in der Reihenfolge der
Seitenleiste, darüber der Name des Kontos (12 px fett, `text-tertiary`) mit seinem Quadrat, die
Standardadresse zuerst. Bei einem Konto, das nur liest, sagt eine Zeile unter dem Namen (12 px,
`text-secondary`), wo man Änderungen erlaubt; seine Adressen sind ausgegraut und nicht wählbar.

**Text.** Systemschrift (`font-mail`), 14 px, Zeilenhöhe 1,65, 24 px Einzug. Signatur direkt
darunter wie bisher. Das Zitat eingeklappt hinter einem Chip „··· Zitat anzeigen“ (12 px,
`text-secondary` auf `badge`, Rundung 7, 24 px hoch, `aria-expanded`); aufgeklappt wie bisher als
Karte auf `canvas`.

**Fuß.** Von oben: Fehler und Hinweise, das Feld „Später senden“ (wenn gewählt), der Streifen zum
Ziehen (nur solange Dateien über dem Fenster sind: gestrichelt in `accent` auf `accent-soft`),
Anhänge als Chips (32 px, `badge`, Rundung 8, Name, Größe, Entfernen), die Formatleiste, die
Sendezeile. 12 px Abstand dazwischen, 24 px Einzug, 16 px unten.

**Formatleiste.** Eine Gruppe auf `badge` (Rundung 8, 4 px innen, 32 px hoch): Absatzformat als
Menü mit dem aktuellen Namen und ▾ (12 px), Trennstrich, Fett, Kursiv, Unterstrichen, Trennstrich,
Liste, Link, Zitat, (bei gewähltem Bild: Bildgröße), Trennstrich, „Weitere Formatierung“ (⋮).
Knöpfe 32 × 24 px, `text-secondary`, Überfahren `surface-raised`, gedrückt `surface-raised` mit
`accent`. Im Menü: Durchgestrichen, Code, Nummerierte Liste (Häkchen, wenn aktiv), Ausrichtung
(Gruppe), Einzug vergrößern/verkleinern, Bild einfügen, Formatierung entfernen, Rückgängig,
Wiederholen, Format (Formatiert/Reiner Text). In reinem Text keine Leiste.

**Sendezeile.** „Senden“ als geteilter Knopf in `accent-fill` (Rundung 7, 32 px, 13 px halbfett,
16 px innen; Pfeil 32 px mit Trennlinie `on-accent` 30 %), das Kürzel nur im Tooltip und im
Namen. 8 px Abstand, dann Symbole (32 px, Symbol 20 px, `text-secondary`): Dateien anhängen, Bild
einfügen (nur formatiert), Vorlage einfügen, Erinnern (gesetzt: `accent` mit einem Punkt in
`accent-fill`), „…“. Ganz rechts Verwerfen in `text-tertiary`.

**Menüs.** Wie die übrigen Menüs (`surface-raised`, `border`, Rundung 10, `shadow-floating`),
mindestens 15 rem, höchstens 22 rem breit, lange Namen brechen um; Gruppen mit Etikett (12 px
halbfett `text-tertiary`) und Haarlinie dazwischen; Häkchen in `accent` für gewählte Auswahlen und
eingeschaltete Optionen, Symbole in `text-secondary` für Befehle, Zeit oder Kürzel am Ende in
`text-tertiary`. Eine Regel unter den Einträgen (12 px `text-secondary`, z. B. „Wird nur gesendet,
wenn …“). Sie liegen wie alle Menüs über allem und bleiben im Fenster (Stufe 29, 0098); am Fuß der
Karte öffnen sie deshalb nach oben. Das Feld der Vorlagen und das Feld für eine eigene
Erinnerungszeit stehen als kleine Karten an ihrem Symbol, nach denselben Regeln.

Wo jede frühere Bedienung jetzt steht, listet Entscheidung 0086 (Punkt 10).

## Echtheit des Absenders (Stufe 24, Entscheidung 0092)

**Warnung.** Hält der Kern den Absender vermutlich nicht für echt, steht oben in der Mail, direkt
unter dem Kopf (Name, Adresse, Empfänger, Kategorie) und über dem Text, eine ruhige Karte in
Bernstein, nie in Alarmrot: Fläche `warning-soft` (hell `#fdf6e6`, dunkel `#251f15`), Haarlinie
`warning-line` (`#ecd7a6` / `#4c3d1f`), Rundung 10, Innenabstand 16 × 12. Links das Schild mit
Ausrufezeichen (20 px, `warning`), daneben der Titel 14 px halbfett „Vorsicht: Der Absender ist
vielleicht nicht echt“, darunter je Grund ein Satz in 13 px `text-primary` als Liste mit Punkten
in `warning`, dann ein leiser Rat in 12 px `text-secondary` („Prüf die Adresse, bevor du Links
oder Anhänge öffnest oder antwortest.“) und der Zweitknopf „Absender vertrauen“. Jeder Grund sagt
konkret, was auffällt („Der Name sagt „PayPal“, die Adresse ist von gmail.com.“, „paypa1.com
sieht aus wie paypal.com.“, „Die Absenderprüfung (DMARC) deines Mailservers ist für … fehlgeschlagen.“).
Die Karte ist eine `note` mit dem Titel als Namen; die Bedeutung trägt der Text, nicht die Farbe.
Nicht im Druck.

**Vertrauen.** Nach „Absender vertrauen“ weicht die Karte einer leisen Zeile wie bei blockierten
Absendern (Fläche `canvas`, Haarlinie, Schild mit Haken in `text-secondary`, 13 px): „Du vertraust
… Für diese Adresse erscheint keine Warnung mehr.“ mit „Rückgängig“ als leisem Knopf; sie bleibt,
solange die Mail offen ist. Einstellungen → Lesen → „Vertraute Absender“ listet die Adressen mit
„Nicht mehr vertrauen“ (Zeilen wie bei „Externe Inhalte“).

**Alle Kopfzeilen.** Hat die Prüfung Gründe gefunden, stehen sie (auch bei vertrauten Absendern)
oben in „Alle Kopfzeilen“ unter „Ist der Absender echt?“ in 12 px, bei einem vertrauten Absender
mit dem Satz, dass deshalb keine Warnung erscheint.

## Wischen und weiche Bewegungen (Stufe 24, Entscheidungen 0090, 0091)

Wunsch vom 28.11.2026: die App soll sich so gepflegt anfühlen wie Apple Mail, Spark, Canary und
Mailbird. Bewegung zeigt, wohin etwas geht, und hält nie etwas auf: Was sie zeigt, ist schon
geschehen (Auswahl, Fokus und Screenreader haben den neuen Stand sofort).

**Wischen (0090).** Zwei Finger seitwärts über einer Zeile der Liste. Die Zeile gleitet mit (mit
natürlichem Scrollen mit den Fingern; links und rechts heißen nach der Richtung der Zeile) und legt
auf ihrer Rückseite einen Bereich frei: vor der Marke auf `band`, das Symbol der Aktion in ihrer
Farbe, das mit der Strecke einblendet; ab der Marke (ein Viertel der Zeile, 64 bis 128 px) rastet
die Aktion ein: Der Bereich füllt sich mit ihrer Farbe, Symbol und kurzer Name stehen in der Schrift
dazu, das Symbol wird etwas größer. Der Name erscheint nur, wenn er ganz Platz hat.

| Aktion | Farbe eingerastet | Name (kurz) |
|---|---|---|
| Archivieren | `success`, Schrift `text-on-status` | Archivieren |
| Löschen (im Papierkorb endgültig, mit Frage) | `danger`, `text-on-danger` | Löschen |
| Gelesen/Ungelesen | `accent-fill`, `text-on-accent` (wie der Ungelesen-Punkt) | Gelesen / Ungelesen |
| Markieren | `warning`, `text-on-status` (wie die Fahne) | Markieren / Entmarkieren |
| nur lesendes Konto | `badge`, Schloss in `text-secondary` | Nur lesend |

Losgelassen nach der Marke läuft die Aktion genau wie ihre Schnellaktion (Rückgängig-Hinweis,
Outbox, in gemischten Listen mit dem Konto der Zeile, Gesprächszeilen für ihr Gespräch, Kindzeilen
für ihre Mail); geht die Zeile dadurch aus der Liste, gleitet sie weiter hinaus, sonst federt sie
mit dem neuen Stand zurück (180 ms). Vor der Marke losgelassen federt sie zurück, nichts passiert.
Nur lesende Konten: zurückfedern und der bekannte Hinweis. Bündel, Abschnitte und Zeilen ohne
Schnellaktionen wischen nicht; eine Tabelle, die seitwärts rollt, rollt weiter. Senkrechtes Rollen
und das Mausrad bleiben, wie sie sind.

**Einstellung.** Einstellungen → Lesen, unter „Konversationen“: Block „Wischen auf dem Trackpad“
mit „Nach links wischen“ und „Nach rechts wischen“, je Archivieren, Löschen, Gelesen oder
ungelesen, Markieren, Nichts (Segmentauswahl wie die übrigen). Wird zwischen Geräten abgeglichen.

**Weiche Bewegungen (0091).**

- **Liste:** Zeilen, die wegen einer Aktion in diesem Fenster gehen (Archivieren, Löschen,
  Verschieben, Spam, Zurückstellen im Posteingang, Wischen, Ziehen auf einen Ordner), gleiten 48 px
  nach links und blenden aus, die Zeilen darunter rücken weich nach (180 ms). Klappt ein Gespräch
  oder Bündel auf oder zu, rücken die Zeilen darunter weich, neue Zeilen blenden ein. Was der
  Abgleich ändert und was „Rückgängig“ zurückbringt, erscheint ohne Bewegung.
- **Seitenleiste:** Abschnitte, „Mehr“, Konten, „Weitere Ordner“ und Unterordner klappen weich:
  Was erscheint, blendet aus 4 px über seinem Platz ein, was darunter steht, rückt nach.
- **Karte für neue Mails:** gleitet von etwas unten herein (240 ms), sinkt beim Schließen und
  blendet aus; verkleinert schrumpft sie zur Leiste unten rechts, die von unten hereinschiebt.
- **Zähler:** eine neue Zahl blendet aus einem kleinen Versatz ein (120 ms).
- **Bewegung reduzieren** (System): keine dieser Bewegungen; das Wischen folgt den Fingern weiter
  und springt beim Loslassen.

## Regeln für Interaktion

- Jede Aktion wirkt sofort in der Oberfläche; der Abgleich mit dem Server läuft dahinter.
- Rückgängig-Hinweis statt Bestätigungsdialog. Ein Dialog nur bei endgültigem Löschen.
- Keine Dialoge für Alltägliches. Einstellungen und Konten öffnen als eigene Ansicht, nicht als Fenster im Fenster.
- Bewegung nur, wenn sie zeigt, wohin etwas geht: Panel schiebt herein, entfernte Zeile klappt zu.
- Der Tastaturfokus ist immer sichtbar und folgt der Auswahl. Nach einer Aktion steht er auf der nächsten Mail.
- Zustände sind gestaltet: leer (mit nächstem Schritt), lädt (Skelett nur beim ersten Laden),
  offline (dezenter Hinweis, alles Lokale bleibt benutzbar), Fehler (an der Stelle, mit Lösungsweg).
- Ausstehende und fehlgeschlagene Aktionen sind sichtbar, aber unaufdringlich: kleines Symbol in der
  Zeile, Sammelanzeige in der Leiste.
