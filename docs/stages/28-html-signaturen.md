# Stufe 28 — HTML-Signaturen

**Ziel:** Signaturen aus HTML-Quelltext, wie sie Signatur-Generatoren und Firmenvorlagen liefern
(Tabellen-Layout, Farben, Schriften, Logo, Links), kommen so beim Empfänger an, wie sie gestaltet
sind. Der einfache Signatur-Editor bleibt für einfache Signaturen.

**Anlass:** Frage des Menschen am 06.12.2026: „in den signaturen gehen keine html oder?“, danach:
„naja wir wollen halt ordentlich HTML signaturen rein haben“. Bisher läuft jede Signatur durch die
Allowlist des Composers (0023, 0067): Tabellen werden zu Absätzen, Farben, Schriften und Bilder aus
dem Netz fallen weg, HTML-Quelltext lässt sich gar nicht eingeben.

**Entschieden vom Menschen (06.12.2026), Entscheidung 0096:**
- Anlegen und Bearbeiten als **Quelltext mit Live-Vorschau** (neue Art „HTML-Signatur“, Import
  einer `.html`/`.htm`-Datei), wie in Thunderbird. Der einfache Editor bleibt.
- **Die Signatur behält ihre Farben**, Schriften und Hintergründe. Der eigene Text darüber bleibt
  farblos wie bisher (0067 gilt für ihn weiter).
- **Bilder aus dem Netz werden beim Speichern eingebettet**: Die App fragt einmal und nennt die
  Adressen, holt die Bilder und speichert sie in der Signatur wie hochgeladene. Keine Signatur
  enthält danach noch eine Bildadresse im Netz.
- Umsetzen und danach gleich **0.1.7** bauen und veröffentlichen.

**Stand:** Fertig am 06.12.2026, veröffentlicht als 0.1.7.

## Aufgaben

### 1 — Allowlist für HTML-Signaturen (`mail-content`)

Eine eigene, weitere Allowlist nur für HTML-Signaturen, gebaut auf `dom`, `guard` und `css` des
Crates (Vorprüfung, Tiefe, Größe wie beim Lesen). Ergebnis ist ein HTML-Fragment, das so in die
Mail geht.

- **Elemente:** `table`, `thead`, `tbody`, `tfoot`, `tr`, `td`, `th`, `caption`, `colgroup`, `col`,
  `div`, `span`, `p`, `br`, `hr`, `a`, `img`, `b`, `strong`, `i`, `em`, `u`, `s`, `strike`, `small`,
  `big`, `sub`, `sup`, `font`, `center`, `h1`–`h6`, `ul`, `ol`, `li`, `blockquote`, `pre`, `code`.
  Alles andere wird ausgepackt (Inhalt bleibt) oder samt Inhalt entfernt (`script`, `style`,
  `head`, `title`, `iframe`, `object`, `embed`, `form` und Eingabeelemente, `svg`, `math`, `video`,
  `audio`, `canvas`, `template`, `noscript`, `link`, `meta`, `base`).
- **Attribute:** `style` (gefiltert), `align`, `valign`, `width`, `height`, `dir`, `title`, `alt`;
  an Tabellen `border`, `cellpadding`, `cellspacing`, `bgcolor`, `role`; an Zellen `colspan`,
  `rowspan`, `bgcolor`, `nowrap`; an `font` `color`, `face`, `size`; an `a` nur `href` mit `http`,
  `https`, `mailto` oder `tel`; an `img` nur `src` (siehe 2), `alt`, `width`, `height`, `border`.
  Keine `class`, `id`, `on*`, `background`, `srcset`, `data-*`.
- **CSS im `style`:** nur Eigenschaften für Text, Farbe und Kasten (`color`, `background-color`,
  `font-*`, `text-*`, `vertical-align`, `line-height`, `letter-spacing`, `white-space`, `width`,
  `height`, `min-/max-width`, `min-/max-height`, `margin*`, `padding*`, `border*`, `border-collapse`,
  `border-spacing`, `border-radius`, `display` mit Block-, Inline- und Tabellenwerten). Kein
  `url()`, kein `expression`, kein `@`-Konstrukt, kein `position`, `behavior`, `-moz-binding`,
  `content`, `filter`; ein ungültiger oder fremder Wert entfernt nur diese Eigenschaft. Kein
  `<style>`-Block, keine Klassen.
- Die Ausgabe ist lesbar formatiert (Zeilenumbruch und Einrückung bei Block-Elementen), weil sie
  nach dem Speichern wieder im Quelltextfeld steht: Was dort steht, ist genau das, was gesendet wird.
