# 0092 — Echtheit des Absenders

- **Datum:** 28.11.2026
- **Anlass:** Stufe 24, Punkt 6 (Auswahl des Menschen vom 28.11.2026): ein Hinweis im Lesebereich,
  wenn der Absender vermutlich nicht der ist, der er zu sein vorgibt. Ohne Netzverbindung, nur aus
  den Kopfzeilen, den eigenen Adressen und den lokalen Kontakten; keine Warnung ohne Begründung.
- **Status:** entschieden und umgesetzt von der ausführenden Sitzung (Stufe 24, Worktree
  `wt-s24-sender`).
- **Code:** `crates/mail-content/src/sender_check/` (`mod.rs` Regeln und Zusammenstellung,
  `auth.rs` `Authentication-Results`, `brands.rs` Markenliste, `domain.rs` registrierbare Domain
  und Ähnlichkeit, `names.rs` Anzeigename, `tests.rs` Beispielkorpus), `parse.rs` (`trace`),
  `crates/mail-model/src/sender_check.rs`, `MessageView::sender_check`, Migration
  `0033_trusted_sender.sql`, `crates/mail-store/src/sender_trust.rs`,
  `crates/mail-engine/src/reading/sender.rs`, `settings_sync/record.rs` (`trustedSender`),
  `app/src-tauri/src/commands/reading.rs`, `app/src/features/reading/SenderWarning.tsx`,
  `senderQueries.ts`, `features/settings/ReadingSettings.tsx`, Tokens `warning-soft`,
  `warning-line`.

## Grundsatz

Fehlalarme sind teurer als übersehene Fälschungen: Eine Warnung, die oft ohne Grund kommt, lernt
man zu übergehen. Jede Regel ist deshalb eng gefasst und schweigt im Zweifel; jede Warnung sagt
konkret, was auffällt (eine Zeile je Grund). Nichts davon verbindet sich mit dem Netz: kein DNS,
keine Abfrage bei Diensten, keine Listen aus dem Internet. Eine bestandene Prüfung (DMARC „pass“)
hebt nie einen anderen Grund auf und wird nie als „echt“ angezeigt.

## Die Regeln

### 1. Der Anzeigename behauptet etwas anderes

- **Fremde Adresse im Namen** (`"service@paypal.com" <x@evil.example>`): eine gültige Adresse
  im Namen, die nicht die Absenderadresse ist und nicht zur selben registrierbaren Domain gehört
  (`"info@shop.example" <noreply@mail.shop.example>` bleibt still). Bei Listenmails (`List-Id`,
  `List-Post`) schreiben Mailinglisten die Adresse des Verfassers in den Namen der Listenadresse
  (DMARC-Umschreibung); dort zählt nur eine Adresse einer Marke oder des Nutzers selbst.
