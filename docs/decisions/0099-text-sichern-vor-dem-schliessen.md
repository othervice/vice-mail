# 0099 — Getippter Text wird gesichert, bevor ein Fenster oder die App schließt

- **Datum:** 22.12.2026
- **Anlass:** Stufe 31, Code-Review (Oberfläche 11; HTML, Shell, Skripte 3): Entwürfe werden 3 s
  nach der letzten Taste oder beim Verlassen eines Felds gesichert. Schließen, Beenden und der
  Neustart für ein Update zerstören die Web-View, ohne die Seite zu fragen: bis zu 3 s Text waren
  weg, eine gerade begonnene Schnellantwort ganz.
- **Status:** entschieden und umgesetzt in Stufe 31
- **Ändert:** 0018 (Verlust der letzten Sekunden galt nur für einen Absturz als hinnehmbar), 0069
  (⌘Q läuft jetzt über die App)
- **Code:** neu `app/src-tauri/src/drafts.rs`, `app/src/stores/draftSaves.ts`,
  `app/src/features/desktop/useDraftSaves.ts`; geändert `lifecycle.rs`, `windows.rs`,
  `commands/desktop.rs`, `Composer.tsx`, `QuickReply.tsx`
- **Tests:** `drafts::tests`, `tests::the_app_waits_for_its_pages_to_save_drafts`,
  Vitest `stage31-draft-saves.test.tsx`

## Entscheidung

- Eine Seite, die sichern kann, meldet sich (`draftSavesReady`). Nur solche Fenster werden gefragt;
  eine Seite, die noch lädt, hält nichts auf.
- Die Shell schickt `saveDraftsAsked { request }`. Die Seite verlässt das Feld (ein halb getippter
  Empfänger wird zur Adresse), sichert Composer und Schnellantwort, auch eine, die gerade ersetzt
  wurde, und antwortet mit `draftsSaved(request, failed)`.
- **Fenster schließen:** das erste `CloseRequested` wird zurückgehalten, nach der Antwort schließt
  die Shell das Fenster selbst. Gilt für Haupt-, Nachrichten- und Composer-Fenster, auf beiden
  Systemen.
- **Beenden:** `lifecycle::quit` fragt alle Seiten, dann `exit(0)`. Für alles andere, was die App
  beendet (Neustart für ein Update), gibt es `drafts::flush(&app).await`.
- **Höchstens 2 s** für alle Seiten zusammen. Eine hängende Seite hält weder ein Fenster noch die
  App auf. Auch ein fehlgeschlagenes Sichern hält nichts auf: es steht im Log, sonst ließe sich die
  App bei voller Platte nicht beenden.
- **⌘Q:** macOS' eigener Menüpunkt ruft `terminate:`, tao meldet nur `applicationWillTerminate`,
  und dann läuft in der Seite nichts mehr. Die App ersetzt ihn im Programmmenü durch einen eigenen
  mit gleichem Text und Kürzel, der `lifecycle::quit` ruft.

## Grenze

„Beenden“ im Dock-Menü, Abmelden und Herunterfahren beenden die App weiter ohne Nachfrage
(`applicationShouldTerminate` bietet tao nicht; dafür bräuchte es `unsafe` außerhalb von
`webview2-guard`). Dort gilt wie bei einem Absturz: höchstens die letzten 3 s fehlen.

## Verworfen

- **Kürzere Sicherungsfrist:** verkleinert die Lücke nur und schreibt bei jeder Denkpause.
- **`beforeunload`/`pagehide` in der Seite:** niemand wartet dort auf die Antwort
  des Kerns; ob der Aufruf noch ankommt, hinge vom Zerstören der Web-View ab.
