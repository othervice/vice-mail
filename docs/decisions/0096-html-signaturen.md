# 0096 — HTML-Signaturen aus Quelltext

- **Datum:** 06.12.2026
- **Anlass:** Frage des Menschen „in den signaturen gehen keine html oder?“ und Wunsch
  „naja wir wollen halt ordentlich HTML signaturen rein haben“. Signaturen aus Generatoren und
  Firmenvorlagen bestehen aus Tabellen, Inline-CSS mit Farben und Schriften, einem Logo (meist als
  Adresse im Netz) und Links. Die Allowlist des Composers (0023) macht daraus Absätze, 0067 nimmt
  alle Farben heraus, Bilder gibt es nur als selbst hochgeladene `cid:`-Bilder.
- **Status:** entschieden vom Menschen (06.12.2026, vier Fragen), umgesetzt in Stufe 28
- **Ändert:** 0023 (Signaturen nur über die Allowlist des Composers) und 0067 (keine Farben in
  ausgehenden Mails) für den Teil der Signatur; beide gelten weiter für eigenen Text, Zitate,
  einfache Signaturen und Vorlagen.

## Entscheidung

**1. Zwei Arten von Signaturen.** „Einfach“ (der bisherige Editor, unverändert) und „HTML“
(Quelltext mit Live-Vorschau, Import einer `.html`/`.htm`-Datei). Kein visueller Tabellen-Editor:
Wer eine gestaltete Signatur hat, hat sie als HTML aus einem Generator oder von der Firma, und so
macht es auch Thunderbird. Verworfen: den Editor um Tabellen, Farben und Schriften ausbauen
(viel Arbeit, Tabellen-Layouts lassen sich visuell schlecht sauber bauen). Ebenfalls verworfen:
nur Import ohne Quelltextfeld.

**2. Eigene, weitere Allowlist für HTML-Signaturen.** Tabellen, Inline-CSS für Text, Farbe und
Kasten, `font`, Überschriften, Bilder nur als eigene `cid:`-Bilder, Links nur `http`, `https`,
`mailto`, `tel`. Nie Skripte, Ereignis-Attribute, `<style>`, Klassen, `url()` in CSS, Formulare,
Frames, SVG. Was bereinigt gespeichert ist, steht wieder im Quelltextfeld: Was man sieht, geht so
hinaus.

**3. Die Signatur behält ihre Farben.** Der eigene Text bleibt farblos (0067). Bringt die Signatur
Farben mit, erklärt die Mail `color-scheme: light` statt `light dark`. Programme, die das beachten,
zeigen sie hell wie gestaltet, statt die Standardschrift hell zu machen und die dunkle Schrift der
Signatur auf dunklem Grund stehen zu lassen. Die Vorschau zeigt die Signatur auch so, wie Vice Mail
selbst sie im dunklen Design anpasst. Verworfen: Farben weiter entfernen, denn dann gehen
Firmenfarben verloren.

**4. Bilder aus dem Netz werden beim Speichern eingebettet.** Die App fragt einmal und nennt die
Hosts. Dann holt der Kern die Bilder mit denselben Regeln wie externe Bilder einer Mail (keine
privaten Adressen, Zeit- und Größengrenzen, ohne Cookies und Referrer), kodiert sie neu und
speichert sie in der Signatur. Keine gespeicherte Signatur enthält eine Bildadresse im Netz.
Empfänger sehen das Logo ohne „externe Inhalte laden“, und niemand kann das Öffnen verfolgen.
Verworfen wurden drei Wege:
- als Link lassen: Die Empfänger-Programme blockieren das, und es lässt sich verfolgen.
- pro Bild wählbar: mehr Oberfläche ohne erkennbaren Bedarf.
- nur hochgeladene Bilder: Das ist umständlich bei fertigem Generator-HTML.

**5. Sync mit Format 2.** HTML-Signaturen gehen als Einträge mit `format: 2` in den
Einstellungs-Sync. 0.1.6 lässt sie auf dem Server liegen, statt das unbekannte Feld als
beschädigt zu melden oder eine HTML-Signatur mit dem einfachen Editor zu überschreiben.
Zeitweise sieht ein Gerät mit 0.1.6 die HTML-Signatur nicht, bis es aktualisiert ist.

## Folgen

- Grenzen: 48 KiB bereinigtes HTML, höchstens 8 Bilder, je 96 KiB und zusammen 128 KiB. Ein
  Sync-Eintrag bleibt unter 256 KiB.
- Ein Entwurf, der vom Server neu geöffnet wird, hat die Signatur im Text und verliert dort ihr
  Layout. Lokale Entwürfe halten sie getrennt.
- Neue Netzverbindung (nur nach Bestätigung) in `docs/ARCHITECTURE.md`, „Allowed network
  connections“.
