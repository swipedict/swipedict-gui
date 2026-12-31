/** Looking up a word: what is offered when the dictionary does not have it, and when it may be another one. */
export default async function (page, check) {
  await page.go('/topics/ms-de-ro');
  const type = async term => {
    await page.run(term => { const input = document.querySelector('input[type="search"]'); input.value = term; input.dispatchEvent(new Event('input')); }, term);
    await new Promise(resolve => setTimeout(resolve, 400));
  };
  const links = () => page.run(() => [...document.querySelectorAll('.lookup-view a[target="_blank"]')].map(link => decodeURIComponent(link.href)));
  const GOOGLE = 'https://www.google.com/search?q=';

  await page.open('/lookup/ms-de-ro');
  check('nothing typed: no links', await links(), []);
  await type('bormașină');
  check('not in the dictionary: three free sources, Google first', await links(), [
    `${GOOGLE}bormașină Rumänisch Deutsch`, 'https://dexonline.ro/definitie/bormașină', 'https://ro.wiktionary.org/w/index.php?search=bormașină']);
  await page.clickText('„bormașină“ merken');
  await page.until(() => /Bereits in deinen gemerkten Wörtern/.test(document.querySelector('.lookup-view').innerText), 'the word to be noted');
  check('noted: the sources stay', (await links()).length, 3);
  await type('plecase');
  check('found: only Google, below the words', await links(), [`${GOOGLE}plecase Rumänisch Deutsch`]);
  check('nothing is wider than the page', await page.run(() => document.documentElement.scrollWidth <= innerWidth));
  await type('Donaudampfschifffahrtsgesellschaftskapitänsmütze');
  check('a very long word fits', await page.run(() => [...document.querySelectorAll('.lookup-view *')].every(el => el.getBoundingClientRect().right <= innerWidth + 1)));
}
