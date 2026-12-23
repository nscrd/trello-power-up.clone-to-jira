# Spezifikation: Trello-Power-Up "Zu Jira kopieren"

## Ziel
Ein Klick in einer Karte im privaten Trello legt über einen Webhook (Make) ein Ticket im Arbeits-Jira an. Nichts wird automatisch übertragen.

## Abgrenzung
- Trello wird nicht mit Make verbunden. Das Power-Up schickt nur beim Klick Daten an den Webhook.
- Die Jira-Zugangsdaten liegen nur in Make, nie im Power-Up.
- Webhook-Adresse und API-Key sind nicht im Code, sondern werden vom Nutzer im Power-Up eingetragen und als Trello-Secret gespeichert.
- Die eingebaute Trello-Funktion für Jira wird nicht verwendet.

## Ablauf
1. Nutzer öffnet eine Karte und klickt auf **Zu Jira kopieren**.
2. Das Power-Up prüft, ob an der Karte schon eine Jira-ID gespeichert ist. Wenn ja: Abbruch.
3. Es sendet die Kartendaten per `POST` an die eingestellte Webhook-Adresse, mit dem API-Key im Header `x-make-apikey`.
4. Make legt das Ticket an und antwortet mit Jira-ID und Link.
5. Das Power-Up speichert ID und Link an der Karte.
6. Die Karte zeigt das Badge **Kopiert zu Jira**.
7. Die Karte wird als erledigt abgehakt.

Schritte 5 bis 7 passieren nur, wenn eine gültige Jira-ID zurückkommt.

## Anforderungen

### Einstellungen
- Zwei Felder, vom Nutzer selbst im Power-Up einzutragen: Webhook-Adresse (URL) und API-Key.
- Beide Werte sind vertraulich: pro Nutzer mit `storeSecret` / `loadSecret` speichern (je ein eigener Schlüssel), nicht im Code und nicht in `shared`/`private`-Daten.
- Der API-Key wird nach dem Speichern nicht im Klartext wieder angezeigt.
- Fehlt die Adresse oder der API-Key: beim Klick zur Eingabe auffordern.

### Button und Doppelschutz
- Ist eine Jira-ID vorhanden, darf der Button nicht klickbar sein (ausblenden oder deaktivieren, je nachdem, was Trello unterstützt).
- Zusätzlich beim Klick erneut prüfen.
- Während eine Anfrage läuft, keinen zweiten Klick zulassen.

### Speichern und Anzeige
- Jira-ID und Jira-Link in eigenen Feldern in den Power-Up-Daten der Karte (`shared`).
- Jira-Link zusätzlich als Anhang an die Karte.
- Badge-Text: **Kopiert zu Jira** (Vorderseite und Detailansicht). Die ID steht nicht im Badge.

### Abhaken
- Karte auf erledigt setzen (`dueComplete = true`).
- Dafür ist voraussichtlich die Trello-REST-API mit einmaliger Autorisierung durch den Nutzer nötig.

## Schnittstelle zum Webhook

Methode: `POST`, `Content-Type: application/json`

Header:
```
x-make-apikey: <API-Key aus dem Secret>
```

Anfrage (Body):
```json
{
  "trello_id": "…",
  "title": "…",
  "body": "…"
}
```

Antwort bei Erfolg (HTTP 200):
```json
{ "issue_key": "ABC-123", "issue_id": "123456", "issue_url": "https://…/browse/ABC-123" }
```

`issue_url` ist optional (HTTPS). Ohne sie wird nur die ID gespeichert, kein Link und kein Anhang. Den Link baut Make, das Power-Up kennt die Jira-Adresse nicht.

## Fehlerfälle
- Fehlerstatus, Zeitüberschreitung oder Antwort ohne `issue_key`: Fehlermeldung zeigen, nichts speichern, kein Badge, nicht abhaken.
- Nach einer Zeitüberschreitung kann das Ticket trotzdem angelegt worden sein: Nutzer bitten, vor einem neuen Versuch in Jira nachzusehen.
- Speichern klappt, Abhaken nicht: ID behalten, Button bleibt gesperrt, Fehler melden.

## Einrichtung in Make (keine Programmierung)
1. Custom Webhook als Auslöser, mit aktivierter API-Key-Authentifizierung (Header `x-make-apikey`; Key in Make anlegen und im Power-Up eintragen).
2. Jira-Modul, das das Ticket anlegt. Projekt und Tickettyp dort fest einstellen.
3. Webhook-Response mit dem JSON oben, inklusive Header `Access-Control-Allow-Origin`. Da der Aufruf den eigenen Header `x-make-apikey` enthält, löst der Browser einen CORS-Preflight (`OPTIONS`) aus; die Antwort muss `Access-Control-Allow-Headers: x-make-apikey, content-type` und `Access-Control-Allow-Methods: POST` enthalten.

## Technischer Rahmen
- Eigenes, privates Power-Up, nur auf dem eigenen Board aktiviert.
- Der gesamte JavaScript-Teil (Power-Up-Connector und Einstellungsseite) ist eine statische Seite, gehostet auf GitHub Pages (HTTPS). Der Connector-URL im Trello-Power-Up-Admin zeigt auf diese Seite.
- Vor der Umsetzung die aktuelle Trello-Power-Up-Dokumentation und das CORS-Verhalten des Webhooks prüfen, insbesondere ob der Preflight bei aktivierter API-Key-Authentifizierung in Make durchkommt (der Preflight sendet den Key nicht mit).

## Abnahme
- [ ] Ein Klick erzeugt genau ein Ticket.
- [ ] ID und Link sind an der Karte gespeichert.
- [ ] Badge "Kopiert zu Jira" ist sichtbar, Karte ist abgehakt.
- [ ] Bei vorhandener ID ist kein erneutes Kopieren möglich.
- [ ] Bei einem Fehler bleibt die Karte unverändert.