import { sleep } from '../driver.mjs';

/** The phone in the pocket: a black screen that ignores touches while the gamepad goes on working. */
export default async function (page, check) {
  const isOn = () => page.run(() => !!document.querySelector('.bg-black.touch-none'));
  const areControlsShown = () => page.run(() => !document.querySelector('.bg-black.touch-none > div').classList.contains('opacity-0'));
  const locks = () => page.run(() => window.__locks);
  const said = () => page.run(() => window.__said.splice(0));
  const button = () => page.run(() => [...document.querySelectorAll('button')].find(el => el.innerText.includes('Taschenmodus'))?.innerText.replace(/\s+/g, ' ').trim() ?? null);
  const card = () => page.run(() => document.querySelector('li.word-list-item.kbd-focused h2, li.word-list-item.kbd-focused p')?.innerText);
  const toggle = () => page.press('start', { ms: 1000, settle: 500 });
  const left = async () => Number((await page.text()).match(/(\d+) verbleibend/)?.[1] ?? 0);
  /** Pulls the knob to a part of the way (1 = all of it). */
  const pullKnob = async part => {
    const [x, y, room] = await page.run(() => {
      const knob = document.querySelector('.touch-none button');
      const { left, top, width, height } = knob.getBoundingClientRect();
      return [left + width / 2, top + height / 2, knob.parentElement.clientWidth - width];
    });
    await page.swipe([x, y], [x + room * part, y]);
  };
  const listen = () => page.run(() => {
    window.__said = [];
    window.__locks = 0;
    // The test browser refuses full screen, so this only notes whether it is asked for in time.
    window.__fullscreen = [];
    document.documentElement.requestFullscreen = async () => { window.__fullscreen.push(navigator.userActivation.isActive); };
    SpeechSynthesis.prototype.speak = utterance => { window.__said.push(utterance.text); setTimeout(() => utterance.onend?.({ utterance }), 30); };
    HTMLMediaElement.prototype.play = async function () { setTimeout(() => this.dispatchEvent(new Event('ended')), 30); };
    navigator.wakeLock.request = async () => {
      window.__locks++;
      const lock = { released: false, release: async () => { if (!lock.released) { lock.released = true; window.__locks--; } } };
      return lock;
    };
  });

  const makeHard = () => page.run(async () => { const { db } = await import('/src/services/db.ts'); await db.srsData.toCollection().modify(card => { Object.assign(card, { state: 'lapsed', lapses: 2, nextReviewDate: Date.now() - 1000 }); }); });

  await page.go('/explore/ms-de-ro/level:a1');
  await listen();
  await page.connectPad();
  for (let i = 0; i < 4; i++) await page.press('a', { settle: 600 });
  await toggle();
  check('not offered in a word list, where holding + is a press', [await isOn(), await button(), await page.run(() => !!document.querySelector('[role="dialog"]'))], [false, null, true]);
  await page.press('start');

  // --- The review ---
  await page.open('/srs-review/ms-de-ro');
  check('offered in the review', await button(), 'Taschenmodus + halten');
  await page.press('start');
  check('a short press still shows the buttons', await page.run(() => !!document.querySelector('[role="dialog"]')));
  await page.press('start');
  check('and the next one closes that', await page.run(() => !!document.querySelector('[role="dialog"]')), false);
  await toggle();
  check('holding + turns it on', await isOn());
  check('the screen stays on', await locks(), 1);
  check('at first it says how to end it', await areControlsShown());

  const first = await card();
  const before = await left();
  for (const y of [60, 200, 330, 460, 600, 700, 780]) for (const x of [40, 195, 350]) await page.tap(x, y);
  await page.swipe([300, 400], [40, 400]);
  await page.swipe([200, 700], [200, 100]);
  check('a touch asks for full screen', await page.run(() => window.__fullscreen.at(-1)));
  check('touches change nothing', [await isOn(), await card(), await left(), await page.path()], [true, first, before, '/srs-review/ms-de-ro']);
  await pullKnob(0.6);
  check('nor does pulling the knob only part of the way', await isOn());
  for (const name of ['l', 'r', 'l2', 'start']) await page.press(name, { settle: 400 });
  check('L, R, L2 and a short + do nothing', [await page.path(), await page.run(() => !!document.querySelector('[role="dialog"]')), await card()], ['/srs-review/ms-de-ro', false, first]);
  await page.run(() => history.back());
  await sleep(600);
  check('the back gesture does not leave', [await page.path(), await isOn()], ['/srs-review/ms-de-ro', true]);

  await page.press('b', { settle: 700 });
  await page.press('a', { settle: 900 });
  check('the gamepad goes on: revealed and rated', [await card() !== first, await left() < before + 1], [true, true]);
  await sleep(5500);
  check('after a while it is all black', await areControlsShown(), false);
  await page.tap(195, 600);
  check('until touched', await areControlsShown());

  await said();
  await page.disconnectPad();
  await sleep(200);
  check('a gamepad gone is said, and the screen may go off', [(await said()).at(-1), await locks(), await isOn()], ['Gamepad getrennt', 0, true]);
  await page.connectPad();
  check('back again it goes on', [await locks(), await isOn()], [1, true]);
  await toggle();
  check('holding + ends it', await isOn(), false);

  await page.clickText('Taschenmodus');
  await sleep(400);
  check('the button does it, too', await isOn());
  await page.tap(195, 600);
  await pullKnob(1);
  await sleep(400);
  check('and pulling the knob all the way ends it', await isOn(), false);
  await toggle();
  for (let i = 0; i < 24 && await left(); i++) await page.press('b', { settle: 700 });
  check('done in the pocket: said, and it goes on from there', [(await said()).at(-1).startsWith('Alle Karten'), await isOn(), await locks()], [true, true, 1]);
  await page.press('down', { settle: 500 });
  await page.press('b', { settle: 500 });
  check('only A does something', [await page.path(), await page.run(() => !!document.querySelector('[data-pad-focus]'))], ['/srs-review/ms-de-ro', false]);
  await page.run(() => localStorage.setItem('swipedict_listeningMode', '{"pause":0.5,"examples":0,"words":"hard"}'));
  await page.press('a', { settle: 1200 });
  check('A reads the words of today, still in the pocket', [await page.path(), await isOn(), await locks(), await page.run(() => document.querySelector('[aria-pressed="true"]').innerText)], ['/audio-review/ms-de-ro', true, 1, 'Heute gelernt (3)']);
  await page.run(() => history.back());
  await page.until(() => document.querySelector('.app-main-content').innerText.includes('Durch.'), 'the end');
  await sleep(300);
  check('up to the end, which is said; the screen may go off', [(await said()).at(-1).startsWith('Durch.'), await isOn(), await locks()], [true, true, 0]);
  await page.press('a', { settle: 500 });
  await page.press('down', { settle: 500 });
  check('then the buttons do nothing any more', [await page.path(), await page.run(() => !document.querySelector('.app-main-content').innerText.includes('Durch.') || !!document.querySelector('[data-pad-focus]'))], ['/audio-review/ms-de-ro', false]);
  await page.key('Escape', { settle: 500 });
  check('Escape on a keyboard ends it', await isOn(), false);

  // --- Hard words ---
  await makeHard();
  await page.open('/topics/ms-de-ro');
  await page.press('b'); // the gamepad again
  await page.clickText('Schwierige Wörter üben');
  await page.until(() => document.querySelector('[role="dialog"] p.font-mono'), 'the first hard word');
  const progress = () => page.run(() => document.querySelector('[role="dialog"] p.font-mono')?.innerText.match(/\d+ von \d+/)?.[0]);
  await sleep(500);
  await toggle();
  check('on in the hard words, above the dialog', [await isOn(), await page.run(() => !!document.elementFromPoint(195, 780).closest('.bg-black.touch-none'))], [true, true]);
  await page.press('l');
  await page.tap(195, 30);
  await page.press('a', { settle: 500 });
  await page.press('b', { settle: 500 });
  check('its buttons work, L and touches do not', await progress(), '2 von 3');
  for (let i = 0; i < 10; i++) await page.press('b', { settle: 400 });
  check('at the end the dialog stays, and nothing underneath reacts', [(await said()).at(-1), await page.run(() => !!document.querySelector('[role="dialog"]')), await page.path()], ['Sitzung abgeschlossen', true, '/topics/ms-de-ro']);
  await toggle();
  check('then it ends as well', await isOn(), false);
  await page.press('l', { settle: 500 });

  // --- Listening goes on by itself: no gamepad needed ---
  await page.disconnectPad();
  await makeHard();
  await page.go('/audio-review/ms-de-ro');
  await listen();
  check('offered without a gamepad', await button(), 'Taschenmodus');
  await page.clickText('Auf Taste warten');
  check('unless it waits for one', await button(), null);
  await page.clickText('2 s');
  await page.clickText('Taschenmodus');
  await sleep(300);
  check('it starts reading and keeps the screen on', [await isOn(), await locks(), await page.run(() => document.querySelector('.touch-none').innerText.includes('gedrückt halten'))], [true, 1, false]);
  await page.run(() => { document.querySelectorAll('[aria-pressed]')[0].click(); }); // the short pause
  await page.until(() => document.querySelector('.app-main-content').innerText.includes('Durch.'), 'the end', undefined);
  await sleep(200);
  check('the end is said, and the screen may go off', [(await said()).at(-1).startsWith('Durch.'), await locks(), await isOn()], [true, 0, true]);
  await page.tap(195, 700);
  await pullKnob(1);
  await sleep(400);
  check('and pulling the knob ends it', await isOn(), false);
}