- **Marke im Namen, Adresse woanders:** eine kleine, feste Liste oft nachgeahmter Marken
  (`brands.rs`): PayPal, Amazon, Apple, Microsoft, Google, DHL/Deutsche Post, DPD, UPS, Hermes,
  Sparkasse, Volksbank/Raiffeisenbank, PostFinance, Swisscom, Telekom, Vodafone, Netflix, eBay,
  ING, N26, Commerzbank, Deutsche Bank, Revolut, Klarna, DocuSign, Dropbox, Adobe, Meta, Facebook,
  Instagram, WhatsApp, LinkedIn, Booking.com, dazu GMX und WEB.DE (in Deutschland so oft
  nachgeahmt wie Banken: „Ihr Postfach ist voll“).
  - **Vergleich in ganzen Wörtern** nach Faltung (Groß-/Kleinschreibung, Akzente), mit den
    Zeichen anderer Schriften als lateinischem Zwilling (`PаyPаl` mit kyrillischem а), `0` als
    `o`, `1` als `l` oder `i`, `rn` als `m`, `vv` als `w`, großem `I` nach einem Kleinbuchstaben
    als `l` (`PayPaI`; am Wortanfang bleibt es ein I: „Ihre“, „Info“), unsichtbaren Zeichen
    entfernt (`Pay​Pal`), einzeln gesperrten Buchstaben zusammengezogen (`P a y P a l`) und einer
    Marke, die an einem Dienstwort klebt (`PayPalService`). „Booking“ zählt nur als
    „Booking.com“ (Hotels schreiben „Booking“ für ihre eigenen Buchungen).
  - **Streng** (nur Marke und Dienstwörter wie „Service“, „Kundenservice“, „Sicherheit“, „Konto“,
    „Team“, „Deutschland“, …): Marken, die auch gewöhnliche Wörter oder Namen sind oder
    Partner und Franchise-Läden haben: Apple („Big Apple Pizza“), Microsoft („Contoso – Microsoft
    Gold Partner“), Google („Google Ads Agentur Müller“), DPD, UPS, Hermes (Hermès, Hermes
    Arzneimittel), Sparkasse, Volksbank, Telekom und Vodafone (Shops), ING, Adobe (Lehmbau),
    Meta (Vorname). **In eigener Schreibweise:** „ING“, „DPD“, „UPS“ nur in Großbuchstaben
    („Dipl.-Ing.“, „Ups, …“), „Meta“ nur groß geschrieben.
  - **Domains der Marke:** eine ihrer Domains, ihr Name vor `com`, `net`, `org` oder einer
    Länderkennung (`paypal.de`, `amazon.co.jp`), für Sparkassen und Volksbanken jede Domain,
    deren Name `sparkasse`, `spk`, `ksk` bzw. `volksbank`, `voba`, `vrbank`, `raiffeisen` oder am
    Wortanfang `vr-`, `vb-`, `rb-` enthält (Hunderte regionale Institute mit eigener Domain).
    Freemail-Dienste einer Marke (`gmail.com`, `outlook.com`, `icloud.com`, `t-online.de`,
    `bluewin.ch`) gehören ausdrücklich **nicht** dazu: Dort kann jeder ein Postfach haben.
- **Name eines Kontakts, andere Adresse:** nur für Kontakte, denen der Nutzer selbst geschrieben
  hat (`contact.sent > 0`, höchstens die 5.000 häufigsten), damit ein zufälliger Namensvetter
  nichts auslöst. Der Name muss aus mindestens zwei Wörtern mit zusammen fünf Buchstaben bestehen
  und als Wortmenge gleich sein („Schmidt, Anna“ = „Anna Schmidt“, „Jürgen“ = „JURGEN“); Namen
  nur aus Dienstwörtern („Customer Service“, „Kundenservice Team“) sind keine Person. Still
  bleibt es, wenn der Nutzer auch der Absenderadresse schreibt, die Adresse zur selben
  Kontaktgruppe gehört (zusammengeführt) oder eine bekannte Adresse des Kontakts dieselbe
  registrierbare Domain hat (dieselbe Firma). Ein Kollege, der von privat schreibt, löst die
  Warnung aus; das ist gewollt (CEO-Betrug sieht genauso aus), „Absender vertrauen“ beendet es.

### 2. Die Domain ahmt eine andere nach

Verglichen wird die **registrierbare Domain** nach der Public Suffix List (Crate `psl`, siehe
unten) mit drei Gruppen: den Domains der Marken, den eigenen (Konten und Identitäten) und denen
der Kontakte, denen der Nutzer schreibt. **Dieselbe registrierbare Domain ist nie eine
Nachahmung, ein anderes Suffix allein auch nicht** (`gmx.de` und `gmx.net`, `paypal.de`).

