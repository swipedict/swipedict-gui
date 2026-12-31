/** A picture of the learner's own for a word: from the clipboard through the editor to the saved picture. */
export default async function (page, check) {
  await page.go('/explore/ms-de-ro/level:a1');
  const wordId = await page.run(() => document.querySelector('li.word-list-item').dataset.wordId);
  await page.open(`/detail/ms-de-ro/${wordId}`);
  await page.clickText('Bild zuordnen');
  await page.run(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
    const context = canvas.getContext('2d');
    context.fillStyle = '#c00';
    context.fillRect(0, 0, 1280, 720);
    context.fillStyle = '#fff';
    context.fillRect(40, 40, 1200, 640);
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([await new Promise(resolve => canvas.toBlob(resolve))], 'x.png', { type: 'image/png' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  await page.until(() => document.querySelector('[role="dialog"] img'), 'the image editor');
  await new Promise(resolve => setTimeout(resolve, 800)); // the cropper measures the picture
  await page.run(() => { [...document.querySelectorAll('[role="dialog"] button')].find(el => el.innerText.trim() === 'Bestätigen').click(); });
  await page.until(() => document.querySelector('.app-main-content img[alt="Associated image preview"]')?.naturalWidth, 'the preview');
  // Whether the red frame around the picture survived.
  check('the whole picture is taken over', await page.run(() => {
    const image = document.querySelector('.app-main-content img[alt="Associated image preview"]');
    const { naturalWidth: width, naturalHeight: height } = image;
    const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
    context.drawImage(image, 0, 0);
    const red = (x, y) => { const [r, g] = context.getImageData(x, y, 1, 1).data; return r > 150 && g < 80; };
    return [width, height, red(4, height / 2), red(width - 5, height / 2), red(width / 2, 4), red(width / 2, height - 5)];
  }), [512, 288, true, true, true, true]);
  await page.clickText('Bild speichern');
  await page.until(id => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('customMedia').getMedia('ms-de-ro', id)?.imageDataUrl?.startsWith('data:image/webp'), 'the saved picture', wordId);
}
