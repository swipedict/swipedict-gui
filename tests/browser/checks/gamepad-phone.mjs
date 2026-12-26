import { sleep } from '../driver.mjs';

const dialogs = page => page.run(() => document.querySelectorAll('[role="dialog"]').length);
const hasIcon = page => page.run(() => !!document.querySelector('header button[aria-label*="8BitDo"]'));

export default async function (page, check) {
  check('no icon without a gamepad', await hasIcon(page), false);
  // As in a real browser: the pad shows up with its first button already held.
  await page.run(() => { window.__pad.connect('8BitDo Micro gamepad (Vendor: 2dc8 Product: 9020)', '', true); window.__pad.hold('a', true); });
  await sleep(300);
  await page.hold('a', false);
  check('icon once a button was pressed', await hasIcon(page));
  check('that press does nothing else', await page.path(), '/welcome');

  for (let i = 0; i < 10 && await page.highlighted() !== 'Lernen'; i++) await page.press('down');
  await page.press('right');
  check('left and right stay in the row', await page.highlighted(), 'Nachschlagen');
  await page.press('left');
  check('R goes into the highlighted link', await page.pressUntilPath('r', '/topics'), '/topics/ms-de-ro');
  for (let i = 0; i < 10 && !(await page.highlighted()).startsWith('Alle W'); i++) await page.press('down');
  check('A presses it too', await page.pressUntilPath('a', '/explore'), '/explore/ms-de-ro/all');

  for (let i = 0; i < 3; i++) await page.press('down');
  const card = await page.highlighted();
  check('a card is highlighted', card.length > 1);
  check('only that card shows the buttons', await page.run(() => [...document.querySelectorAll('.card-pad-hint')].filter(el => el.checkVisibility()).length), 3);
  check('R opens the details', (await page.pressUntilPath('r', '/detail')).startsWith('/detail/ms-de-ro/'));
  check('L returns to the list', await page.pressUntilPath('l', '/explore'), '/explore/ms-de-ro/all');
  check('with the same card highlighted', await page.highlighted(), card);
  check('L again: topics', await page.pressUntilPath('l', '/topics'), '/topics/ms-de-ro');
  check('L again: home', await page.pressUntilPath('l', '/welcome'), '/welcome');
  await page.press('l');
  check('L never leaves the app', await page.path(), '/welcome');

  await page.press('start');
  await page.press('r');
  check('in the button help the buttons do nothing', [await dialogs(page), await page.path()], [1, '/welcome']);
  await page.press('l');
  check('L closes the help', await dialogs(page), 0);

  await page.go('/detail/ms-de-ro/ms-de-ro-aber');
  await page.connectPad();
  for (const button of ['l', 'select']) {
    await page.clickText('Korrektur');
    await sleep(300);
    await page.press(button);
    check(`${button} closes a dialog and stays on the page`, [await dialogs(page), await page.path()], [0, '/detail/ms-de-ro/ms-de-ro-aber']);
  }
  await page.disconnectPad();
  check('icon goes with the gamepad', await hasIcon(page), false);
  await page.run(() => window.__pad.connect('8BitDo Micro gamepad (Vendor: 2dc8 Product: 9020)', '', true, true));
  check('a gamepad the browser does not announce is not seen at once', await hasIcon(page), false);
  await sleep(5500);
  check('but within five seconds', await hasIcon(page));
  check('and its buttons work', await page.pressUntilPath('l', '/welcome'), '/welcome');
}