- **Vertauschte Zeichen:** das „Skelett“ des Namens vor dem Suffix (gefaltet, andere Schriften
  als lateinischer Zwilling, `0`→`o`, `rn`→`m`, `vv`→`w`, Bindestriche weg, `1` gilt als `l`
  oder `i`) gleicht dem einer bekannten Domain, der Name selbst nicht: `paypa1.com`,
  `rnicrosoft.com`, `arnazon.de`, `netfl1x.com`, `pay-pal.de`, `musterrnann-it.de`. Mindestens
  drei Zeichen bei Marken, vier bei eigenen und Kontaktdomains. Mit internationalen Zeichen
  (Punycode) heißt es „mit anderen Schriftzeichen geschrieben“ und nennt die ASCII-Form
  (`аррӏе.com`, `xn--80ak6aa92e.com`).
- **Wort angehängt:** nur bei Marken mit unverwechselbarem Namen (PayPal, Amazon, Microsoft,
  Google, DHL, DPD, PostFinance, Swisscom, Netflix, eBay, N26, Commerzbank, Revolut, Klarna,
  DocuSign, Dropbox, Facebook, Instagram, WhatsApp, LinkedIn, GMX): der Name ist ein durch
  Bindestrich abgetrennter Teil (`paypal-secure.com`, `secure-dhl-tracking.info`). Nicht bei
  Kontaktdomains (`mueller.de` neben `mueller-bau.de` sind oft zwei Firmen) und nicht ohne
  Bindestrich (`pineapple.com`, `amazonia.org`).
- **Bekannte Domain vor einer fremden:** `paypal.com.login-check.net`, `mustermann-it.de.portal.example`
  (jede bekannte Domain, als Teilfolge der Labels vor der registrierbaren Domain), und bei den
  unverwechselbaren Marken auch der Name allein (`amazon.konto-pruefung.de`).
- **Fremde Schriftzeichen ohne Vorbild:** ein Label mischt Schriften (außer den von UTS 39
  erlaubten Mischungen mit Chinesisch, Japanisch, Koreanisch) oder besteht nur aus lateinisch
  aussehenden Zeichen anderer Schriften. Dieselbe Prüfung wie bei Links
  (`links::mixes_scripts`, `imitates_latin`). Echte internationale Domains bleiben still
  (`bäckerei-müller.de`, `日本語.jp`, `яндекс.рф`).

### 3. Das Urteil des eigenen Mailservers

**Welche `Authentication-Results` zählen** (RFC 8601): Jeder Server, der eine Mail weiterreicht,
setzt seine Felder oben auf. Was oberhalb des eigenen Kopfs der Nachricht steht (vor dem ersten
`From`, `Sender`, `Subject`, `Date`, `Message-ID`, `To`, `Cc`, `MIME-Version`, `Content-Type`,
`DKIM-Signature`, `In-Reply-To`, `References`), kam unterwegs hinzu; das oberste
`Authentication-Results` stammt vom letzten Empfänger, dem Anbieter des Nutzers. Es zählt dieses
oberste Feld und jedes weitere oberhalb mit derselben authserv-id oder einer aus derselben
registrierbaren Domain (iCloud schreibt `dmarc.icloud.com`, `dkim-verifier.icloud.com`,
`spf.icloud.com`). RFC 8601, Abschnitt 5, verlangt vom empfangenden Server, Felder mit seiner
eigenen Kennung aus eingehender Mail zu entfernen; deshalb sind diese verlässlich. Felder unter dem
Kopf der Nachricht oder von anderen Servern zählen nie. Microsoft 365 schreibt keine authserv-id:
dann zählt nur das oberste Feld. Eine starre Grenze „oberhalb des ersten/zweiten `Received`“
passt nicht: Gmail setzt sein Feld unter zwei eigene `Received`.

Restrisiko, ausdrücklich: Fügt der Anbieter gar kein Feld hinzu (GMX und WEB.DE tun das nicht),
kann das oberste Feld vom Absender stammen. Das bringt einem Fälscher nichts, weil nur ein
Fehlschlag warnt und ein „pass“ nichts verbirgt. Steht oben das Feld eines Weiterleiters, gilt
dessen Urteil.

**Wann gewarnt wird:**

