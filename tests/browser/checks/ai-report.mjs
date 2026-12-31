/** Whatever an AI has written can be reported, and corrections arrive in the form the server reads. */
export default async function (page, check) {
  await page.run(() => localStorage.setItem('apiKeys', JSON.stringify({ openai: 'sk-test' })));
  await page.go('/topics/ms-de-ro');

  // OpenAI, the mail script of the server and a story, as far as this page needs them.
  await page.run(() => {
    window.__mails = [];
    window.__refuse = false;
    const real = window.fetch;
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    window.fetch = async (url, init) => {
      const address = String(url.url ?? url);
      if (address.endsWith('/api.php')) {
        const { headers } = new Request(location.origin, init);
        if (window.__refuse) return json({ status: 'error', message: 'Rate limit exceeded.' }, 429);
        window.__mails.push([headers.get('content-type').split(';')[0], Object.fromEntries(new URLSearchParams(String(init.body)))]);
        return json({ status: 'success', message: 'Feedback received.' });
      }
      if (address.endsWith('/client_secrets')) return json({ value: 'ek_test' });
      if (address.endsWith('/realtime/calls')) return new Response('v=0');
      if (address.endsWith('/chat/completions')) return json({ choices: [{ message: { content: JSON.stringify({ headword: 'casă', translation: 'Haus', meaning: 'Ein Gebäude.', examples: [{ text: 'O casă.', translation: 'Ein Haus.' }] }) } }] });
      if (address.endsWith('/story.json')) return json({ id: 'test', createdAt: '2026-12-31T00:00:00Z', dictionaryPath: 'ms-de-ro', sourceLanguage: 'de', targetLanguage: 'ro', title: 'Pisica', words: [], lines: [{ text: 'O pisică.', translation: 'Eine Katze.', audio: '1.mp3' }] });
      if (address.includes('openai.com')) throw new Error(`not faked: ${address}`);
      return real(url, init);
    };
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    window.RTCPeerConnection = class {
      createDataChannel() { return (window.__channel = Object.assign(new EventTarget(), { readyState: 'open', send() {}, close() {} })); }
      async createOffer() { return { type: 'offer', sdp: 'v=0' }; }
      async setLocalDescription() {}
      async setRemoteDescription() {}
      addTrack() {}
      close() {}
    };
  });
  const mails = () => page.run(() => window.__mails.splice(0));
  const dialog = () => page.run(() => document.querySelector('[role="dialog"]')?.innerText ?? '');
  const inDialog = text => page.run(text => { [...document.querySelectorAll('[role="dialog"] button')].find(el => el.innerText.trim() === text).click(); }, text);
  const reported = () => page.until(() => [...document.querySelectorAll('.app-main-content button')].some(el => el.innerText === 'Gemeldet'), 'the report to be sent');
  const mail = (wordId, feedbackText) => [['application/x-www-form-urlencoded', { action: 'submit_feedback', dictionaryPath: 'ms-de-ro', wordId, username: 'Test', feedbackText }]];

  // --- Conversation ---
  await page.open('/conversation/ms-de-ro');
  await page.clickText('Gespräch starten');
  await page.until(() => window.__channel?.onclose, 'the call');
  await page.run(() => window.__channel.onmessage({ data: JSON.stringify({ type: 'response.output_audio_transcript.done', item_id: 'a', transcript: 'Bună ziua!' }) }));
  await page.clickText('Melden');
  await page.until(() => document.querySelector('[role="dialog"] textarea'), 'the dialog');
  check('it shows what will be sent', (await dialog()).includes('Bună ziua!'));
  await page.run(() => {
    const notes = document.querySelector('[role="dialog"] textarea');
    notes.value = 'unhöflich';
    notes.dispatchEvent(new Event('input'));
  });
  await page.run(() => { window.__refuse = true; });
  await inDialog('Melden');
  await page.until(() => document.body.innerText.includes('Bitte warte eine Minute'), 'the reason');
  check('refused: the dialog stays, with the note', [await page.run(() => document.querySelector('[role="dialog"] textarea').value), await mails()], ['unhöflich', []]);
  page.errors.length = 0; // the refusal is logged
  await page.run(() => { window.__refuse = false; });
  await inDialog('Melden');
  await reported();
  check('reported from the conversation', await mails(), mail('ki-meldung-conversation', 'Gemeldete KI-Antwort\n\nAnmerkung: unhöflich\n\nBună ziua!'));
  await page.clickText('Beenden');

  // --- Lookup ---
  await page.open('/lookup/ms-de-ro?q=haus');
  await page.clickText('KI');
  await page.until(() => document.querySelector('.app-main-content').innerText.includes('Ein Gebäude.'), 'the answer');
  await page.clickText('Melden');
  await page.until(() => document.querySelector('[role="dialog"]'), 'the dialog');
  await inDialog('Melden');
  await reported();
  check('reported from the lookup', await mails(), mail('ki-meldung-lookup', 'Gemeldete KI-Antwort\n\ncasă = Haus\nEin Gebäude.\nO casă. (Ein Haus.)'));

  // --- Story ---
  await page.open('/story/test');
  await page.clickText('Melden');
  await page.until(() => document.querySelector('[role="dialog"]'), 'the dialog');
  await inDialog('Abbrechen');
  check('cancelled: nothing is sent', await mails(), []);
  await page.clickText('Melden');
  await page.until(() => document.querySelector('[role="dialog"]'), 'the dialog');
  await inDialog('Melden');
  await reported();
  check('reported from a story', await mails(), mail('ki-meldung-story', `Gemeldete KI-Antwort\n\nPisica\n${await page.run('location.origin')}/story/test`));

  // --- A list is named as on the page before ---
  const title = async topic => { await page.open(`/explore/ms-de-ro/${topic}`); return page.run(() => document.querySelector('h1').innerText); };
  check('titles', [await title('level:a1'), await title('topic:food-drink'), await title('all')], ['Lernen: A1', 'Lernen: Food-Drink', 'Lernen: Alle Wörter']);
}