- Bericht, was entfernt wurde (Elemente, Attribute, CSS, Links, Bilder), für den Hinweis unter dem
  Editor.
- Größe: höchstens 48 KiB bereinigtes HTML (mit Bildern passt ein Sync-Eintrag in 256 KiB).
- Tests: Generator-Signaturen (mehrere echte Muster ohne persönliche Daten), feindliches HTML
  (Skripte, Ereignis-Attribute, `javascript:`/`data:`-Links, `url()` und `expression` in CSS,
  `<style>`, Formulare, SVG, sehr tiefe Verschachtelung), Idempotenz (zweimal bereinigen ändert
  nichts), Fuzzing über `tests/fuzz.rs`, Fälle im feindlichen Korpus.

### 2 — Bilder der HTML-Signatur

- `src="cid:…"`: nur Bilder dieser Signatur, sonst entfernt.
- `src="data:image/…;base64,…"` (PNG, JPEG, GIF, WebP): werden ohne Netz zu Bildern der Signatur
  und im HTML zu `cid:`.
- `src="http(s)://…"`: Speichern meldet die Adressen. Die Oberfläche fragt einmal („Diese Signatur
  lädt N Bilder aus dem Netz: Hosts. Einmal holen und in die Signatur einbetten?“). Ja: Der Kern
  holt sie mit dem Abrufer der externen Bilder (`mail-engine/src/reading/remote.rs`, dieselben
  Regeln: nur `http`/`https`, nie private, Loopback- oder Link-Local-Adressen, Zeit- und
  Größengrenzen, ohne Cookies und Referrer). Danach werden sie wie jedes Bild neu kodiert, als Bild
  der Signatur gespeichert, und das HTML zeigt `cid:`. Nein: Die Bilder werden entfernt. Ein Bild,
  das nicht kommt (nicht erreichbar, kein Bild, zu groß), wird entfernt und im Hinweis genannt.
- Grenzen: höchstens 8 Bilder, je 96 KiB und zusammen 128 KiB. Zu große Bilder werden mit Name,
  Größe und Grenze abgelehnt, nicht stillschweigend verkleinert.
- `docs/ARCHITECTURE.md`, „Allowed network connections“: neuer Punkt „Bilder einer HTML-Signatur,
  nur nach Bestätigung beim Speichern“. `docs/SECURITY_MODEL.md` ergänzen.

### 3 — Mail zusammensetzen

- Die HTML-Signatur geht **wörtlich** (so wie nach 1 bereinigt) an ihren Platz: nach dem eigenen
  Text, vor dem Zitat bei Antwort oben, nach allem bei Antwort unten. Eigener Text und Zitat laufen
  weiter durch die strenge Allowlist und bleiben farblos (0067).
- Keine Eingabe (eigener Text, eingefügtes HTML, Zitat, ein vom Server geöffneter Entwurf) darf
  einen Platz für wörtliches HTML erzeugen: Kein Marker im Text, die Teile kommen getrennt im
  `OutgoingMessage` an. Vorschlag: `html` bleibt das Editor-HTML vor der Signatur, dazu
  `html_signature` (bereinigtes HTML) und `html_after` (Editor-HTML danach).
- Textfassung: wie bisher `-- ` und der aus dem HTML gewonnene Text (Tabellen zeilenweise lesbar).
- Bilder der Signatur gehen als Teile von `multipart/related` mit, nur die, die das HTML zeigt.
- `color-scheme`: Bringt die Signatur eigene Farben mit, erklärt die Mail nur `light`, nicht
  `light dark`. Programme, die das beachten (Apple Mail), zeigen sie dann auf hellem Grund, wie
  gestaltet, statt dunkle Schrift auf dunklem Grund. Ohne Farben bleibt es bei `light dark`.
- Gilt für Senden, Entwurf auf dem Server, Schnellantwort und „Später senden“. Im Textformat
  (`ComposeFormat::Text`) nur die Textfassung.
- Tests: Bytes der Mail (Schnappschuss), Reihenfolge bei Antwort oben und unten, kein
  wörtliches HTML aus Zitat oder Text, Textfassung, Bilder, `color-scheme`, Server-Test gegen
  den lokalen Testserver (gesendete Mail im Gesendet-Ordner enthält Tabelle, Farben, Logo als
  `cid:`-Teil und keine Adresse im Netz).

