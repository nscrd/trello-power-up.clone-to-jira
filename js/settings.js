/* global TrelloPowerUp */
const CFG = window.POWERUP_CONFIG;
const t = TrelloPowerUp.iframe({ appKey: CFG.appKey, appName: CFG.appName });

const $ = (id) => document.getElementById(id);
let hasKey = false;

async function refreshAuth() {
  const ok = await t.getRestApi().isAuthorized();
  $('authStatus').textContent = ok ? 'Autorisiert.' : 'Noch nicht autorisiert.';
  $('authorize').hidden = ok;
  t.sizeTo('#content');
}

t.render(async () => {
  const [url, key] = await Promise.all([t.loadSecret('webhookUrl'), t.loadSecret('apiKey')]);
  $('webhookUrl').value = url || '';
  hasKey = !!key;
  $('apiKey').placeholder = hasKey ? 'Gespeichert – leer lassen zum Behalten' : '';
  await refreshAuth();
});

$('save').addEventListener('click', async () => {
  const url = $('webhookUrl').value.trim();
  const key = $('apiKey').value.trim();
  const status = $('saveStatus');
  if (!/^https:\/\//i.test(url)) {
    status.textContent = 'Die Adresse muss mit https:// beginnen.';
    return;
  }
  if (!key && !hasKey) {
    status.textContent = 'Bitte API-Key eintragen.';
    return;
  }
  try {
    await t.storeSecret('webhookUrl', url);
    if (key) await t.storeSecret('apiKey', key);
    hasKey = true;
    $('apiKey').value = '';
    $('apiKey').placeholder = 'Gespeichert – leer lassen zum Behalten';
    status.textContent = 'Gespeichert.';
  } catch (e) {
    status.textContent = `Fehler beim Speichern: ${e.message || e}`;
  }
});

$('authorize').addEventListener('click', async () => {
  try {
    await t.getRestApi().authorize({ scope: 'read,write', expiration: 'never' });
  } catch (e) {
    $('authStatus').textContent = 'Autorisierung abgebrochen oder fehlgeschlagen.';
    return;
  }
  await refreshAuth();
});
