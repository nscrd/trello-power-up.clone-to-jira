/* global TrelloPowerUp */
const CFG = window.POWERUP_CONFIG;
const BADGE_TEXT = 'Kopiert zu Jira';
const TIMEOUT_MS = 30000;
const ICON = new URL('./img/jira.svg', window.location.href).href;
const KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;

// Sperre gegen Doppelklick während eine Anfrage läuft
let running = false;

class UserError extends Error {}

const getJiraKey = (t) => t.get('card', 'shared', 'jiraKey');

function openSettings(t) {
  return t.popup({ title: 'Einstellungen', url: './settings.html', height: 380 });
}

function fail(t, message, duration = 15) {
  return t.alert({ message, duration, display: 'error' });
}

async function postToWebhook(url, apiKey, payload) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-make-apikey': apiKey },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (e) {
    const timeout = e.name === 'AbortError';
    throw new UserError(
      (timeout ? 'Zeitüberschreitung. ' : 'Keine Antwort vom Webhook (Netzwerk- oder CORS-Fehler). ') +
        'Das Ticket kann trotzdem angelegt worden sein: Bitte zuerst in Jira nachsehen, bevor du es erneut versuchst. Die Karte wurde nicht verändert.'
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw new UserError(`Webhook antwortet mit Fehler (HTTP ${res.status}). Es wurde nichts gespeichert.`);
  }
  let data;
  try {
    data = await res.json();
  } catch (e) {
    data = null;
  }
  const key = data && typeof data.issue_key === 'string' ? data.issue_key.trim() : '';
  if (!KEY_PATTERN.test(key)) {
    throw new UserError(
      'Antwort ohne gültigen issue_key. Es wurde nichts gespeichert. Bitte in Jira nachsehen, ob ein Ticket angelegt wurde.'
    );
  }
  const link = data.issue_url && /^https:\/\//i.test(data.issue_url) ? data.issue_url : null;
  return { key, link };
}

async function markDone(cardId, token) {
  const qs = new URLSearchParams({ dueComplete: 'true', key: CFG.appKey, token });
  const res = await fetch(`https://api.trello.com/1/cards/${cardId}?${qs}`, { method: 'PUT' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

async function copyToJira(t) {
  if (running) {
    return t.alert({ message: 'Die Anfrage läuft noch. Bitte warten.', duration: 5 });
  }
  running = true;
  try {
    // Erneute Prüfung beim Klick
    if (await getJiraKey(t)) {
      return t.alert({ message: 'Diese Karte wurde bereits zu Jira kopiert.', duration: 5 });
    }

    const [url, apiKey] = await Promise.all([t.loadSecret('webhookUrl'), t.loadSecret('apiKey')]);
    if (!url || !apiKey) {
      await t.alert({ message: 'Bitte zuerst Webhook-Adresse und API-Key eintragen.', duration: 8 });
      return openSettings(t);
    }

    // REST-Autorisierung vor dem Anlegen prüfen, damit das Abhaken später nicht scheitert
    const rest = t.getRestApi();
    if (!(await rest.isAuthorized())) {
      await t.alert({ message: 'Bitte zuerst Trello autorisieren (für das Abhaken).', duration: 8 });
      return openSettings(t);
    }
    const token = await rest.getToken();

    const card = await t.card('id', 'name', 'desc');
    await t.alert({ message: 'Ticket wird angelegt …', duration: 30, display: 'info' });

    const { key, link } = await postToWebhook(url, apiKey, {
      trello_id: card.id,
      title: card.name,
      body: card.desc || '',
    });

    // Ab hier existiert das Ticket
    try {
      await t.set('card', 'shared', { jiraKey: key, jiraUrl: link || '' });
    } catch (e) {
      t.hideAlert();
      return fail(t, `Ticket ${key} wurde angelegt, konnte aber nicht an der Karte gespeichert werden. Bitte nicht erneut kopieren.`);
    }
    if (link) {
      try {
        await t.attach({ url: link, name: `Jira ${key}` });
      } catch (e) {
        console.warn('Anhang fehlgeschlagen', e);
      }
    }
    try {
      await markDone(card.id, token);
    } catch (e) {
      t.hideAlert();
      return fail(t, `Ticket ${key} wurde angelegt und gespeichert, aber die Karte konnte nicht abgehakt werden (${e.message}). Bitte manuell abhaken.`);
    }
    t.hideAlert();
    return t.alert({ message: `Ticket ${key} angelegt.`, duration: 6, display: 'success' });
  } catch (e) {
    t.hideAlert();
    if (e instanceof UserError) return fail(t, e.message);
    console.error(e);
    return fail(t, `Unerwarteter Fehler: ${e.message || e}`);
  } finally {
    running = false;
  }
}

async function badge(t, detail) {
  const key = await getJiraKey(t);
  if (!key) return [];
  const b = { text: BADGE_TEXT, color: 'green' };
  if (detail) {
    b.title = 'Jira';
    const url = await t.get('card', 'shared', 'jiraUrl');
    if (url) b.url = url;
  }
  return [b];
}

TrelloPowerUp.initialize(
  {
    // Ist eine Jira-ID vorhanden, wird der Button gar nicht angeboten
    'card-buttons': async (t) => {
      if (await getJiraKey(t)) return [];
      return [{ icon: ICON, text: 'Zu Jira kopieren', callback: copyToJira }];
    },
    'card-badges': (t) => badge(t, false),
    'card-detail-badges': (t) => badge(t, true),
    'show-settings': openSettings,
    'authorization-status': (t) => t.getRestApi().isAuthorized().then((authorized) => ({ authorized })),
    'show-authorization': openSettings,
  },
  { appKey: CFG.appKey, appName: CFG.appName }
);