### 4 — Speichern, Sync, Thunderbird (Kern)

- `signature` bekommt eine Art: `editor` (wie bisher) oder `html` (Migration 0035, bestehende
  Signaturen `editor`). `SignatureInfo.kind` über die Brücke.
- Commands: `previewHtmlSignature` (Quelltext und Schema → `srcdoc` aus der Lese-Pipeline
  `render_html`, mit den Bildern der Signatur und `data:`-Bildern, Bericht, Liste der
  Netzbilder; speichert nichts, lädt nichts aus dem Netz), `saveHtmlSignature` (id, Name,
  Quelltext, `embedRemoteImages`), `pickSignatureHtmlFile` (Systemdialog in der Shell, Kern liest
  höchstens 2 MiB Text), `renderSignature` (gespeicherte Signatur → `srcdoc` für den Composer,
  hell oder dunkel). Umstellen von „Einfach“ auf „HTML“ übernimmt das Editor-HTML als Quelltext;
  zurück von „HTML“ auf „Einfach“ nur nach Bestätigung (Layout geht verloren).
- Einstellungs-Sync: HTML-Signaturen gehen mit Format 2 in den Sync (neues Feld der Art).
  Ältere Versionen (0.1.6) lassen solche Einträge auf dem Server liegen, statt sie als beschädigt
  zu melden oder zu überschreiben (`docs/SYNC.md`: „A change of shape therefore needs a new
  `format`“). Neue Versionen lesen Format 1 und 2. Test: ein Leser mit Format 1 lässt den Eintrag
  liegen.
- Thunderbird-Übernahme: HTML-Signaturen (`htmlSigFormat`, `.html`-Dateien) werden HTML-Signaturen
  mit Layout. Bilder aus dem Netz zeigt die Vorschau der Übernahme mit ihren Hosts; eine Checkbox
  „Bilder einmal holen und einbetten“ (aus als Standard) entscheidet wie in 2.
- Fehler typisiert bis zur Oberfläche (zu groß, Bild abgelehnt, Datei nicht lesbar).

### 5 — Oberfläche

- Einstellungen → Signaturen: beim Anlegen und Bearbeiten Umschalter „Einfach“ / „HTML“.
  HTML: Quelltextfeld (Monospace, kein neuer Editor als Abhängigkeit), Knopf „HTML-Datei
  importieren…“, eine abgelegte `.html`/`.htm`-Datei füllt das Feld, Live-Vorschau daneben bzw.
  darunter (im Rahmen der Lese-Pipeline, Sandbox wie bei Mails), umschaltbar hell/dunkel
  („So kann sie im dunklen Modus aussehen“). Hinweis, was beim Bereinigen entfernt wurde.
  Bestätigungsdialog für Bilder aus dem Netz mit den Hosts.
- Composer und Schnellantwort: Eine HTML-Signatur erscheint im Rahmen genau so, wie sie gesendet
  wird. Die Auswahl der Signatur funktioniert wie bisher.
- Alle Texte aus `app/src/i18n/` (Englisch und Deutsch), Tastatur und Bildschirmleser,
  Einstellungs-Suche findet „HTML-Signatur“.
- Tests: Vitest für Umschalter, Import, Vorschau, Dialog, Fehler; Desktop-Spec: HTML-Signatur
  anlegen (Quelltext mit Tabelle, Farbe, `data:`-Bild), im Composer sehen, an den Testserver
  senden, gesendete Mail enthält Tabelle und Bild.

### 7 — Keine aufblitzenden Konsolenfenster unter Windows

- Gemeldet (06.12.2026): „ausserdem wenn man etwas läd gehen auch immer kurz solche cmd fenster
  auf, das muss weg, das stört“.
- Ursache: Die App startet für jede Mail mit Bildern (Neukodieren, 0046) und jede
  Anhang-Vorschau (0043) den Hilfsprozess `mail-mcp.exe` und liest während er läuft dessen
  Speicher mit `tasklist` ab. Beides sind Konsolenprogramme; ohne `CREATE_NO_WINDOW` öffnet
  Windows für jeden Start ein Konsolenfenster (ebenso beim Test der MCP-Verbindung).
- Umsetzen: alle Kindprozesse über `mail_mcp::process::command` (setzt `CREATE_NO_WINDOW`),
  ein Strukturtest verhindert neue Starts ohne. Prüfliste Windows 29.1.

### 6 — Dokumente und Version

