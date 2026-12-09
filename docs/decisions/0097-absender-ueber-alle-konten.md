# 0097 — Absenderadresse im Composer über alle Konten

- **Datum:** 09.12.2026
- **Anlass:** Stufe 29, Punkt 1. Der Mensch: „wenn ich eine neue mail schreibe möchte ich ein
  dropdown haben wo ich meine absender addresen wählen kann.“ Die Zeile „Von“ (Stufe 23, 0086)
  listete nur die Identitäten des Kontos, in dem der Entwurf angefangen wurde. Mit einer Adresse
  je Konto stand dort ein fester Chip ohne Menü; eine Wahl gab es also nie.
- **Status:** entschieden vom Menschen (09.12.2026, Vorschlag ohne Einwand übernommen), umgesetzt
  in Stufe 29.
- **Ändert:** 0086 Abschnitt 5 („bei mehreren Identitäten ein Menü mit ihnen … Die Regeln für
  Identitäten bleiben, wie sie sind“) und den Satz in 0078 Abschnitt 1, nach dem der Composer
  nur unter den Adressen des Kontos wählt, aus dem er schreibt. 0018 (Entwürfe, Senden) gilt
  weiter; neu ist, dass ein Entwurf vor dem Senden das Konto wechseln kann.
- **Code:** Kern `crates/mail-store/src/compose.rs` (`move_draft`, `appended`,
  `send_followups`, `original_account`, `archive_original`), `compose_api.rs`
  (`Store::move_draft`), `crates/mail-engine/src/compose/sender.rs` (`sender_accounts`,
  `set_sender`), `compose/mod.rs` (`send_at`: `OriginalRef::account`), `core.rs`
  (`list_sender_addresses`, `set_draft_sender`), `crates/mail-model/src/compose.rs`
  (`SenderAccount`, `OriginalRef::account`), Commands in `app/src-tauri/src/commands/compose.rs`;
  Oberfläche `app/src/features/composer/Composer.tsx` (Zeile „Von“, `chooseSender`),
  `ComposerMenu.tsx` (Gruppen mit Marke und Hinweis), `queries.ts` (`useSenderAddresses`),
  `app/src/services/ipc.ts`, Texte `composer.sender.*`.
- **Tests:** Store `stage29_tests.rs` (4), Engine `compose/stage29_tests.rs` (6), Server
  `compose/stage29_server_tests.rs` (1, `#[ignore]`, gegen den lokalen Testserver), Vitest
  `stage29-sender.test.tsx` (7), Desktop `stage29-sender.e2e.mjs`.

## Entscheidung

**1. „Von“ ist ein Menü, sobald es insgesamt mehr als eine Adresse gibt.** Es zeigt alle
Identitäten aller Konten, nach Konto gruppiert: über jeder Gruppe der Name des Kontos in der Liste
(ohne Namen die Adresse, wie in der Seitenleiste, 0078) mit dem Quadrat in der Kontofarbe wie im
Chip, die Konten in der Reihenfolge der Seitenleiste, je Konto die Standardidentität zuerst. Gibt
es insgesamt nur eine Adresse, bleibt der Chip ohne Menü. Der Kern liefert die Liste mit einem
Command (`listSenderAddresses`: Konto, Name, Farbe, Schreibzugriff, Identitäten); sie wird bei
`accountsChanged` neu geholt (neue Identität, Umbenennen, Umordnen, Schreibzugriff, Standard-
Signaturen).

**2. Eine Adresse eines anderen Kontos verschiebt den Entwurf dorthin** (`setDraftSender`). Der
Kern macht das in einer Transaktion des Stores (`move_draft`):
- Der Entwurf behält seine Id, Text, Betreff, Empfänger, Anhänge und Inline-Bilder, Zitat,
  `In-Reply-To`/`References`, die Signaturwahl und die Optionen beim Senden (Archivieren,
  Lesebestätigung, Erinnern).
- Er bekommt die Identität und das Konto der gewählten Adresse und eine neue Message-ID in deren
  Domain. Grund: Die Kopie im alten Konto trägt die alte; zwei Kopien mit derselben Message-ID in
  zwei Konten wären nicht zu unterscheiden, und Absender- und ID-Domain passen zusammen.
- Er hat danach keine Kopie auf einem Server. Die nächste Speicherung legt ihn in den
  Entwürfe-Ordner des neuen Kontos (beim Schließen sofort, sonst nach der Ruhezeit).
- Im alten Konto werden wartende Speicherungen (`append` in `queued`) gestrichen, und seine Kopie
  im Entwürfe-Ordner wird über den Postausgang dieses Kontos entfernt (`remove_copy`, mit
  sichtbarem Zustand). Hat das alte Konto keinen Schreibzugriff mehr, bleibt die Kopie dort, wie
  beim Verwerfen.
- Eine Fassung, die schon unterwegs ist (`in_flight`), kommt im alten Ordner an und wird dann
  sofort wieder entfernt: `appended` nimmt eine angekommene Kopie nur noch an, wenn der Entwurf
  noch in diesem Konto liegt und dieselbe Message-ID hat. Sonst wird sie behandelt wie die Kopie
  eines verworfenen Entwurfs. Das deckt auch Hin und zurück ab (Konto A → B → A) und das
  Weiterschreiben eines gelöschten Entwurfs (0095), dessen Message-ID ebenfalls wechselt.
- Beide Konten bekommen `draftsChanged`, der Entwurf als geändert, nicht als entfernt: Ein
  offener Composer bleibt offen.

