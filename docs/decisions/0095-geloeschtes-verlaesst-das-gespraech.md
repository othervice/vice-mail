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

## Nachtrag 02.12.2026: Kosten der Bedingung

- **Anlass:** `search::bench::small_data_meets_generous_thresholds` (Debug-Build, 3.000 Mails,
  läuft in jedem `cargo test`) fiel nach dieser Entscheidung bei „threads“ (`list_threads`,
  100 Zeilen): 273 und 223 ms bei 200 ms Grenze, beide unter paralleler Testlast
  (`scripts/check.sh`, Lauf der Servertests). Die Grenze bleibt.
- **Ursache (gemessen):** nicht die zusätzlichen Indexzugriffe, sondern das erneute Vorbereiten
  der Anweisungen für jede Zeile. SQLite merkt sich Parameter, deren Wert der Planer angesehen
  hat (`LIMIT ?` immer; mit `sqlite_stat4`, das `PRAGMA optimize` schreibt, auch `thread_id = ?`,
  sobald er Alternativen abwägt), und bereitet die Anweisung beim nächsten Schritt neu vor, wenn
  so ein Parameter neu gebunden wird. rusqlite löscht die Bindungen einer zwischengespeicherten
  Anweisung, also traf das jede Zeile. `THREAD_COUNTS` traf es erst mit dieser Entscheidung:
  SQLite macht aus dem `EXISTS` einen Join und schätzt dafür `thread_id = ?1` über stat4.
  `THREAD_RECENT` (`LIMIT ?2`), `THREAD_ROOT_SUBJECT` und `THREAD_SHOWN` traf es schon vorher,
  nur war der Text kürzer. Debug-Build, Datenbank der kleinen Messung, die 100 Zeilen des
  größten Posteingangs (154 Mails in ihren Threads), Median aus 30 Läufen: `THREAD_COUNTS` vor
  0095 0,54 ms, mit 0095 3,55 ms, mit 0095 ohne Neuvorbereiten 0,62 ms; `THREAD_RECENT` 2,28 /
  3,79 / 0,76 ms; `THREAD_ROOT_SUBJECT` 0,90 / 0,36 ms (vorher / jetzt).
- **Änderung:** Thread-Id und Limit stehen als `+?1` und `LIMIT +?2` in `THREAD_COUNTS`,
  `THREAD_RECENT`, `THREAD_ROOT_SUBJECT`, `THREAD_SHOWN` und `THREAD_SHOWN_COUNT`. Das unäre Plus
  lässt den Planer den Wert nicht ansehen; die Anweisung bleibt vorbereitet, ihr Plan ist der, den
  die Plantests sehen (dort ohne Werte vorbereitet), und derselbe wie vorher. Die Bedingung und ihr
  Verhalten bleiben unverändert. `conversation_tests::every_conversation_query_uses_its_index`
  prüft zusätzlich (`check_prepared_once`), dass die fünf Anweisungen mit neuen Werten nicht neu
  vorbereitet werden, auf frischer Datenbank, nach `ANALYZE` und nach dem Wiederöffnen; mit dem
  alten Text schlägt sie fehl.
- **Gemessen** („Thread-Liste größter Posteingang (100)“, Median in ms; unter Last schwanken die
  Werte stark, die Desktop-Tests liefen zeitweise nebenher):

  | Messung | vor 0095 | mit 0095 | jetzt |
  |---|---:|---:|---:|
  | Debug, 3.000 Mails, allein (3 Läufe) | 5,7–5,8 (einmal 9,1) | 11,6–11,8 | 2,7–2,9 |
  | Debug, neben `cargo test -p mail-store` (6 Läufe) | 10,2–12,0 | 22,3–24,3 | 3,1–6,6 |
  | Debug, ganze Engine-Tests neben `cargo test -p mail-store` (2 Läufe) | 61 / 22 | 107 / 148 | 6,2 / 8,0 |
  | Release, 100.000 Mails | 4,32 | 5,67 | 0,71 |

  Release, 100.000 Mails, weitere Zeilen (vor 0095 / mit 0095 / jetzt): Keyset ab Mitte 3,24 /
  5,62 / 0,78; vereinter Posteingang 4,19 / 6,28 / 1,48; Gesendet aller Konten 4,65 / 6,75 /
  1,63; Newsletter (langer Listen-Thread) 4,68 / 8,42 / 1,86; sortierter Posteingang als
  Konversationen 3,84 / 5,71 / 1,14; vereinter Posteingang als Konversationen 5,20 / 7,30 / 3,72;
  nur ungelesene 2,38 / 4,31 / 0,83; ungelesene oben 2,35 / 3,66 / 0,81.
- **Verworfen (gemessen auf derselben Datenbank, für `THREAD_COUNTS`):** Papierkorb und Spam des
  Kontos einmal je Seite holen und binden statt `NOT EXISTS (… mailbox …)`: 3,12 statt 3,55 ms,
  solange neu vorbereitet wird; ohne Neuvorbereiten gleich schnell wie die Abfrage der Ordnerrolle
  (0,61 statt 0,62 ms), der Zugriff auf `mailbox` kostet kaum etwas. Eine Unterabfrage auf
  `mailbox_role` (`NOT IN (SELECT …)`): 4,47 ms; Ort und Ungelesen in einem Durchgang je Mail
  (`GROUP BY`): 3,50 ms (beide mit Neuvorbereiten). Nicht gemessen: ein schneller Weg für Threads
  ohne Mail in Papierkorb oder Spam; schon die Prüfung darauf kostet je Mail einen Indexzugriff.
- **Offen:** Die Stabilitätsgarantie des Planers (`SQLITE_DBCONFIG_ENABLE_QPSG`) auf allen
  Verbindungen stellte das Neuvorbereiten überall ab und machte die Pläne im Betrieb gleich denen
  der Plantests; sie betrifft aber jede Abfrage des Stores und bleibt eine eigene Entscheidung.
  Weitere Anweisungen mit `LIMIT ?`, die je Zeile laufen (etwa `lists::THREAD_MESSAGES` in
  `conversations::targets`), trifft dasselbe; nicht gemessen.
