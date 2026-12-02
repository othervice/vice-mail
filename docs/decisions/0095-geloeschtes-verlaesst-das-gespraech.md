# 0095 — Gelöschtes verlässt das Gespräch, ein gelöschter Entwurf kommt nicht wieder

- **Datum:** 02.12.2026
- **Anlass:** Stufe 27, Rückmeldung 3 („ich drücke den Mülleimer, aber es passiert einfach
  nichts“). Der Fehler selbst lag in „Alle Posteingänge“ (Nachtrag zu 0065). Danach blieb: Ein
  gelöschter Entwurf stand nach 0049 weiter als Kindzeile im Gespräch, nur mit „Papierkorb“
  daneben, und die App bot ihn beim nächsten Start wieder zum Weiterschreiben an. Erwartung des
  Menschen: Entwurf löschen, dann ist er weg.
- **Status:** entschieden von der ausführenden Sitzung (Stufe 27, Worktree `wt-s27-draft`) im
  Auftrag der Koordination. Ändert 0049 (Punkt 2 und „Verworfen: Kinder ohne Papierkorb und Spam“).
- **Code:** `crates/mail-store/src/conversations.rs` (`THREAD_COUNTS`, `THREAD_RECENT`,
  `summarize`), `lists.rs` (`THREAD_SHOWN`, `THREAD_SHOWN_COUNT`, `thread_view`), `search.rs`
  (Größe des Gesprächs eines Treffers), Migration `0034_deleted_drafts.sql`, `compose.rs`
  (`mark_deleted`, `restore_deleted`, `drop_deleted`, `revive`), `outbox.rs` (`Recorder::record`,
  `undo`, `finish`), `crates/mail-engine/src/compose/` (`start`, `revive_if_deleted`),
  `mcp/access.rs`, `app/src/features/composer/` (`useDraftDeleted`, Hinweis im Composer)
- **Tests:** Store `conversation_tests::deleted_mail_and_spam_leave_*`,
  `a_conversation_left_with_one_message_*`, `the_shown_condition_*`,
  `compose_tests::a_draft_deleted_as_a_message_*`, `a_failed_delete_brings_the_draft_back_*`,
  Engine `compose::tests::a_draft_deleted_as_a_message_*`, Vitest `composer.test.tsx`,
  `draft-in-conversation.test.tsx`, Desktop `stage27-draft.e2e.mjs`,
  `stage27-draft-restart.e2e.mjs`

## Entscheidung

**1. Mails im Papierkorb und im Spam gehören nicht mehr zum Gespräch.** Wie bei Gmail und
Thunderbird: Eine Mail, die nur noch im Papierkorb oder im Spam liegt, zählt in keiner anderen
Ansicht zum Gespräch. Das regelt der Kern, nicht die Oberfläche: Zahl („n Antworten“), Ungelesen,
Absender, Anhang und Markierung der Gesprächszeile, die Kindzeilen (`getThread`) und die Größe des
Gesprächs eines Suchtreffers zählen dieselben Mails (vereinter Posteingang, Posteingang eines
Kontos, Ordner, Suche). Eine Mail zählt, wenn sie im gezeigten Ordner liegt oder irgendwo außerhalb
von Papierkorb und Spam. Im Papierkorb selbst stehen seine Mails also wie bisher, im Spam die des
Spams. Ein Gespräch, das so auf eine Mail schrumpft, ist eine einzelne Mail (keine Pille, nichts
aufzuklappen). „Rückgängig“ holt die Mail zurück, sobald sie wieder in ihrem Ordner liegt. Ein
Gespräch, das über eine einzelne Mail geöffnet wird (Benachrichtigung, KI-Quelle), enthält diese
Mail immer. Die KI und der MCP-Server (mit dem Ordner, den der Client nennt) bekommen dasselbe
Gespräch; MCP ließ Papierkorb und Spam schon vorher weg.

Was eine Aktion auf der Gesprächszeile erreicht (`conversationTargets`, 0039), bleibt wie es ist:
„Gelesen“ und „Markierung entfernen“ wirken weiter auf alle Mails des Threads.

**2. Ein gelöschter Entwurf wird nicht mehr angeboten.** Wird die Kopie eines eigenen Entwurfs aus
einer Liste gelöscht (in den Papierkorb, in den Spam oder endgültig; erkannt an der Message-ID, egal
aus welcher Liste), merkt sich der Kern das am Entwurf (`deleted_batch`, die Aktion). Der Entwurf
steht dann nicht mehr in der Liste der Entwürfe, also auch nicht im Angebot nach dem Start, und
geht nicht wieder auf den Server; seine noch wartenden Speicherungen entfallen. Verworfen wird
nichts Geschriebenes: Die lokale Zeile bleibt, solange „Rückgängig“ möglich ist. Rückgängig oder
ein gescheitertes Verschieben nehmen die Markierung zurück. Beim nächsten Start, wenn von der
Aktion nichts mehr aussteht, fällt die Zeile samt Dateien weg (die Rückgängig-Meldung lebt nur in
einer Sitzung).

**3. Der offene Composer sagt es ruhig.** Ist der Entwurf im Composer offen, erscheint dort ein
Hinweis: „Dieser Entwurf wurde gelöscht. Er wird nicht mehr als Entwurf aufbewahrt. Schreibst du
weiter, wird er als neuer Entwurf gesichert.“ Der Composer bleibt offen und bearbeitbar; schließen
ohne Änderung lässt den Entwurf gelöscht. Jede Änderung (auch Anhänge, Optionen, Senden) macht ihn
zu einem neuen Entwurf mit eigener Message-ID und ohne Kopie auf dem Server; die gelöschte Kopie
behält ihre Message-ID. Sonst würde der Abgleich beide zu einer Mail zusammenlegen (0003) und das
Gespräch zeigte den alten Text.

## Verworfen

- **Nur die Oberfläche filtert:** Zahl und Kinder liefen auseinander, Suche und Listen zählten
  anders. Der Grund aus 0049 gilt weiter, nur andersherum: Beide zählen jetzt ohne Papierkorb und
  Spam.
- **Den lokalen Entwurf beim Löschen sofort verwerfen:** „Rückgängig“ holte dann nur die Kopie vom
  Server zurück, ungesicherte Änderungen wären verloren.
- **Den Composer beim Löschen schließen:** Wer gerade schreibt, verlöre den Text vor Augen; der
  Hinweis lässt die Wahl.
- **Weiterschreiben mit derselben Message-ID:** Die neue Kopie verschmölze beim Abgleich mit der
  im Papierkorb.

## Folgen

- Migration 0034 (`draft.deleted_batch`); `Draft.deleted` in den Bindings.
- Abfragen der Gespräche prüfen je Mail ihre Orte (ein Indexzugriff je Mail und Ort); die
  Grenzen von `search::bench::small_data_meets_generous_thresholds` halten weit (Thread-Listen
  höchstens 57 ms bei 200 ms Grenze).
- `docs/ARCHITECTURE.md` (Threads, Tabelle `draft`), `docs/DESIGN.md` („Gespräche aufklappen“,
  Composer) angepasst; Nachtrag in 0049.

## Rückweg

Die Bedingung aus den vier Abfragen nehmen (`THREAD_COUNTS`, `THREAD_RECENT`, `THREAD_SHOWN`,
`THREAD_SHOWN_COUNT`) und `HIT_THREAD` wieder `thread.message_count` lesen lassen; für die
Entwürfe die Markierung in `Recorder::record` weglassen (die Spalte darf bleiben).
