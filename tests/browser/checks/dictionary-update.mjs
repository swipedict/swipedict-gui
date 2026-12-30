/** The welcome page tells of a new version of the dictionary; one tap brings it, with the files kept for offline use. */
export default async function (page, check) {
  const details = 'swipedict-details-cache-v1';
  const NOTICE = 'Wörterbuch-Update verfügbar';
  const noticed = async () => (await page.text()).includes(NOTICE);
  /** The server as it answers from now on: a dictionary of six words with this content, released later than the own copy. */
  const serve = (contentHash, missing = '') => page.run((contentHash, missing) => {
    window.__fetch ??= window.fetch;
    window.fetch = async (url, options) => {
      if (missing && String(url).includes(missing)) return new Response('', { status: 500 });
      const response = await window.__fetch(url, options);
      const isList = String(url).includes('/dictionaries.json');
      if (!isList && !/ms-de-ro\/[^/]*index[^/]*\.json/.test(url)) return response;
      const content = await response.json();
      const about = isList ? content.dictionaries.find(({ path }) => path === 'ms-de-ro') : content.metadata;
      Object.assign(about, { contentHash, lastUpdate: about.lastUpdate + 1000 });
      if (!isList) content.entries = content.entries.slice(0, 6);
      return new Response(JSON.stringify(content), { headers: { 'Content-Type': 'application/json' } });
    };
  }, contentHash, missing);
  /** The app was in the background for a while. */
  const comeBack = async () => {
    await page.run(async () => {
      const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app');
      app.lastUpdateCheck = 0;
      document.dispatchEvent(new Event('visibilitychange'));
      while (app.lastUpdateCheck === 0 || app.isCheckingForUpdates) await new Promise(resolve => setTimeout(resolve, 20));
    });
  };
  const kept = () => page.run(async name => (await (await caches.open(name)).keys()).map(({ url }) => url.split('/ms-de-ro/')[1]).sort(), details);

  check('nothing new', await noticed(), false);
  await page.run(() => {
    const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app');
    app.availableDictionaries.find(({ path }) => path === 'ms-de-ro').contentHash = 'former';
  });
  await serve('former');
  await comeBack();
  check('released again without a change', await noticed(), false);

  await serve('current');
  await comeBack();
  check('a new version', await noticed());
  await page.open('/dictionaries');
  check('also on the page of the dictionaries', await noticed());
  await page.open('/welcome');

  const current = await page.run(async name => {
    const url = '/api-proxy/dist/ms-de-ro/';
    const dictionary = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('dictionary');
    await dictionary.loadDictionaryIndex('ms-de-ro');
    const files = dictionary.masterList.map(({ filename }) => filename).sort();
    const cache = await caches.open(name);
    await Promise.all(files.map(file => cache.put(url + file.replace(/-v\d+\.json.*/, '-v0.json?h=00000000'), new Response('{}'))));
    return files;
  }, details);
  check('six words are kept in their former version', (await kept()).filter(file => file.endsWith('-v0.json?h=00000000')).length, 6);

  await serve('current', current[0].split('?')[0]);
  await page.clickText('Jetzt aktualisieren');
  await page.until(() => document.body.innerText.includes('Einige Dateien fehlen noch'), 'the message');
  check('a file is missing: the update stays on offer', await noticed());

  await serve('current');
  await page.clickText('Jetzt aktualisieren');
  await page.until(notice => !document.querySelector('.app-main-content').innerText.includes(notice), 'the end of the update', NOTICE);
  check('the current files took their place', await kept(), current);
  check('recordings were not kept and are not loaded', await page.run(async () => (await (await caches.open('swipedict-audio-cache-v1')).keys()).length), 0);
  await comeBack();
  check('nothing new any more', await noticed(), false);
}
