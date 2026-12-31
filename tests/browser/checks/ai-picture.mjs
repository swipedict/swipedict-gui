/** A picture for a word, drawn by OpenAI: from the form to the saved picture, refusals and the report. */
export default async function (page, check) {
  await page.run(() => localStorage.setItem('apiKeys', JSON.stringify({ openai: 'sk-test' })));
  await page.go('/explore/ms-de-ro/level:a1');
  const wordId = await page.run(() => document.querySelector('li.word-list-item').dataset.wordId);
  await page.run(() => {
    window.__requests = [];
    window.__mails = [];
    window.__refuse = false;
    const real = window.fetch;
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    window.fetch = async (url, init) => {
      const address = String(url.url ?? url);
      if (address.endsWith('/api.php')) {
        window.__mails.push(new URLSearchParams(String(init.body)).get('feedbackText'));
        return json({ status: 'success', message: 'Feedback received.' });
      }
      if (address !== 'https://api.openai.com/v1/images/generations') return real(url, init);
      window.__requests.push(JSON.parse(init.body));
      if (window.__refuse) return json({ error: { code: 'moderation_blocked', message: 'Your request was rejected by the safety system.' } }, 400);
      const canvas = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 });
      const context = canvas.getContext('2d');
      context.fillStyle = '#c00';
      context.fillRect(0, 0, 1280, 720);
      context.fillStyle = '#fff';
      context.fillRect(40, 40, 1200, 640);
      return json({ data: [{ b64_json: canvas.toDataURL('image/webp').split(',')[1] }] });
    };
  });

  await page.open(`/detail/ms-de-ro/${wordId}`);
  await page.clickText('Bild zuordnen');
  await page.clickText('Mit KI erzeugen');
  const prompt = await page.run(() => document.querySelector('#ai-prompt').value);
  check('the prompt names both languages', /the Romanian word "[^"]+" \(German: "[^"]+"\)/.test(prompt), true);

  await page.run(() => { window.__refuse = true; });
  await page.clickText('Bild erzeugen');
  await page.until(() => document.querySelector('.app-main-content').innerText.includes('Das Bild konnte nicht erzeugt werden: Your request was rejected'), 'the reason');
  check('refused: nothing to report', await page.run(() => [...document.querySelectorAll('.app-main-content button')].some(el => el.innerText === 'Melden')), false);
  page.errors.length = 0;
  await page.run(() => { window.__refuse = false; window.__requests = []; });

  await page.clickText('Bild erzeugen');
  await page.until(() => document.querySelector('[role="dialog"] img'), 'the image editor');
  check('what OpenAI is asked for', await page.run(() => window.__requests), [{ model: 'gpt-image-2.6-flare', prompt, size: '1280x720', quality: 'low', output_format: 'webp' }]);
  await new Promise(resolve => setTimeout(resolve, 800)); // the cropper measures the picture
  await page.run(() => { [...document.querySelectorAll('[role="dialog"] button')].find(el => el.innerText.trim() === 'Bestätigen').click(); });
  await page.until(() => document.querySelector('.app-main-content img[alt="Associated image preview"]')?.naturalWidth, 'the preview');
  /** Whether the red frame around the drawn picture survived. */
  const whole = () => page.run(() => {
    const image = document.querySelector('.app-main-content img[alt="Associated image preview"]');
    const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight });
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const red = (x, y) => { const [r, g] = context.getImageData(x, y, 1, 1).data; return r > 150 && g < 80; };
    return [canvas.width, canvas.height, red(4, canvas.height / 2), red(canvas.width - 5, canvas.height / 2), red(canvas.width / 2, 4), red(canvas.width / 2, canvas.height - 5)];
  });
  check('the whole picture is taken over', await whole(), [512, 288, true, true, true, true]);
  await page.clickText('Bild speichern');
  await page.until(id => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('customMedia').getMedia('ms-de-ro', id)?.imageDataUrl?.startsWith('data:image/webp'), 'the saved picture', wordId);

  await page.clickText('Melden');
  await page.until(() => document.querySelector('[role="dialog"] textarea'), 'the dialog');
  await page.run(() => { [...document.querySelectorAll('[role="dialog"] button')].find(el => el.innerText.trim() === 'Melden').click(); });
  await page.until(() => window.__mails.length, 'the report');
  check('the report says what it was made from', await page.run(() => window.__mails), [`Gemeldete KI-Antwort\n\ngpt-image-2.6-flare: ${prompt}`]);
}
