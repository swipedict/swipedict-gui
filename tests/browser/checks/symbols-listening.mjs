/** Buttons show what presses them, for whatever was used last; listening mode and quiz by gamepad. */
import { sleep } from '../driver.mjs';

const XBOX = ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'standard'];

export default async function (page, check) {
  const buttons = () => page.run(() => [...document.querySelectorAll('.grid-cols-3 button')].map(button => button.innerText.replace(/\s+/g, ' ').trim()));
  const visible = selector => page.run(selector => [...document.querySelectorAll(selector)].filter(el => el.checkVisibility()).length, selector);

  await page.open('/explore/ms-de-ro/level:a1');
  await page.connectPad();
  await page.press('a');
  check('A first highlights a card', [(await page.highlighted()).length > 1, await visible('.card-pad-hint')], [true, 3]);
  for (let i = 0; i < 6; i++) await page.press('a', { settle: 600 });
  await page.open('/srs-review/ms-de-ro');
  check('the review starts with a highlighted card that says how to reveal it', /Aufdecken\s+A/.test(await page.text()));
  for (let i = 0; i < 6; i++) await page.press('y', { settle: 700 }); // three words "again"

  // --- Listening mode ---
  await page.run(() => {
    window.__played = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { window.__played.push(this.src.split('/').pop()); return play.call(this); };
  });
  const lastPlayed = () => page.run(() => window.__played.at(-1) ?? '');
  const sentence = () => page.run(() => document.querySelector('.min-h-\\[8\\.25rem\\]').innerText.split('\n').filter(Boolean));
  await page.open('/audio-review/ms-de-ro');
  check('the first word is there before anything is read', [/1 von 3/.test(await page.text()), await lastPlayed()], [true, '']);
  check('gamepad: its buttons', await buttons(), ['Nochmal X', 'Von vorn', 'Beispiel Y', 'Voriges', 'Vorlesen A', 'Nächstes', 'Übersetzung B', 'Überspringen', 'Details R']);
  await page.press('y');
  const first = await sentence();
  check('Y reads an example, without its translation', [first.length, first[0]], [2, first[0].replace(/^Beispiel \d+/, 'Beispiel 1')]);
  const recording = await lastPlayed();
  check('from its recording', /-example-\d+\.opus/.test(recording));
  await page.press('b');
  const translated = await sentence();
  check('B adds the translation', [translated.length, translated[1]], [3, first[1]]);
  await page.press('b');
  check('B again reads the original', [await lastPlayed(), (await buttons())[6]], [recording, 'Übersetzung B']);
  const before = await page.run(() => window.__played.length);
  await page.press('x');
  check('X says it once more', [await page.run(() => window.__played.length), await lastPlayed()], [before + 1, recording]);
  await page.press('y');
  const second = await sentence();
  check('Y again: the next example', [second[0].startsWith('Beispiel 2'), second[1] !== first[1]], [true, true]);
  check('nothing is read by itself meanwhile', (await buttons())[4], 'Vorlesen A');
  await page.press('a');
  check('A reads on, from the example on the page', [(await buttons())[4], (await sentence())[0]], ['Pause A', second[0]]);
  await page.press('right', { settle: 400 });
  check('right: the next word', /2 von 3/.test(await page.text()));
  await page.press('a');
  check('A pauses', (await buttons())[4], 'Vorlesen A');

  // --- Whose symbols ---
  await page.key('p');
  check('a key press: keys instead', await buttons(), ['Nochmal P', 'Von vorn ↑', 'Beispiel E', 'Voriges ←', 'Vorlesen Enter', 'Nächstes →', 'Übersetzung T', 'Überspringen ↓', 'Details O']);
  await page.key('e');
  check('E reads an example', (await sentence())[0].startsWith('Beispiel 1'));
  await page.press('select');
  check('a gamepad button: its symbols again', (await buttons())[0], 'Nochmal X');
  await page.disconnectPad();
  check('without a gamepad on a phone: no symbols', [await buttons(), await visible('kbd')], [['Nochmal', 'Von vorn', 'Beispiel', 'Voriges', 'Vorlesen', 'Nächstes', 'Übersetzung', 'Überspringen', 'Details'], 0]);

  // --- Quiz ---
  const options = () => page.run(() => [...document.querySelectorAll('[role="group"] button')].map(button => button.innerText.split('\n')[0]));
  /** Which answer was given: the crossed out one, or the right one. Looks at once and until there is
      one: a right answer is gone after a second. */
  const given = async () => Number(await page.until(() => {
    const all = [...document.querySelectorAll('[role="group"] button')];
    const wrong = all.findIndex(button => button.classList.contains('line-through'));
    const index = wrong >= 0 ? wrong : all.findIndex(button => button.classList.contains('border-green-500'));
    return index >= 0 && String(index);
  }, 'an answer'));
  const question = async () => Number((await page.text()).match(/Frage (\d+)/)?.[1]);
  /** After an answer that may have been right by chance: those go on by themselves. */
  const goOn = async (next, press = () => page.press('a', { settle: 0 })) => {
    if (!/Richtig!/.test(await page.text()) && await question() < next) await press();
    await page.until(next => document.querySelector('.app-main-content').innerText.includes(`Frage ${next} `), `question ${next}`, next);
    await sleep(500);
  };
  await page.open('/listening-quiz/ms-de-ro');
  check('quiz by touch: no symbols', [await visible('kbd'), await visible('[role="group"] svg')], [0, 0]);
  await page.connectPad();
  check('by gamepad: a letter at every answer', await options(), ['X', 'Y', 'A', 'B']);
  await page.press('y', { settle: 0 });
  check('Y gives the second answer', await given(), 1);
  await goOn(2);
  await page.press('down', { settle: 300 });
  await page.press('b', { settle: 500 });
  check('down gives up, and B does nothing then', [await given() >= 0, await question()], [true, 2]);
  await page.press('a', { settle: 700 });
  check('A goes on', await question(), 3);
  await page.press('b', { settle: 0 });
  check('B gives the last answer', await given(), 3);
  await goOn(4);
  await page.key('2', { settle: 0 });
  check('by keyboard: 2 gives the second', await given(), 1);
  await goOn(5, () => page.key('Enter', { settle: 0 }));
  check('and the numbers are shown', await options(), ['1', '2', '3', '4']);
  await page.connectPad(...XBOX);
  await page.press('y', { settle: 0 });
  check('Xbox: the letters by their place, Y on top is the first', await given(), 0);
  await goOn(6);
  for (let i = 0; i < 6 && await question(); i++) {
    await page.press('down', { settle: 300 });
    await page.press('a', { settle: 700 });
  }
  check('the round ends', /richtig/.test(await page.text()) && !await question());
  for (let i = 0; i < 12 && await page.highlighted() !== 'Zum Lernfortschritt'; i++) await page.press('down');
  check('A presses what the d-pad chose there', await page.pressUntilPath('a', '/summary'), '/summary/ms-de-ro');
  await page.open('/listening-quiz/ms-de-ro');
  for (let i = 0; i < 8 && await question(); i++) {
    await page.press('down', { settle: 300 });
    await page.press('a', { settle: 700 });
  }
  await page.press('a', { settle: 900 });
  check('without a choice A starts the next round', await question(), 1);
}
