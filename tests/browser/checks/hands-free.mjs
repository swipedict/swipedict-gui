import { sleep } from '../driver.mjs';

/** The phone in the pocket: with a gamepad, review and hard words are done by ear, screen kept on. */
export default async function (page, check) {
  /** Notes what is said: the language and what for; and whether the screen is held on. */
  const listen = () => page.run(() => {
    window.__said = [];
    window.__locks = 0;
    const log = console.log;
    console.log = (...args) => {
      const [, id, language, context] = /^\[AudioPlayer - headword-(.+)-(de|ro)-(srs-question|srs-answer|practice)\] playAudio called/.exec(String(args[0])) ?? [];
      if (id) window.__said.push(`${language} ${context}`), window.__lastWord = id;
      log(...args);
    };
    SpeechSynthesis.prototype.speak = utterance => { window.__said.push(utterance.text); setTimeout(() => utterance.onend?.({ utterance }), 30); };
    navigator.wakeLock.request = async () => {
      window.__locks++;
      const lock = { released: false, release: async () => { if (!lock.released) { lock.released = true; window.__locks--; } } };
      return lock;
    };
  });
  const said = () => page.run(() => window.__said.splice(0));
  const locks = () => page.run(() => window.__locks);
  const left = async () => Number((await page.text()).match(/(\d+) verbleibend/)?.[1] ?? 0);

  await page.go('/explore/ms-de-ro/level:a1');
  await listen();
  await page.connectPad();
  await page.press('down');
  for (let i = 0; i < 3; i++) await page.press('a', { settle: 600 });
  await said();

  // --- The review ---
  await page.open('/srs-review/ms-de-ro');
  check('the first card is asked in German', await said(), ['de srs-question']);
  check('the screen stays on', await locks(), 1);
  const first = await page.highlighted();
  await page.press('select');
  check('Select asks again', [await said(), await page.highlighted()], [['de srs-question'], first]);
  await page.press('b', { settle: 700 });
  check('revealed: the answer in Romanian', await said(), ['ro srs-answer']);
  await page.press('select');
  check('Select says the answer again', await said(), ['ro srs-answer']);
  await page.press('b', { settle: 900 });
  check('rated: the next card is asked', [await said(), await page.highlighted() !== first], [['de srs-question'], true]);
  check('a new word comes back before the session ends', await left(), 3);
  await page.press('right', { settle: 500 });
  check('choosing another card asks that one', await said(), ['de srs-question']);
  await page.press('left', { settle: 500 });
  await said();

  await page.pressUntilPath('r', '/detail');
  await page.disconnectPad();
  await page.connectPad();
  check('nothing is asked while the details cover it, and the screen may go off', [await said(), await locks()], [[], 0]);
  await page.pressUntilPath('l', '/srs-review');
  check('back again: asked again', [await said(), await locks()], [['de srs-question'], 1]);

  for (let i = 0; i < 12 && await left(); i++) await page.press('b', { settle: 700 });
  const end = await said();
  check('recalled twice, every word is done', await left(), 0);
  check('and the end is said', end.at(-1).startsWith('Alle Karten'));
  check('question and answer took turns', end.slice(0, -1).every((line, i) => line === (i % 2 ? 'de srs-question' : 'ro srs-answer')));
  check('and how to hear the words again, so the screen stays on', [end.at(-1).endsWith('Mit A hörst du sie noch einmal.'), await locks()], [true, 1]);
  check('every answer is kept', await page.run(async () => (await (await import('/src/services/db.ts')).db.reviewLog.toArray()).map(({ grade }) => grade)), Array(6).fill(3));

  // --- The other way round ---
  await page.run(async () => {
    const { db } = await import('/src/services/db.ts');
    await db.srsData.toCollection().modify(card => { Object.assign(card, { state: 'lapsed', nextReviewDate: Date.now() - 1000, lapses: 1 }); });
    const { useSettingsStore } = await import('/src/stores/settingsStore.ts');
    useSettingsStore().setSrsQuestionSide('target');
  });
  await page.open('/topics/ms-de-ro');
  await page.open('/srs-review/ms-de-ro');
  check('asked in Romanian if so chosen', await said(), ['ro srs-question']);
  await page.press('a', { settle: 700 });
  check('then the answer is German', await said(), ['de srs-answer']);
  await page.press('r2');
  check('R2 is the Romanian word', await said(), ['ro srs-answer']);
  await page.run(async () => (await import('/src/stores/settingsStore.ts')).useSettingsStore().setSrsQuestionSide('source'));

  // --- Hard words ---
  const progress = async () => page.run(() => document.querySelector('[role="dialog"] p.font-mono')?.innerText.split('\n')[0].match(/\d+ von \d+/)?.[0]);
  const buttons = () => page.run(() => [...document.querySelectorAll('[role="dialog"] button')].map(button => button.innerText.trim().replace(/\s+/g, ' ')).filter(Boolean));
  await page.open('/topics/ms-de-ro');
  await page.clickText('Schwierige Wörter üben');
  await page.until(() => document.querySelector('[role="dialog"] p.font-mono'), 'the first hard word');
  await sleep(1500); // until it has been said
  await page.press('select', { settle: 500 });
  check('hard words: asked in German; Select repeats and does not close', [await said(), await progress()], [['de practice', 'de practice'], '1 von 3']);
  check('the buttons show how', await buttons(), ['L', 'Nochmal hören −', 'Antwort zeigen A', 'Taschenmodus + halten']);
  check('the screen stays on there, too', await locks(), 1);
  await page.press('y', { settle: 400 });
  check('any letter reveals', [await said(), await buttons()], [['ro practice'], ['L', 'Nochmal hören −', 'Nochmal Y', 'Schwer X', 'Gut B', 'Leicht A', 'Taschenmodus + halten']]);
  await page.press('y', { settle: 500 });
  check('a word not known comes back at the end', [await progress(), await said()], ['2 von 4', ['de practice']]);
  await page.press('start');
  await page.press('b');
  check('in the button help on top the buttons do nothing', await progress(), '2 von 4');
  await page.press('l');
  for (let i = 0; i < 6; i++) await page.press('b', { settle: 400 });
  const dialogEnd = await said();
  check('the end is said', dialogEnd.at(-1), 'Sitzung abgeschlossen');
  check('counting words, not questions', (await page.run(() => document.querySelector('[role="dialog"]').innerText)).includes('3 Wörter'));
  await page.press('a', { settle: 500 });
  check('A closes it', [await page.run(() => !!document.querySelector('[role="dialog"]')), await page.path()], [false, '/topics/ms-de-ro']);
  check('and the screen may go off', await locks(), 0);

  // --- Without a gamepad ---
  await page.disconnectPad();
  await page.run(async () => { const { db } = await import('/src/services/db.ts'); await db.srsData.toCollection().modify(card => { card.state = 'lapsed'; card.nextReviewDate = Date.now() - 1000; }); });
  await page.open('/srs-review/ms-de-ro');
  check('someone who taps is not talked to', [await said(), await locks()], [[], 0]);
  await page.open('/topics/ms-de-ro');
  await page.clickText('Schwierige Wörter üben');
  await page.until(() => document.querySelector('[role="dialog"] p.font-mono'), 'the first hard word');
  check('nor in the dialog, which shows no keys', [await said(), await buttons()], [[], ['Nochmal hören', 'Antwort zeigen']]);
  await page.key('Enter');
  await page.key('2');
  check('it works by keyboard', [await said(), await progress()], [['ro practice'], '2 von 4']);
  await page.key('Escape', { settle: 500 });
  check('Escape closes it', await page.run(() => !!document.querySelector('[role="dialog"]')), false);
}