`docs/ARCHITECTURE.md` (Security boundaries, Datenmodell, Netzverbindungen, Commands),
`docs/SYNC.md`, `docs/SECURITY_MODEL.md`, `docs/SPEC.md` (Signaturen), `CHANGELOG.md`, README
(Funktionsliste), Hilfe-/Einstellungstexte. Version 0.1.7.

## Nicht in dieser Stufe

- Ein visueller Tabellen-Editor, Farbwahl im einfachen Editor.
- `<style>`-Blöcke und CSS-Klassen in Signaturen (alles inline, wie es Generatoren liefern).
- Bilder als Verweis ins Netz lassen (Entscheidung des Menschen: einbetten).
- Bilder automatisch verkleinern.
- HTML-Vorlagen (Vorlagen bleiben beim einfachen Editor).
- Ein Entwurf, der vom Server neu geöffnet wird (anderes Gerät, anderes Programm), hat die
  Signatur im Text und verliert dort ihr Layout, wie heute. Lokale Entwürfe halten die Signatur
  getrennt und sind nicht betroffen.

## Abnahme

1. Eine Generator-Signatur (Tabelle, Farben, Schriften, Logo über `https`, `tel:`- und
   `mailto:`-Links) als Quelltext eingefügt: Die Vorschau zeigt sie wie gestaltet. Beim Speichern
   fragt die App mit den Hosts, bettet ein, das gespeicherte HTML enthält keine Adresse im Netz.
2. `data:`-Bilder im Quelltext werden ohne Netz eingebettet. Lehnt man das Holen ab, wird nichts
   geladen (Zähler der Verbindungen) und die Bilder sind mit Hinweis entfernt.
3. Feindliches HTML erreicht weder Vorschau noch Mail (Tests, Korpus, Fuzzing).
4. Gesendete Mail (lokaler Testserver): Signatur mit Tabelle und Farben, Logo als `cid:`-Teil,
   Textfassung mit `-- `, eigener Text farblos, `color-scheme` nach 3.
5. Einstellungs-Sync zwischen zwei Geräten mit 0.1.7; ein Leser mit Format 1 lässt den Eintrag
   liegen.
6. Thunderbird-Übernahme einer HTML-Signatur behält das Layout.
7. Composer zeigt die HTML-Signatur wie gesendet, hell und dunkel.
8. Einfache Signaturen unverändert (bestehende Tests grün).
9. Unter Windows öffnet sich beim Lesen von Mails mit Bildern, bei Anhang-Vorschauen und beim
   MCP-Test kein Konsolenfenster mehr (Strukturtest; auf Windows selbst durch den Menschen).
10. `scripts/check.sh` grün, Server-Tests grün, Desktop-Tests grün; 0.1.7 als GitHub-Release
   „Latest“ und Gitea-Sicherung.

## Ergebnis

Erledigt am 06.12.2026, ergibt 0.1.7. Entscheidung 0096. Migration 0035 (`signature.kind`).

- **1–2:** Eigene Allowlist für HTML-Signaturen (`mail-content/src/templates/html_signature.rs`,
  CSS-Filter in `css.rs`), lesbar formatiert und idempotent (bis zu vier Durchgänge, bis die
  Ausgabe gleich bleibt). Spätere Durchgänge behalten Netzadressen nur, wenn der erste sie für
  die Vorschau ausdrücklich behalten hat. `data:`-Bilder werden zu eigenen Bildern. Bilder aus
  dem Netz holt der Kern nur, wenn beim Speichern `embedRemoteImages` gesetzt ist, mit dem
  Abrufer externer Bilder (je 1 MiB, zusammen 4 MiB vor dem Neukodieren). Gespeichert werden
  sie neu kodiert, wenn das in 96 KiB passt, sonst im Original. Zusätzlich wird ein Speichern
  abgelehnt, das den Sync-Eintrag über 256 KiB brächte.
- **3:** Die Signatur kommt getrennt im `OutgoingMessage` an (`html`, `html_signature`,
  `html_after`) und wird beim Senden noch einmal bereinigt (nur eigene `cid:`-Bilder). Bringt
  sie Farben mit, steht `color-scheme: light`.
- **4:** Commands `previewHtmlSignature`, `saveHtmlSignature`, `pickSignatureHtmlFile`,
  `readUploadedSignatureHtml` (abgelegte Datei), `renderSignature`. HTML-Signaturen gehen mit
  Format 2 in den Sync, ein Leser mit Format 1 lässt sie liegen (Test). Synchronisierte
  HTML-Signaturen werden gespeichert wie empfangen und bei jeder Anzeige, Vorschau und jedem
  Senden bereinigt. Bei der Thunderbird-Übernahme behalten HTML-Signaturen ihr Layout,
  Netzbilder nur mit Checkbox (aus).
