/** L2 shows the learner's own drawing and picture of a word, R2 plays the own recording. */
export default async function (page, check) {
  await page.open('/explore/ms-de-ro/level:a1');
  await page.connectPad();
  for (let i = 0; i < 4; i++) await page.press('a', { settle: 600 });
  await page.open('/srs-review/ms-de-ro');

  /** Saves own media for the nth card, as the detail page does. */
  const save = (nth, kinds) => page.run(async (nth, kinds) => {
    const picture = (color, width, height) => {
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      const context = canvas.getContext('2d');
      context.fillStyle = color;
      context.fillRect(0, 0, width, height);
      context.strokeRect(5, 5, width - 10, height - 10);
      return canvas.toDataURL();
    };
    // The smallest recording a browser accepts: a WAV header and a few silent samples.
    const wav = new DataView(new ArrayBuffer(144));
    const write = (at, text) => [...text].forEach((letter, i) => wav.setUint8(at + i, letter.charCodeAt(0)));
    write(0, 'RIFF'); write(8, 'WAVEfmt '); write(36, 'data');
    for (const [at, value] of [[4, 136], [16, 16], [24, 8000], [28, 16000], [40, 100]]) wav.setUint32(at, value, true);
    for (const [at, value] of [[20, 1], [22, 1], [32, 2], [34, 16]]) wav.setUint16(at, value, true);
    const silence = `data:audio/wav;base64,${btoa(String.fromCharCode(...new Uint8Array(wav.buffer)))}`;
    const all = { drawingDataUrl: picture('#fed', 600, 400), imageDataUrl: picture('#def', 400, 700), userAudioDataUrl: silence };
    const wordId = document.querySelectorAll('li.word-list-item')[nth].dataset.wordId;
    const media = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('customMedia');
    await media.saveCustomMediaAction('ms-de-ro', wordId, Object.fromEntries(kinds.map(kind => [kind, all[kind]])));
  }, nth, kinds);
  await save(0, ['drawingDataUrl', 'imageDataUrl', 'userAudioDataUrl']);
  await save(1, ['imageDataUrl']);
  await page.run(() => {
    window.__played = [];
    HTMLMediaElement.prototype.play = async function () { window.__played.push(this.src.slice(0, 10)); };
  });

  /** What the highlighted card shows: 'drawing', 'picture', 'answer' or 'question'. */
  const face = () => page.run(() => {
    const card = document.querySelector('.kbd-focused');
    const image = card.querySelector('.card-hint-face img');
    if (image) return image.naturalWidth === 600 ? 'drawing' : 'picture';
    return card.querySelector('[data-rating]') ? 'answer' : 'question';
  });
  const symbols = () => page.run(() => [...document.querySelectorAll('.kbd-focused .card-shell-overlays-container .card-pad-hint')].filter(el => el.checkVisibility()).map(el => el.textContent));
  const fits = () => page.run(() => {
    const [image, card] = ['.kbd-focused .card-hint-face img', '.kbd-focused'].map(selector => document.querySelector(selector).getBoundingClientRect());
    return image.height > 60 && image.top >= card.top && image.bottom <= card.bottom && image.left >= card.left && image.right <= card.right;
  });
  const press = button => page.press(button, { settle: 900 });

  check('a question with own media shows both buttons', await symbols(), ['L2', 'R2']);
  await press('l2');
  check('L2: the drawing, all of it', [await face(), await fits()], ['drawing', true]);
  await press('l2');
  check('L2 again: the picture', [await face(), await fits()], ['picture', true]);
  await press('l2');
  check('and then the question', await face(), 'question');
  await press('r2');
  check('R2 plays the own recording', [await page.run(() => window.__played), await face()], [['data:audio'], 'question']);
  await press('l2');
  await press('a');
  check('A reveals the answer from the drawing, too', await face(), 'answer');
  await press('l2');
  await press('l2');
  await press('l2');
  check('L2 after the answer comes back to it', await face(), 'answer');
  await press('b');
  check('a word with a picture only shows that button', [await face(), await symbols()], ['question', ['L2']]);
  await press('l2');
  check('L2: its picture', await face(), 'picture');
  await press('l2');
  await press('down');
  await press('l2');
  check('a word without any stays where it is', [await face(), await page.path()], ['question', '/srs-review/ms-de-ro']);
  check('and says so', await page.run(() => /Noch keine Zeichnung/.test(document.body.innerText)));
  await press('up');
  await page.key('h', { settle: 900 });
  check('by keyboard: H', await face(), 'picture');

  await page.open('/dictionary/ms-de-ro');
  await page.press('down');
  await save(0, ['drawingDataUrl', 'imageDataUrl']);
  await page.press('l2', { settle: 900 });
  check('the lists do the same', await face(), 'drawing');
  await page.press('l2', { settle: 900 });
  await page.press('l2', { settle: 900 });
  check('and come back', await page.run(() => !document.querySelector('.card-hint-face')));
  await page.open('/');
  const home = await page.path();
  await page.press('l2');
  await page.press('r2');
  check('elsewhere they do nothing', await page.path(), home);
}
