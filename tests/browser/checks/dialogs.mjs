/** Every dialog closes the same ways and gives the focus back to where it was. */
export const options = { width: 900, android: false };

const DIALOGS = [
  ['/dictionary/ms-de-ro', 'Tastenkürzel', page => page.key('?')],
  ['/dictionary/ms-de-ro', 'Wörterbuch filtern', page => page.key('f')],
  ['/dictionary/ms-de-ro', 'Neues Wort', page => page.run(() => document.querySelector('[aria-label="Wort vorschlagen"]').click())],
  ['/detail/ms-de-ro/ms-de-ro-aber', 'Korrektur', page => page.clickText('Korrektur')],
  ['/detail/ms-de-ro/ms-de-ro-aber', 'Bild', page => page.run(() => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.fromBase64('R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7')], 'x.gif', { type: 'image/gif' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  })],
  ['/topics/ms-de-ro', 'Problemwörter', page => page.clickText('Problemwörter')],
  ['/topics/ms-de-ro', 'Schwierige Wörter', page => page.clickText('Schwierige Wörter üben')],
];

export default async function (page, check) {
  const title = () => page.run(() => {
    const dialog = document.querySelector('[role="dialog"]:not(.dialog-leave-active)');
    return dialog && document.getElementById(dialog.getAttribute('aria-labelledby')).innerText;
  });
  const wordId = 'ms-de-ro-aber';
  await page.run(async wordId => {
    const { db } = await import('/src/services/db.ts');
    await db.srsData.put({ dictionaryPath: 'ms-de-ro', wordId, nextReviewDate: 0, interval: 1, easeFactor: 1.5, lapses: 9, isLeech: true, state: 'lapsed', learningStep: 0, lastReviewDate: 1 });
  }, wordId);

  for (const [path, name, open] of DIALOGS) {
    await page.open('/about');
    await page.open(path);
    const before = await page.run(() => {
      const button = document.querySelector('.app-main-content button, .app-main-content a');
      button.focus();
      return button.innerText;
    });
    const focus = () => page.run(() => [document.activeElement.innerText, !!document.activeElement.closest('[role="dialog"]')]);
    const results = [];
    for (const close of [
      () => page.key('Escape'),
      () => page.run(() => document.querySelector('[role="dialog"]').click()),
      () => page.run(() => document.querySelector('[role="dialog"] button[aria-label="Schließen"]').click()),
      async () => { await page.connectPad(); await page.press('l'); await page.disconnectPad(); },
    ]) {
      await open(page);
      await page.until(() => document.querySelector('[role="dialog"]'), name);
      const shown = await title();
      const inside = (await focus())[1];
      await close();
      results.push(shown?.includes(name) && inside && await title() === null && (await focus())[0] === before && await page.path() === path);
    }
    check(`${name}: Escape, a tap beside it, its button, L`, results, [true, true, true, true]);
  }
}