- **5:** Umschalter „Einfach“/„HTML“, Quelltextfeld, Import und abgelegte Datei, Live-Vorschau im
  Mail-Rahmen (hell und dunkel), Hinweis zum Bereinigen, Rückfrage mit Hosts vor dem Einbetten,
  Bestätigung vor HTML → Einfach. Composer zeigt HTML-Signaturen im Mail-Rahmen
  (`MailFrame`). Die Schnellantwort sendet Text und nimmt von einer HTML-Signatur deshalb nur
  die Textfassung.
- **7:** Alle Kindprozesse laufen über `mail_mcp::process::command` mit `CREATE_NO_WINDOW`:
  Hilfsprozess für Bilder und Vorschauen, `tasklist` und den MCP-Test. Der Strukturtest
  `crates/mail-mcp/tests/no_console.rs` schlägt bei einem Start ohne sie an (gegengeprüft).
- Nebenbei: Der Test `a_reminder_can_be_moved_and_cleared` schlug nur sonntags fehl („morgen“ =
  „nächste Woche“ = Montag 08:00), jetzt mit „in drei Tagen“. Neue Advisories in den
  Entwicklungswerkzeugen: glob 14.0.7 (GHSA-c6wh-w8c3-cv3g, über mocha) und minimatch 11.0.10
  (GHSA-3924-r96c-gp9w, über ESLint) per Override. Beim ersten Lauf der Server-Tests war die
  Platte voll (2,7 GB frei, `bench_500k` bekam einen I/O-Fehler). Alte Build-Varianten
  gelöscht, danach 15 GB frei.

**Geprüft:**
- `scripts/check.sh` grün auf `6814bcb` (1.750 Rust-Tests, 6.656 Vitest, Clippy für macOS und
  Windows, Lizenzen, Advisories).
- Server-Tests gegen den lokalen Testserver: 1.863 grün (`cargo test --workspace --no-fail-fast
  -- --include-ignored`, auf `edd678a`). Darin ist
  `an_html_signature_goes_out_with_its_layout_and_logo`.
- Desktop: Gesamtlauf auf `edd678a` 52/52 Spec-Dateien grün. Darin ist
  `stage28-html-signature.e2e.mjs`: Signatur aus Quelltext mit Tabelle, Farbe und
  `data:`-Bild, Vorschau hell und dunkel, im Composer, gesendet. Die Kopie im Gesendet-Ordner hat
  `multipart/related` mit dem PNG-Teil, Tabelle, Farbe und `color-scheme: light`, keine
  Netzadresse, und die Textfassung mit `-- `.
- GitHub-CI auf macOS und Windows grün auf `a9a1682`. Auf `6814bcb` schlug dort
  `new_mail_shows_as_popup_cards_by_the_same_rules` fehl, weil der langsame CI-Rechner das
  Rückgängigmachen vor der Papierkorb-Kopie versuchte; `a9a1682` ändert nur diesen Test und trägt
  den Tag `v0.1.7`.
- Release 0.1.7 aus `6814bcb`: Update-Signaturen geprüft, `SHA256SUMS` stimmt, NSIS-Prüfsumme
  stimmt, und die App aus dem Disk-Image startet als 0.1.7 mit leerem Home.

**Ungeprüft:**
- Alles auf Windows: keine Konsolenfenster mehr (Prüfliste 29.1), HTML-Signatur (29.2).
- Ablegen einer echten Datei aus dem Finder und der native Dateidialog „HTML-Datei
  importieren…“. Beides ist nur in Vitest mit Attrappen geprüft.
- Einbetten echter Bilder aus dem Netz und die Checkbox der Übernahme mit echten Netzbildern.
  Geprüft ist das nur mit einem lokalen Bildserver im Kern-Test und mit Attrappen in der
  Oberfläche, weil die Sitzungen nicht ins Netz dürfen.
- Wie Outlook, Gmail und Apple Mail beim Empfänger die Signatur zeigen, hell und dunkel.
- VoiceOver (nur automatische Prüfungen der Barrierefreiheit).

**Wartet auf:** Test von 0.1.7 auf Mac und Windows, besonders eine echte Generator-Signatur mit
Logo aus dem Netz, gesendet an Outlook oder Gmail.
