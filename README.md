# Salam Marokko · Sprach- und Kulturführer

Ein Sprach- und Kulturführer für achtsames Reisen in Marokko: rund 170 Alltagsphrasen in Darija (marokkanisches Arabisch, mit Umschrift und arabischer Schrift) und Französisch, Karteikarten mit Wiederholung in Abständen, ein Sprachführer mit Dialogen zum Anhören, Aussprache und Preistrainer sowie ein Kapitel zu Kultur und Respekt mit Quiz.

Die Seite ist eine reine statische Web-App ohne Server und ohne Build-Schritt. Sie lässt sich als App auf den Home-Bildschirm legen und funktioniert danach offline.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Seite und Gestaltung |
| `app.js` | Logik: Trainer, Sprachführer, Dialog-Abspieler, Preistrainer, Quiz, Favoriten |
| `phrases.js` | Inhalte: Phrasen, DMG-Umschrift, Dialoge, Kultur-Quiz |
| `sw.js` | Service Worker für den Offline-Betrieb |
| `manifest.webmanifest`, `icons/` | App-Name und Symbole zum Installieren |
| `fonts/` | Reem Kufi, Noto Naskh Arabic, Figtree (SIL Open Font License 1.1) |

## Lokal ansehen

```sh
python3 -m http.server 8000
```

Dann <http://localhost:8000> öffnen. Der Offline-Betrieb funktioniert nur über `localhost` oder `https`, nicht beim direkten Öffnen der Datei.

## Auf GitHub Pages veröffentlichen

1. Repository auf GitHub anlegen und diesen Ordner hochladen (`git push`).
2. Im Repository unter **Settings → Pages** bei **Source** „Deploy from a branch“ wählen, Branch `main`, Ordner `/ (root)`.
3. Nach ein bis zwei Minuten ist die Seite unter `https://<name>.github.io/<repository>/` erreichbar.

Die leere Datei `.nojekyll` sorgt dafür, dass GitHub die Dateien unverändert ausliefert.

## Aufs Handy

- **iPhone (Safari):** Seite öffnen → Teilen → „Zum Home-Bildschirm“.
- **Android (Chrome):** Seite öffnen → Menü → „App installieren“.

Einmal mit Internet öffnen, danach läuft alles offline. Vorgelesen wird mit den Stimmen des Geräts. Fehlen französische oder arabische Stimmen, lassen sie sich in den Einstellungen unter Bedienungshilfen → Gesprochene Inhalte laden.

## Änderungen ausrollen

Nach jeder Änderung in `sw.js` die Konstante `VERSION` hochzählen (`salam-marokko-v2`, …). Dann holen installierte Apps beim nächsten Start die neue Fassung.

## Fortschritt

Lernstand, Einstellungen und Favoriten werden im Browser des jeweiligen Geräts gespeichert (`localStorage`). Läuft die Seite als Artifact auf claude.ai, wird der Fortschritt zusätzlich im Claude-Konto gesichert und dort auch mit der Claude-Stimme vorgelesen.
