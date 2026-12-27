/** A backup brings everything back after the browser's data is lost. */
export default async function (page, check) {
  const contents = () => page.run(async () => {
    const { db } = await import('/src/services/db.ts');
    const [progress, cards, reviews, media, captures] = await Promise.all([db.userProgress, db.srsData, db.reviewLog, db.wordMedia, db.capturedWords].map(table => table.toArray()));
    return { progress, cards, reviews, media: media.map(({ lastUpdated: _, ...rest }) => rest), captures };
  });

  await page.run(async () => {
    const { db } = await import('/src/services/db.ts');
    const recording = 'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYEC';
    const image = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAAAAAAALAAAAAABAAEAAAIBRAA7';
    const card = { nextReviewDate: 1_800_000_000_000, interval: 12.5, easeFactor: 2.3, lapses: 3, state: 'review', learningStep: 2, lastReviewDate: 1_799_000_000_000 };
    await db.userProgress.put({ dictionaryPath: 'ms-de-ro', progress: { 'ms-de-ro-aber': 'KEEP', 'ms-de-ro-abbiegen': 'IGNORED' } });
    await db.srsData.bulkPut([{ ...card, dictionaryPath: 'ms-de-ro', wordId: 'ms-de-ro-aber' }, { ...card, dictionaryPath: 'no-longer-published', wordId: 'old-word' }]);
    await db.reviewLog.bulkPut([1, 3].map((grade, i) => ({ wordId: 'ms-de-ro-aber', reviewedAt: 1_798_000_000_000 + i, grade, state: 'review' })));
    await db.wordMedia.put({ dictionaryPath: 'ms-de-ro', wordId: 'ms-de-ro-aber', imageDataUrl: image, userAudioDataUrl: recording, userTextNote: 'Eselsbrücke: „dar“' });
    await db.capturedWords.put({ id: 'c1', term: 'țară', normalizedTerm: 'tara', dictionaryPath: 'ms-de-ro', createdAt: 1_799_000_000_000 });
  });
  const before = await contents();
  check('something to back up', [before.cards.length, before.reviews.length, before.media.length, before.captures.length], [2, 2, 1, 1]);

  const result = await page.run(async () => {
    const { db } = await import('/src/services/db.ts');
    const { exportFullState, importStateFromZip } = await import('/src/services/stateService.ts');
    const exported = await exportFullState();
    await Promise.all([db.userProgress, db.srsData, db.reviewLog, db.wordMedia, db.capturedWords].map(table => table.clear()));
    const lost = await db.srsData.count();
    const imported = await importStateFromZip(new File([exported.data.zipBlob], exported.data.filename), () => {});
    return [exported.success, lost, imported.success];
  });
  check('exported, wiped, imported', result, [true, 0, true]);
  check('everything is back', await contents(), before);

  const rejected = await page.run(async () => {
    const { importStateFromZip } = await import('/src/services/stateService.ts');
    return (await importStateFromZip(new File(['not a zip'], 'x.zip'), () => {})).success;
  });
  check('a broken file is refused', rejected, false);
  check('and changes nothing', await contents(), before);
  page.errors.length = 0; // the refusal is logged on purpose
}
