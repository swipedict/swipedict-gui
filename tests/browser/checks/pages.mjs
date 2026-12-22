/** Every page opens without an error; pasting an image on the word page works. */
import { sleep } from '../driver.mjs';

const PAGES = [
  '/profile', '/settings', '/dictionaries', '/topics/ms-de-ro', '/summary/ms-de-ro', '/explore/ms-de-ro/pos:verb', '/dictionary/ms-de-ro',
  '/lookup/ms-de-ro?q=haus', '/captures', '/srs-review/ms-de-ro', '/audio-review/ms-de-ro', '/listening-quiz/ms-de-ro',
  '/conversation/ms-de-ro', '/srs-progress/ms-de-ro/ms-de-ro-aber', '/about', '/setup', '/does-not-exist',
];
const paste = (page, kind) => page.run(kind => {
  const data = new DataTransfer();
  if (kind === 'image') data.items.add(new File([Uint8Array.fromBase64('R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7')], 'x.gif', { type: 'image/gif' }));
  else data.setData('text/plain', 'hallo');
  const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
  document.body.dispatchEvent(event);
  return event.defaultPrevented;
}, kind);

export default async function (page, check) {
  for (const path of PAGES) {
    const errors = page.errors.length;
    await page.go(path);
    check(path, [(await page.text()).length > 60, page.errors.slice(errors)], [true, []]);
  }
  await page.go('/detail/ms-de-ro/ms-de-ro-aber');
  check('pasted text is left alone', await paste(page, 'text'), false);
  check('a pasted image is taken', await paste(page, 'image'), true);
  await sleep(600);
  check('and opens the editor', await page.run(() => !!document.querySelector('[class*="cropper"]')));
}
