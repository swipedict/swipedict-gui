/** Listening mode by itself: how many examples it reads, the pause, and that both are remembered. */
export default async function (page, check) {
  await page.open('/explore/ms-de-ro/level:a1');
  await page.connectPad();
  for (let i = 0; i < 7; i++) await page.press('a', { settle: 600 });
  await page.open('/srs-review/ms-de-ro');
  for (let i = 0; i < 6; i++) await page.press('y', { settle: 700 }); // three words "again"

  /** Everything "sounds" for a moment only, and is noted with the word it belongs to. */
  const listen = () => page.run(() => {
    window.__said = [];
    const say = (what, over) => {
      window.__said.push([Number(document.querySelector('.app-main-content .font-mono').innerText.split(' ')[0]), what]);
      setTimeout(over, 30);
    };
    HTMLMediaElement.prototype.play = async function () { say(this.src, () => this.dispatchEvent(new Event('ended'))); };
    SpeechSynthesis.prototype.speak = utterance => say(utterance.text, () => utterance.onend());
  });
  const saidOf = word => page.run(word => window.__said.filter(([of]) => of === word).length, word);
  const choose = label => page.run(label => {
    const select = document.querySelector('#examples-select');
    select.focus();
    select.selectedIndex = [...select.options].findIndex(option => option.text === label);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, label);
  const chosen = () => page.run(() => [document.querySelector('#examples-select').selectedOptions[0].text, [...document.querySelectorAll('[aria-pressed="true"]')].at(-1).innerText]);
  const untilWord = n => page.until(n => document.querySelector('.app-main-content').innerText.includes(`${n} von 3`), `word ${n}`, n);

  await page.go('/audio-review/ms-de-ro');
  await listen();
  check('at first: two examples, two seconds', await chosen(), ['2', '2 s']);
  check('to choose from', await page.run(() => [...document.querySelectorAll('#examples-select option')].map(option => option.text)), ['Keine', '1', '2', '3', '4', '5', 'Alle']);
  await page.clickText('Kurz');
  await choose('1');
  await page.connectPad();
  await page.press('a', { settle: 0 });
  await untilWord(2);
  check('one example: the word and it, both in two languages', await saidOf(1), 4);
  await choose('Keine');
  await untilWord(3);
  check('none, chosen while reading: counts at once', await saidOf(2) <= 4);
  await page.until(() => document.querySelector('.app-main-content').innerText.includes('Durch.'), 'the end');
  check('then only the word and its translation', await saidOf(3), 2);

  await page.go('/audio-review/ms-de-ro');
  await listen();
  check('both are remembered after a restart', await chosen(), ['Keine', 'Kurz']);
  await page.clickText('Auf Taste warten');
  await choose('Alle');
  await page.connectPad();
  await page.press('y');
  const examples = await page.run(() => Number(document.querySelector('.app-main-content').innerText.match(/Beispiel 1 von (\d+)/)[1]));
  await page.run(() => { window.__said.length = 0; });
  await page.press('up');
  for (let i = 0; i < 40 && await page.run(() => window.__said.at(-1)[0]) === 1; i++) await page.press('a');
  check('all: every example in both languages', [examples > 2, await saidOf(1)], [true, 2 + 2 * examples]);

  // --- The dropdown and the keys ---
  const focused = () => page.run(() => document.activeElement.id);
  await page.run(() => {
    const select = document.querySelector('#examples-select');
    select.focus();
    select.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  });
  check('a click leaves the dropdown open', await focused(), 'examples-select');
  await page.press('right');
  check('a gamepad works on meanwhile', /3 von 3/.test(await page.text()));
}
