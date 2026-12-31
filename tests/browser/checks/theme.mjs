/** Light or dark: like the device until the learner chooses, and then as chosen. */
export default async function (page, check) {
  const look = () => page.run(() => [document.documentElement.classList.contains('dark') ? 'dark' : 'light', document.querySelector('meta[name="theme-color"]').content]);
  const DARK = ['dark', '#06061a'];
  const LIGHT = ['light', '#6366f1'];
  const choose = value => page.run(async value => {
    const select = document.querySelector('#theme-select');
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await new Promise(resolve => setTimeout(resolve, 100));
  }, value);

  await page.device('dark');
  check('like a dark device', await look(), DARK);
  await page.device('light');
  check('it follows while the app is open', await look(), LIGHT);
  await page.go('/welcome');
  check('and from the start', await look(), LIGHT);

  await page.run(() => document.querySelector('button[title="Zum dunklen Modus wechseln"]').click());
  check('the button at the top', await look(), DARK);
  await page.go('/settings');
  check('the choice stays', [...await look(), await page.run(() => document.querySelector('#theme-select').value)], [...DARK, 'dark']);

  await choose('light');
  await page.device('dark');
  check('chosen: light on a dark device', await look(), LIGHT);
  await choose('system');
  check('automatic again', [...await look(), await page.run(() => localStorage.getItem('theme'))], [...DARK, null]);
}
