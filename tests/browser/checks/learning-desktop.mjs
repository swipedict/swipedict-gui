/** Learning, review, listening mode and quiz with an 8BitDo Micro on a desktop (raw button numbers). */
export const options = { width: 1100, android: false };

export default async function (page, check) {
  const number = async pattern => Number((await page.text()).match(pattern)?.[1]);
  const newWords = () => number(/(\d+) neue W/);

  await page.go('/explore/ms-de-ro/level:a1');
  await page.connectPad();
  const before = await newWords();
  await page.press('down');
  const first = await page.highlighted();
  await page.press('down');
  check('d-pad down moves on', first !== await page.highlighted());
  await page.press('up');
  check('d-pad up moves back', await page.highlighted(), first);
  for (let i = 0; i < 6; i++) await page.press('a', { settle: 600 });
  check('A keeps one word per press', before - await newWords(), 6);
  await page.press('a', { ms: 900, settle: 600 });
  check('holding A keeps only one', before - await newWords(), 7);
  await page.press('b', { settle: 600 });
  check('B ignores a word', before - await newWords(), 8);

  await page.go('/srs-review/ms-de-ro');
  await page.connectPad();
  const left = () => number(/(\d+) verbleibend/);
  check('the kept words are due', await left(), 7);
  await page.press('down');
  await page.press('y', { settle: 600 });
  check('Y first only reveals', await left(), 7);
  await page.press('y', { settle: 600 });
  await page.press('b', { settle: 600 });
  await page.press('b', { settle: 600 });
  const grades = await page.run(async () => (await (await import('/src/services/db.ts')).db.reviewLog.orderBy('[wordId+reviewedAt]').toArray()).sort((a, b) => a.reviewedAt - b.reviewedAt).map(({ grade }) => grade));
  check('then Y is "again" and B is "good"; both new words come back later', [grades, await left()], [[1, 3], 7]);

  await page.go('/audio-review/ms-de-ro');
  check('the forgotten word is in the listening mode', /1 von \d/.test(await page.text()));

  await page.go('/listening-quiz/ms-de-ro');
  await page.connectPad();
  const question = () => number(/Frage (\d+)/);
  await page.press('x', { settle: 500 });
  check('quiz: a letter answers and waits', await question(), 1);
  await page.press('a', { settle: 700 });
  check('quiz: A goes on', await question(), 2);
  await page.press('down', { settle: 500 });
  await page.press('a', { settle: 700 });
  check('quiz: down gives up, A goes on', await question(), 3);
}
