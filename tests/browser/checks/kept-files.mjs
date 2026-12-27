/** Files kept on the device: a changed one is loaded again and replaces the former version, which still helps offline. */
export default async function (page, check) {
  const details = 'swipedict-details-cache-v1';
  const audio = 'swipedict-audio-cache-v1';

  /** Keeps what an earlier visit left behind: the entry under the name it had then, with a sentence of its own. */
  const visitedBefore = id => page.run(async (id, name) => {
    const dictionary = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('dictionary');
    const { filename } = dictionary.getFilenameForWord(id);
    const url = `/api-proxy/dist/ms-de-ro/${filename}`;
    const detail = await (await fetch(url)).json();
    detail.examples = [{ sourceText: 'Alter Satz.', targetText: 'Propoziție veche.' }];
    await (await caches.open(name)).put(url.split('?')[0], new Response(JSON.stringify(detail)));
    return /\?h=[0-9a-f]{8}$/.test(filename);
  }, id, details);
  const kept = (name, part) => page.run(async (name, part) => (await (await caches.open(name)).keys()).map(({ url }) => url).filter(url => url.includes(part)).map(url => new URL(url).search.slice(0, 3)), name, part);
  const offline = off => page.run(off => {
    window.__fetch ??= window.fetch;
    window.fetch = off ? () => Promise.reject(new TypeError('Failed to fetch')) : window.__fetch;
  }, off);
  await page.run(() => {
    window.__played = [];
    HTMLMediaElement.prototype.play = async function () { window.__played.push((await (await window.__fetch(this.src)).blob()).size); };
    window.__fetch = window.fetch;
  });

  await page.open('/topics/ms-de-ro');
  check('the index names the version', await visitedBefore('ms-de-ro-dose'));
  await page.open('/detail/ms-de-ro/ms-de-ro-dose');
  check('the current entry is shown', [(await page.text()).includes('Alter Satz.'), (await page.text()).includes('Bohnen')], [false, true]);
  check('and kept instead of the former one', await kept(details, '/dose-'), ['?h=']);

  await visitedBefore('ms-de-ro-kiste-umzugskiste');
  await offline(true);
  await page.open('/detail/ms-de-ro/ms-de-ro-kiste-umzugskiste');
  check('offline: the former one', (await page.text()).includes('Alter Satz.'));

  const former = '/api-proxy/dist/media/ms-ro/audio/cutie-9e4e2f9b.opus?v=former';
  const size = await page.run(async (name, url) => { // another recording, so what is heard tells them apart
    const recording = await (await window.__fetch('/api-proxy/dist/media/ms-de-ro/audio/dose.opus')).blob();
    await (await caches.open(name)).put(url, new Response(recording));
    return recording.size;
  }, audio, former);
  /** P plays the Romanian word; how many bytes were heard. */
  const play = async () => {
    await page.run(() => { window.__played.length = 0; });
    await page.key('p');
    await page.until(() => window.__played.length > 0, 'the recording');
    return page.run(() => window.__played[0]);
  };
  check('offline: the former recording', await play(), size);
  check('after trying to load it', page.errors.splice(0).filter(error => !error.includes('Failed to fetch')), []);
  await offline(false);
  await page.open('/detail/ms-de-ro/ms-de-ro-dose');
  check('online: the current one', await play() !== size);
  await page.until(async name => (await (await caches.open(name)).keys()).filter(({ url }) => url.includes('/cutie-')).length === 1, 'one version', audio);
  check('kept instead of the former one', await kept(audio, '/cutie-'), ['?v=']);
}