- **DMARC fehlgeschlagen, Domain verlangt Ablehnung oder Quarantäne** (`p=reject`/`quarantine`
  im Kommentar wie bei Gmail und OpenDMARC, `(policy=…)` bei rspamd,
  `policy.published-domain-policy` bei Fastmail, `action=oreject|reject|quarantine|pct.*` bei
  Microsoft): „Die Absenderprüfung (DMARC) deines Mailservers ist für … fehlgeschlagen.“ Ebenso
  bei einer Domain, die einer Marke gehört (Marken schicken keine ungeprüfte Mail).
- **Die eigene Adresse als Absender, nicht bestätigt** (DMARC fehlgeschlagen, auch bei `p=none`):
  der stärkste Hinweis, typisch für Erpressungsmails „von dir selbst“. Nicht bei Listenmails mit
  `p=none` (eigene Beiträge kommen über die Liste zurück).
- **Schwächer, mit weicher Formulierung** („Dein Mailserver konnte nicht bestätigen, dass die
  Mail wirklich von … kommt“): DMARC fehlgeschlagen bei `p=none` oder ohne Angabe der Richtlinie.
  Das passiert legitimen kleinen Absendern oft (Newsletter-Werkzeuge ohne passende DKIM-Signatur)
  und warnt deshalb **allein nur**, wenn die Adresse eine ist, der der Nutzer schreibt, oder zu
  einer eigenen Domain gehört (gefälschter Chef, gefälschte Kollegin). Sonst steht der Satz nur
  als Ergänzung neben einem anderen Grund. Bei Listenmails nie.
- **Still bei bewusster Ausnahme des Servers:** `arc=pass` (vertraute ARC-Kette eines
  Weiterleiters oder einer Liste), `dis=none` bzw. `policy.applied-disposition=none` trotz
  `p=reject`/`quarantine` (der Server hat die Richtlinie absichtlich nicht angewandt),
  Microsofts `compauth=pass|softpass` (z. B. `reason=130`, ARC-Override). DMARC `none`,
  `temperror`, `permerror` und fehlende Felder sagen nichts; SPF- oder DKIM-Fehler allein auch
  nicht (Weiterleitung, Listen).

## Wann und wo es läuft

- **Beim Öffnen** (`getMessage`, `MessageView.senderCheck`), nicht beim Abgleich: Die Kopfzeilen
  sind ohnehin geparst (`ParsedMessage::trace` hält Namen aller Felder der obersten Ebene und die
  Werte von `Authentication-Results`, höchstens 300 Felder, 8 KiB je Wert), gespeicherte Mail
  braucht keine Migration, und neue Regeln wirken sofort auf alles. Ist der Text noch nicht
  geladen, prüft der Kern Name und Domain aus den Listendaten; das Serverurteil folgt mit dem
  Text. Nie für eigene Mail (Gesendet, Entwürfe).
- **Dauer:** Die Lesezugriffe (eigene Adressen, Kontakte mit `sent > 0` über den Teilindex
  `contact_correspondent`, Gruppe des Absenders, vertraut ja/nein) brauchen bei 20.000 Kontakten,
  davon 5.000 angeschrieben, etwa 20 ms im Debug-Build; die Regeln selbst bei 5.000 Kontakten etwa
  50 ms im Debug- und 10 ms im Release-Build (Tests in `sender_trust.rs` und `tests.rs`).
  Gewöhnlich sind es wenige hundert Kontakte und unter 5 ms. Ziel war unter 100 ms für den
  Wechsel der Mail.

## Vertrauen

- „Absender vertrauen“ in der Warnung speichert die **genaue Adresse** (normalisiert) in
  `trusted_sender` (Migration 0033) und blendet die Warnung für diese Adresse aus; die Gründe
  rechnet der Kern weiter (`trusted: true`). Nicht je Konto: dieselbe Adresse ist überall dieselbe
  Person. Direkt danach steht eine leise Zeile mit „Rückgängig“; Einstellungen → Lesen →
  „Vertraute Absender“ nimmt das Vertrauen zurück. Höchstens 10.000 Adressen.
