# Zu Jira kopieren – Trello-Power-Up

Ein Klick auf einer Trello-Karte legt über einen Make-Webhook ein Jira-Ticket an. Danach zeigt die Karte das Badge **Kopiert zu Jira** und wird abgehakt. Die genaue Spezifikation steht in [claude.md](claude.md).

```
Trello-Karte ──Klick──▶ Power-Up (GitHub Pages) ──POST + x-make-apikey──▶ Make ──▶ Jira
```

Webhook-Adresse und API-Key liegen nur als Trello-Secret bei dir, nicht im Code.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html`, `js/connector.js` | Connector: Button, Badges, Kopier-Logik |
| `settings.html`, `js/settings.js` | Einstellungen (Webhook, Key, Trello-Autorisierung) |
| `js/config.js` | Einzige Stelle im Code, die du anpasst (`appKey`) |
| `img/jira.svg` | Button-Icon |

## 1. GitHub Pages einrichten

1. Neues Repo auf GitHub anlegen (bei GitHub Free muss es öffentlich sein) und diesen Ordner pushen.
2. Repo → **Settings → Pages** → Source: *Deploy from a branch*, Branch `main`, Ordner `/ (root)`.
3. Nach ein bis zwei Minuten ist die Seite erreichbar unter `https://<user>.github.io/<repo>/`. Prüfen: `…/index.html` muss sich öffnen lassen.

## 2. Make-Szenario

1. **Custom Webhook** als Auslöser. Beim Webhook **API-Key-Authentifizierung** aktivieren (Header `x-make-apikey`). Den Key legst du in Make im Keychain an und notierst ihn.
2. Jira-Modul **Create an Issue**. Projekt und Tickettyp fest einstellen. Zuordnung: `title` → Summary, `body` → Description. `trello_id` kannst du z. B. in die Beschreibung schreiben.
3. **Webhook Response**:
   - Status `200`, Body:
     ```json
     { "issue_key": "{{Key}}", "issue_id": "{{ID}}", "issue_url": "https://DEINE-FIRMA.atlassian.net/browse/{{Key}}" }
     ```
   - Header `Content-Type: application/json`.
   - Header für CORS, sonst blockiert der Browser die Antwort:
     - `Access-Control-Allow-Origin: https://<user>.github.io`
     - `Access-Control-Allow-Headers: x-make-apikey, content-type`
     - `Access-Control-Allow-Methods: POST, OPTIONS`
4. Szenario aktivieren.

> **Preflight:** Wegen des eigenen Headers `x-make-apikey` schickt der Browser vorher eine `OPTIONS`-Anfrage, die den Key nicht enthält. Ob Make die bei aktivierter Key-Authentifizierung durchlässt, muss getestet werden (siehe Fehlersuche). Klappt es nicht, im Szenario einen Router-Zweig für `OPTIONS` mit eigener Webhook-Response bauen oder die Key-Prüfung in Make als Filter statt im Webhook-Setting umsetzen.

## 3. Power-Up in Trello anlegen

1. Öffne <https://trello.com/power-ups/admin> und klicke **Neues Power-Up erstellen** (ggf. zuerst einen Workspace wählen; das Power-Up gehört zu dem Workspace, in dem dein Board liegt).
2. Felder:
   - **Name:** Zu Jira kopieren
   - **Workspace:** dein privater Workspace
   - **Iframe-Connector-URL:** `https://<user>.github.io/<repo>/index.html`
   - Kontaktdaten nach Belieben.
3. Nach dem Anlegen im Power-Up: Reiter **Fähigkeiten** (Capabilities) aktivieren: *Card Buttons*, *Card Badges*, *Card Detail Badges*, *Show Settings*, *Authorization Status*, *Show Authorization*, *Attachment* (für den Link-Anhang).
4. Reiter **API-Schlüssel** → **Neuen API-Schlüssel generieren**:
   - Den angezeigten **API-Schlüssel** kopieren und in [js/config.js](js/config.js) als `appKey` eintragen (der Schlüssel ist öffentlich, das Secret brauchst du nicht).
   - Bei **Erlaubte Ursprünge** `https://<user>.github.io` eintragen. Ohne das schlägt die Trello-Autorisierung fehl.
5. `config.js` committen und pushen, kurz auf GitHub Pages warten.

## 4. Auf dem Board aktivieren

1. Board öffnen → **Power-Ups** → **Benutzerdefiniert** (Custom) → bei „Zu Jira kopieren“ **Hinzufügen**.
2. Auf dem Board: Power-Ups → „Zu Jira kopieren“ → **Einstellungen**:
   - Webhook-Adresse (Make) und API-Key eintragen → **Speichern**.
   - **Mit Trello verbinden** klicken und die Freigabe erteilen (Lesen/Schreiben). Das wird nur zum Abhaken der Karte gebraucht.

Beides wird pro Trello-Nutzer als Secret gespeichert. Jeder weitere Nutzer des Boards trägt es für sich selbst ein.

## Benutzung

Karte öffnen → **Zu Jira kopieren**. Bei Erfolg:

- Jira-ID und Link sind in den Power-Up-Daten der Karte gespeichert, der Link zusätzlich als Anhang.
- Das Badge **Kopiert zu Jira** erscheint auf Vorderseite und Detailansicht.
- Der Button verschwindet, ein zweites Kopieren ist nicht möglich.
- Die Karte wird abgehakt (`dueComplete`). Trello zeigt den Haken meist nur an, wenn die Karte ein Fälligkeitsdatum hat. Bitte mit deinem Board testen.

Bei einem Fehler bleibt die Karte unverändert. Nach einer Zeitüberschreitung oder einem Netzwerkfehler **zuerst in Jira nachsehen**, ob das Ticket trotzdem angelegt wurde.

## Fehlersuche

- **Button fehlt:** Power-Up nicht auf dem Board aktiviert, Capability *Card Buttons* fehlt, oder die Karte hat schon eine Jira-ID.
- **„Netzwerk- oder CORS-Fehler“:** Browser-Konsole öffnen (F12, Tab Netzwerk). Schlägt die `OPTIONS`-Anfrage fehl (401/403), siehe Hinweis zum Preflight oben. Fehlen CORS-Header in der Antwort, die Make-Response ergänzen. Das Ticket wurde in diesem Fall womöglich trotzdem angelegt.
- **HTTP 401/403:** API-Key in den Einstellungen falsch.
- **Autorisierung scheitert:** Erlaubten Ursprung `https://<user>.github.io` im Power-Up-Admin prüfen.
- **Änderungen erscheinen nicht:** GitHub Pages braucht etwas Zeit; Trello-Seite hart neu laden (Cmd/Strg + Shift + R).
- **Ticket und Speicherung ok, aber nicht abgehakt:** Die ID bleibt erhalten, der Button bleibt gesperrt. Karte manuell abhaken.

## Hinweis

Die Details der Trello-Client-Bibliothek (u. a. `getRestApi`, Capability-Namen) und das Make-Verhalten beim Preflight wurden hier nicht live gegen Trello und Make getestet. Der erste Durchlauf sollte mit einer Test-Karte stattfinden.