Gesendet wird danach wie jeder Entwurf des neuen Kontos: über dessen Server, die Kopie in dessen
Gesendet-Ordner (mit dessen Einstellung „Kopie in Gesendet“), danach wird die Entwurfskopie dort
entfernt. Eine Adresse desselben Kontos ist weiter nur ein Feld des Entwurfs (wird mit dem
Entwurf gespeichert, keine neue Message-ID).

**3. Das Original einer Antwort bleibt, wo es ist.** Eine verschobene Antwort oder
Weiterleitung setzt `\Answered` bzw. `$Forwarded` und „Senden und archivieren“ im Konto des
Originals, nicht im sendenden Konto. Beim Senden steht dazu das Konto des Originals im Auftrag
(`OriginalRef::account`, nur wenn es ein anderes ist; ältere Aufträge ohne das Feld meinen das
sendende Konto). Die Operationen dafür stehen im Postausgang dieses Kontos, mit eigenem Batch.
Ohne Schreibzugriff dort oder wenn das Konto inzwischen entfernt ist, unterbleiben sie; der
Versand gilt trotzdem. Die Erinnerung „wenn keine Antwort kommt“ (0059) zählt im sendenden
Konto, denn Antworten kommen dort an.

**4. Die Signatur folgt der Adresse.** Hat der Entwurf keine eigene Wahl (Standard der
Identität), gilt nach dem Wechsel der Standard der neuen Adresse für die Art des Entwurfs (neu
oder Antwort). Hat der Mensch im Entwurf eine Signatur oder „Keine Signatur“ gewählt, bleibt
diese. Das ist dieselbe Regel wie beim Wechsel innerhalb eines Kontos; der Kern ändert dafür
nichts am Entwurf, Composer und Versand lesen den Standard der gerade gewählten Identität.

**5. Nur lesende Konten stehen im Menü, sind aber nicht wählbar.** Ihre Adressen sind
ausgegraut (`aria-disabled`); unter dem Namen der Gruppe steht „Nur lesen. Zum Senden schalte
unter Einstellungen → Konten „Änderungen erlauben“ ein.“, und die Einträge verweisen für
Screenreader darauf. Ein Klick tut nichts, das Menü bleibt offen. Der Kern lehnt einen Wechsel
in ein solches Konto mit `read_only` ab (die Liste kann veraltet sein); der Composer zeigt den
Fehler unter „Von“ mit „Änderungen erlauben …“, das die Seite dieses Kontos öffnet. Das eigene
Konto des Entwurfs ist nie gesperrt: Seine Adressen sind Felder des Entwurfs, auch wenn es nur
liest (Senden scheitert dann wie bisher mit `read_only`).

**6. Wann nicht.** Ein Entwurf, der gerade gesendet wird oder geplant ist, ist eingefroren und
wechselt nicht (`send_in_progress`); „Bearbeiten“ bzw. „Zurück in die Entwürfe“ gibt ihn frei.
Während der Wechsel läuft, ist das Menü gesperrt. Was vorher getippt wurde, speichert der
Composer zuerst im alten Konto, was währenddessen getippt wird, danach mit der neuen Adresse.

**7. Wo es gilt.** Für neue Mails, Antworten und Weiterleitungen, in der Karte und im eigenen
Composer-Fenster (dieselbe Komponente). Eine Antwort nimmt weiter die Adresse, an die die Mail
ging; eine neue Mail das gerade gewählte Konto. Die Schnellantwort unter der Mail bleibt, wie
sie ist (sie schreibt aus dem Konto der Mail).

## Verworfen

- **Den Wechsel in `saveDraft` verstecken** (eine Identität eines anderen Kontos in einer
  Speicherung verschiebt): Eine Speicherung aus einem veralteten Zustand (zweites Fenster,
  verzögerte Speicherung) könnte so einen Entwurf unbemerkt umziehen lassen. Ein eigener Command
  macht den Umzug zu einer bewussten Aktion mit eigenem Fehler, `saveDraft` lehnt eine fremde
  Identität weiter ab.
- **Die Message-ID behalten:** Die alte Kopie im ersten Konto und der Entwurf im zweiten hätten
  dieselbe; die Domain der ID passte nicht mehr zum Absender.
- **Nur lesende Konten ausblenden:** Dann fragt man sich, wo die Adresse geblieben ist. Mit dem
  Hinweis sieht man, was zu tun ist.
- **Die Kopie im alten Konto stehen lassen:** Dort läge ein Entwurf, den die App nicht mehr
  kennt, und beim Öffnen entstünde ein zweiter.

## Folgen

- `docs/ARCHITECTURE.md`: Tabelle `draft` (Message-ID), Abschnitte „Outbox“ und „Sending“, neue
  Zeile in „Decisions“. `docs/SPEC.md`, Verfassen. `docs/DESIGN.md`, Composer-Felder.
- Ein Entwurf, der aus einem fremden Entwurf entstand und dessen Original im alten Ordner bleibt
  (`kept_original`, 0047), findet dieses Original nach dem Umzug nicht mehr: Öffnet man die
  Kopie im alten Konto erneut, entsteht dort ein neuer Entwurf. Selten, und nichts geht verloren.

## Ungeprüft

- Windows (Checkliste 30.1). Ein Konto, das Gesendetes selbst ablegt (Gmail), als Ziel: Der
  Versand folgt dessen Einstellung „Kopie in Gesendet“ wie jeder andere, ausprobiert nur gegen
  den lokalen Testserver.
