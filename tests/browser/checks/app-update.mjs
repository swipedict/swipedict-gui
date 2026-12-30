/** The welcome page tells of a new release of the app; one tap loads it and leaves the files kept for offline use alone. */
export default async function (page, check) {
  const NOTICE = 'App-Update verfügbar';
  const noticed = async () => (await page.text()).includes(NOTICE);
  /** The server as it answers from now on; without a version it cannot be reached. */
  const serve = version => page.run(version => {
    window.__fetch ??= window.fetch;
    window.fetch = (url, options) => !String(url).startsWith('/cicd.json') ? window.__fetch(url, options)
      : version ? Promise.resolve(new Response(JSON.stringify({ appVersion: version, appBuildDate: '2030-01-01_10:00:00' })))
        : Promise.reject(new TypeError('Failed to fetch'));
  }, version);
  const caches_ = () => page.run(async () => (await caches.keys()).sort());

  check('the running release is the current one', await noticed(), false);
  const running = await page.run(async () => (await (await fetch('/cicd.json?t=1')).json()).appVersion);
  check('its version is on the page', (await page.text()).includes(running));

  await serve('1.0.0-NEXT');
  await page.run(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await page.until(notice => document.body.innerText.includes(notice), 'the notice', NOTICE);
  check('a new release', (await page.text()).includes('Neue Version 1.0.0-NEXT'));
  check('the page still names the running one', [(await page.text()).includes(running), (await page.text()).includes('2030-01-01')], [true, false]);

  await page.run(async () => {
    await caches.open('workbox-precache-test');
    await caches.open('swipedict-audio-cache-v1');
    window.__sameProgram = true;
  });
  await serve(null);
  await page.clickText('Jetzt aktualisieren');
  await page.until(() => document.body.innerText.includes('Der Server ist gerade nicht erreichbar'), 'the message');
  check('no server: the app stays as it is', [await page.run(() => window.__sameProgram), (await caches_()).includes('workbox-precache-test')], [true, true]);

  await serve('1.0.0-NEXT');
  await page.clickText('Jetzt aktualisieren');
  await page.until(() => !window.__sameProgram && !!document.querySelector('.app-main-content')?.innerText.trim(), 'the reload');
  check('the program goes, the files kept offline stay', (await caches_()).filter(name => /precache|audio/.test(name)), ['swipedict-audio-cache-v1']);
  check('and the notice is gone', await noticed(), false);
}
