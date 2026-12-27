/** Shoulder buttons go into the details and back from every learning page; four buttons rate. */
import { sleep } from '../driver.mjs';

export default async function (page, check) {
  const number = async pattern => Number((await page.text()).match(pattern)?.[1]);
  const left = () => number(/(\d+) verbleibend/);
  const ratings = () => page.run(() => [...document.querySelectorAll('[data-rating]')].map(button => button.innerText.replace(/\s+/g, ' ')));

  await page.go('/explore/ms-de-ro/level:a1');
  await page.connectPad();
  await page.press('down');
  for (let i = 0; i < 4; i++) await page.press('a', { settle: 600 });

  await page.open('/srs-review/ms-de-ro');
  check('the kept words are due', await left(), 4);
  await page.press('x', { settle: 900 });
  check('X first only reveals', await left(), 4);
  check('every rating shows its button', await ratings(), ['Nochmal Y', 'Schwer X', 'Gut B', 'Leicht A']);
  const card = await page.highlighted();
  check('R opens the details', (await page.pressUntilPath('r', '/detail')).startsWith('/detail/ms-de-ro/'));
  check('L returns to the review', await page.pressUntilPath('l', '/srs-review'), '/srs-review/ms-de-ro');
  check('with the card still revealed', [await page.highlighted(), (await ratings()).length], [card, 4]);
  await page.press('select');
  check('select stays on the card', [await page.highlighted(), await left()], [card, 4]);
  await page.press('a', { settle: 600 });
  check('A, on the right, rates "easy"', await left(), 3);
  await page.press('x', { settle: 900 });
  check('X first only reveals', [await left(), await page.path()], [3, '/srs-review/ms-de-ro']);
  await page.press('x', { settle: 600 });
  check('X rates "hard": a new word comes back in this session', await left(), 3);
  for (let i = 0; i < 2; i++) {
    await page.press('y', { settle: 900 });
    await page.press('a', { settle: 900 });
  }
  check('A on the others: that one is left', await left(), 1);

  await page.open('/explore/ms-de-ro/level:a1');
  for (let i = 0; i < 2; i++) await page.press('a', { settle: 600 });
  await page.open('/srs-review/ms-de-ro');
  check('the next review has the words kept since', await left(), 2);

  await page.open('/audio-review/ms-de-ro');
  await page.run(() => { window.__played = 0; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__played++; return play.call(this); }; });
  await page.press('a', { settle: 700 });
  const word = await page.run(() => document.querySelector('.text-4xl').innerText);
  check('listening mode: R opens the details', (await page.pressUntilPath('r', '/detail')).startsWith('/detail/ms-de-ro/'));
  check('of the word being read', (await page.text()).includes(word));
  const played = await page.run(() => window.__played);
  await sleep(1500);
  check('it is silent meanwhile', await page.run(() => window.__played), played);
  check('L returns to it', await page.pressUntilPath('l', '/audio-review'), '/audio-review/ms-de-ro');
  check('and it reads on', [await page.run(() => document.querySelector('.text-4xl').innerText), await page.run(() => window.__played) > played], [word, true]);

  await page.open('/listening-quiz/ms-de-ro');
  const question = () => number(/Frage (\d+)/);
  await page.press('down', { settle: 500 });
  await page.press('a', { settle: 700 });
  await page.press('down', { settle: 500 });
  const solution = await page.run(() => document.querySelector('.text-3xl').innerText);
  check('quiz: R opens the details', (await page.pressUntilPath('r', '/detail')).startsWith('/detail/ms-de-ro/'));
  check('of the word asked for', (await page.text()).includes(solution));
  await page.press('a'); // must not reach the waiting quiz
  await page.pressUntilPath('l', '/listening-quiz');
  check('quiz: L returns to the same answer', [await question(), await page.run(() => document.querySelector('.text-3xl')?.innerText)], [2, solution]);
  await page.press('a', { settle: 700 });
  check('and A goes on', await question(), 3);

  await page.open('/dictionary/ms-de-ro');
  await page.press('down');
  const detail = await page.pressUntilPath('r', '/detail');
  await page.open('/search/casa');
  await page.run(() => { document.querySelector('iframe').contentWindow.location.href = '/site.webmanifest'; });
  await sleep(500);
  check('web search: L leaves it, even after links inside it', await page.pressUntilPath('l', '/detail'), detail);
  await page.open('/search/casa');
  await page.clickText('Zurück');
  check('so does the button on the page', await page.until(to => location.pathname === to, 'the details', detail).catch(error => error.message));
  check('and L does not lead there again', await page.pressUntilPath('l', '/dictionary'), '/dictionary/ms-de-ro');

  const withoutSymbol = [];
  for (const to of ['/explore/ms-de-ro/level:a1', '/srs-review/ms-de-ro', '/audio-review/ms-de-ro', '/listening-quiz/ms-de-ro', '/summary/ms-de-ro', '/detail/ms-de-ro/ms-de-ro-aber', '/search/casa', '/about']) {
    await page.open(to);
    if (!await page.run(() => [...document.querySelectorAll('.app-main-content a, .app-main-content button')].some(el => el.checkVisibility() && /(^|\s)L$/.test(el.innerText.trim())))) withoutSymbol.push(to);
  }
  check('the way back shows its button everywhere', withoutSymbol, []);
}
