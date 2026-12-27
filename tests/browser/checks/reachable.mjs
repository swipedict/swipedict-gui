/** The d-pad reaches every link, button and field of pages that have no keys of their own. */
const PAGES = ['/welcome', '/profile', '/settings', '/topics/ms-de-ro', '/lookup/ms-de-ro?q=haus', '/detail/ms-de-ro/ms-de-ro-aber'];
const CONTROLS = 'a[href], button:not(:disabled), input:not(:disabled), select, textarea, summary, audio[controls], [role="button"]:not([tabindex="-1"])';

export default async function (page, check) {
  /** Down row by row, and through each row to both sides. */
  const missed = async () => {
    await page.run(() => { window.__seen = new Set(); document.activeElement?.blur(); });
    const step = async (button, settle) => {
      await page.press(button, { settle });
      return page.run(() => {
        const at = document.querySelector('[data-pad-focus]');
        if (at) window.__seen.add(at);
        return at ? [...document.querySelectorAll('*')].indexOf(at) : -1;
      });
    };
    for (let i = 0, last = -2, stuck = 0; i < 60 && stuck < 4; i++) {
      const at = await step('down', 220);
      stuck = at === last ? stuck + 1 : 0;
      last = at;
      for (const side of stuck ? [] : ['right', 'left']) {
        for (let before = at, now; (now = await step(side, 40)) !== before;) before = now;
      }
    }
    return page.run(controls => {
      const scope = [...document.querySelectorAll('[role="dialog"]')].pop() ?? document.querySelector('.app-main-content');
      return [...scope.querySelectorAll(controls)]
        .filter(el => el.getBoundingClientRect().width > 0 && el.checkVisibility({ visibilityProperty: true }) && !window.__seen.has(el))
        .map(el => (el.innerText || el.ariaLabel || el.title || el.id).trim().slice(0, 40));
    }, CONTROLS);
  };

  await page.connectPad();
  for (const path of PAGES) {
    await page.open(path);
    check(path, await missed(), []);
  }

  await page.open('/dictionary/ms-de-ro');
  await page.press('down');
  await page.press('up');
  const above = new Set();
  for (const button of ['right', 'right', 'down', 'left']) {
    await page.press(button);
    above.add(await page.run(() => (el => el && (el.ariaLabel || el.id))(document.querySelector('[data-pad-focus]'))));
  }
  check('a list: up from the first card to the buttons above it', ['Wörterbuch filtern', 'browser-search'].filter(name => !above.has(name)), []);
  for (let i = 0; i < 4; i++) await page.press('down');
  check('and down to the cards again', await page.run(() => !!document.querySelector('.kbd-focused') && !document.querySelector('[data-pad-focus]')));
  await page.run(() => document.querySelector('[aria-label="Wörterbuch filtern"]').click());
  await page.until(() => document.querySelector('[role="dialog"]'), 'the filter');
  check('its filter', await missed(), []);
}