- **Synchronisiert** wie ein blockierter Absender: Datensatzart `trustedSender`, Id = normalisierte
  Adresse, Inhalt `{}`, „neuere gewinnt“, Entfernen anderswo wird übernommen. Vertrauen ist eine
  Entscheidung über einen Absender wie Blockieren oder „Bilder immer laden“, und die werden
  ebenfalls abgeglichen. Ältere Versionen lassen die unbekannte Art im Ordner liegen.
- **Grenze, ausdrücklich:** Wer genau eine vertraute Adresse fälscht, bekommt keine Warnung, auch
  nicht bei fehlgeschlagenem DMARC. Vertrauen gilt der Adresse, nicht einer Prüfung.

## Oberfläche

Ein Hinweis oben in der Nachricht, unter der Zeile mit Name und Adresse: Karte in Bernstein
(`warning-soft` mit Haarlinie `warning-line`, Schild-Symbol in `warning`), kein Alarmrot. Titel
„Vorsicht: Der Absender ist vielleicht nicht echt“, darunter je Grund ein Satz, ein leiser Rat
(„Prüf die Adresse, bevor du Links oder Anhänge öffnest oder antwortest.“) und „Absender
vertrauen“. `role="note"` mit dem Titel als Namen; die Bedeutung steht im Text, nicht nur in der
Farbe. Nicht gedruckt. Die Liste der vertrauten Absender wird nur geladen, wo eine Warnung stehen
könnte, und folgt über `contactsChanged` anderen Fenstern und Geräten.

## Neue Abhängigkeit

`psl` 2.1.266 (MIT oder Apache-2.0, täglich mit der Public Suffix List veröffentlicht; die
Liste selbst steht unter MPL-2.0): die registrierbare Domain (`mail.paypal.co.uk` → `paypal.co.uk`,
`user.github.io` bleibt eigenständig). Die Liste ist in den Code kompiliert, keine Datei, kein
Netz; sie wird mit dem Crate aktuell. Geprüft, dass das Projekt dafür noch nichts hatte (die
Linkprüfung vergleicht nur „gleiche Domain oder Subdomain“). Dazu `psl-types` (MIT oder
Apache-2.0, nur Typen). Eine eigene, mitgelieferte Kopie der Liste hätte dieselbe Pflege ohne
`cargo update` gebraucht.

## Geprüft

Unit-Tests mit realistischen Kopfzeilen (`sender_check/tests.rs`): Treffer (Marke von Gmail,
Adresse im Namen, `paypa1.com` und Verwandte, Kyrillisch, Akzent, gemischte Schrift, Wort
angehängt, bekannte Domain davor, gesperrte und getarnte Namen, Chef-Betrug, DMARC-Fehlschlag bei
Gmail, Microsoft 365, Fastmail, Erpressung „von dir selbst“ mit rspamd) und ein Korpus, das still
bleiben muss (Markenmail über Versanddienste wie SendGrid und Mailchimp, Gmail, Microsoft 365,
iCloud, Fastmail, rspamd/mailbox.org, GMX/WEB.DE ohne Feld, Listen mit gebrochenem DKIM, Listen
mit umgeschriebenem From, eigener Beitrag über eine Liste, Weiterleitung mit ARC und mit intaktem
DKIM, eigene Mail, Kollegen, Namen mit Umlauten, echte internationale Domains, Namensvettern,
Vornamen allein). Die Formate von Gmail und Microsoft folgen deren Dokumentation, die von iCloud,
Fastmail, rspamd und OpenDMARC der bekannten Schreibweise; gegen echte Mail dieser Anbieter ist
das nicht geprüft (Sitzungen arbeiten nur mit dem lokalen Testserver). Der Fuzz-Test lässt die
Prüfung über jede mutierte Mail laufen. Desktop-Test `stage24-sender.e2e.mjs`.
