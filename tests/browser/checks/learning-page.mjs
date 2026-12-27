import { sleep } from '../driver.mjs';

/** One page for learning: the review first, then more exercises, new words and statistics. */
export default async function (page, check) {
  const headings = () => page.run(() => [...document.querySelectorAll('.app-main-content h2')].filter(el => el.checkVisibility()).map(el => el.innerText));
  const exercises = () => page.run(() => [...document.querySelectorAll('.app-main-content section .grid > *')].map(el => el.innerText.replace(/\s*\n\s*/g, ': ')));
  const review = () => page.run(() => document.querySelector('.app-main-content .rounded-2xl').innerText.replace(/\s*\n\s*/g, ' | '));
  const chosen = () => page.run(() => document.querySelector('[role="group"] [aria-pressed="true"]').innerText);

  await page.open('/topics/ms-de-ro');
  check('nothing kept yet: only new words', [(await review()).startsWith('Heute lernen | Noch keine Lernwörter'), await headings()], [true, ['Neue Wörter']]);

  await page.open('/explore/ms-de-ro/level:a1');
  await page.connectPad();
  for (let i = 0; i < 4; i++) await page.press('a', { settle: 600 });
  await page.disconnectPad();
  await page.open('/topics/ms-de-ro');
  check('the review comes first', await review(), 'Heute lernen | Jetzt dran, 3 davon neu | 3');
  check('then exercises, new words, statistics', await headings(), ['Weiter üben', 'Neue Wörter', 'Dein Stand']);
  check('no hard words yet', await exercises(), ['Hörmodus: Zuhören, auch unterwegs', 'Hör-Quiz: Hören, Bedeutung wählen', 'Sprechen üben: Gespräch mit der KI']);
  await page.go('/audio-review/ms-de-ro');
  check('nothing to listen to before the first answer', (await page.text()).includes('Noch nichts zum Vorlesen'));

  await page.go('/topics/ms-de-ro');
  await page.clickText('Heute lernen');
  await page.until(() => location.pathname === '/srs-review/ms-de-ro', 'the review');
  await sleep(1000);
  await page.key('Enter', { settle: 700 });
  await page.key('1', { settle: 900 });
  await page.open('/topics/ms-de-ro');
  check('a word not known is a hard one', (await exercises())[0], 'Schwierige Wörter üben: 1 Wort');
  await page.clickText('Schwierige Wörter üben');
  await page.until(() => document.querySelector('[role="dialog"] p.font-mono'), 'the hard word');
  await page.key('Enter');
  await page.key('4', { settle: 600 });
  check('the page counts anew while the dialog is open', [await page.run(() => !!document.querySelector('[role="dialog"]')), (await exercises())[0].startsWith('Hörmodus')], [true, true]);
  await page.key('Escape', { settle: 500 });
  await page.clickText('Statistik');
  await page.until(() => document.querySelectorAll('.app-main-content canvas').length === 2, 'the charts');
  check('its statistics', await page.run(() => [...document.querySelectorAll('dl > div')].map(el => el.innerText.replace(/\s*\n\s*/g, ' '))), ['Neu 2', 'Im Lernen 0', 'Gelernt (bis 21 Tage) 1', 'Gekonnt (ab 21 Tagen) 0']);
  await page.run(() => document.querySelector('canvas').scrollIntoView({ block: 'center' }));
  await sleep(1200);

  // --- The review leads on to the listening mode ---
  await page.open('/srs-review/ms-de-ro');
  for (let i = 0; i < 12 && /[1-9]\d* verbleibend/.test(await page.text()); i++) await page.key('Enter', { settle: 700 });
  await page.run(() => {
    window.__played = 0;
    HTMLMediaElement.prototype.play = async function () { window.__played++; setTimeout(() => this.dispatchEvent(new Event('ended')), 30); };
    SpeechSynthesis.prototype.speak = utterance => { window.__played++; setTimeout(() => utterance.onend?.({ utterance }), 30); };
  });
  await page.key('Enter', { settle: 1500 });
  check('Enter at the end reads the words of today at once', [await page.path(), await chosen(), await page.run(() => window.__played > 0)], ['/audio-review/ms-de-ro', 'Heute gelernt (3)', true]);
  check('hard ones: none left', await page.run(() => [...document.querySelectorAll('[role="group"] button')].find(el => el.innerText.startsWith('Schwierige')).disabled));
  await page.run(() => history.back());
  await sleep(900);
  check('back leads out, not to the finished review', await page.path(), '/topics/ms-de-ro');
  check('done for today', (await review()).startsWith('Heute lernen | Für heute geschafft!'));

  await page.go('/audio-review/ms-de-ro');
  check('opened like this it waits to be started, with words that exist', [await chosen(), await page.run(() => !!document.querySelector('button.bg-green-600'))], ['Heute gelernt (3)', true]);
  await page.run(async () => {
    const { db } = await import('/src/services/db.ts');
    await db.srsData.toCollection().modify(card => { card.lastReviewDate -= 3 * 86_400_000; });
    const card = await db.srsData.toCollection().first();
    await db.srsData.update(card.wordId, { state: 'lapsed', lapses: 3 });
  });
  await page.go('/audio-review/ms-de-ro');
  check('the hard ones first if there are any', await chosen(), 'Schwierige (1)');
  await page.clickText('Zuletzt gelernt (3)');
  await page.until(() => document.querySelector('.app-main-content').innerText.includes('1 von 3'), 'the other words');
  await page.go('/audio-review/ms-de-ro');
  check('the choice is remembered', await chosen(), 'Zuletzt gelernt (3)');
  await page.go('/summary/ms-de-ro');
  check('the address of the former summary leads here', await page.path(), '/topics/ms-de-ro');
}
