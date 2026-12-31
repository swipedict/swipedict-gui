import { describe, expect, it } from 'vitest';
import { MAX_PER_PART_OF_SPEECH, normalizeHeadword, pickPracticeWords, splitMarkedText, stripMarkers } from '@/services/ai/practiceTextUtils';
import { feedbackMail } from '@/services/feedbackText';
import { normalizeSearchText, stripRomanianInflection, stripRomanianVerbMarker } from '@/utils/textUtils';

describe('search', () => {
  it('finds words typed without their special letters', () => {
    expect(normalizeSearchText('Straße')).toBe('strasse');
    expect(normalizeSearchText('Übung')).toBe('uebung');
    expect(normalizeSearchText(' Mâine și țară ')).toBe('maine si tara');
    expect(normalizeSearchText('ţară')).toBe(normalizeSearchText('țară'));
    expect(normalizeSearchText(undefined)).toBe('');
  });

  it('gets from a form in a book to the headword', () => {
    expect(stripRomanianInflection('cainelui')).toBe('caine');
    expect(stripRomanianInflection('nor')).toBe('nor');
    expect(['a pleca', 'a se spala', 'a-si aminti', 'casa'].map(stripRomanianVerbMarker)).toEqual(['pleca', 'spala', 'aminti', 'casa']);
  });
});

describe('practice words', () => {
  it('treats cedilla and comma letters as the same word', () => {
    expect(normalizeHeadword('Aşa ')).toBe(normalizeHeadword('așa'));
  });

  it('takes each word once and mixes the parts of speech', () => {
    const words = [
      ...['că', 'că', 'dar', 'sau', 'deci', 'ori'].map(headword => ({ headword, partOfSpeech: 'conjunction' })),
      { headword: 'casă', partOfSpeech: 'noun' }, { headword: 'masă', partOfSpeech: 'noun' },
    ];
    const picked = pickPracticeWords(words, 5);
    expect(picked).toEqual(expect.arrayContaining(['casă', 'masă']));
    expect(picked.filter(word => ['că', 'dar', 'sau', 'deci', 'ori'].includes(word))).toHaveLength(MAX_PER_PART_OF_SPEECH);
    expect(new Set(picked).size).toBe(5);
  });

  it('splits marked text and drops stray brackets', () => {
    expect(splitMarkedText('Un [[cot]] mare]].')).toEqual([
      { text: 'Un ', isPracticeWord: false }, { text: 'cot', isPracticeWord: true }, { text: ' mare.', isPracticeWord: false },
    ]);
    expect(stripMarkers('Un [[cot]].')).toBe('Un cot.');
  });
});

describe('mails to the owner', () => {
  const dictionaryPath = 'ms-de-ro';

  it('says what kind it is, and leaves out an empty note', () => {
    expect(feedbackMail({ type: 'correction', dictionaryPath, wordId: 'ms-de-ro-aber', correctionData: '-a\n+b', notes: ' so ' }))
      .toEqual({ subject: 'ms-de-ro-aber', text: 'Korrektur\n\nAnmerkung: so\n\n-a\n+b' });
    expect(feedbackMail({ type: 'proposal', dictionaryPath, sourceText: 'Haus', targetText: 'casă', notes: '' }))
      .toEqual({ subject: 'wortvorschlag', text: 'Wortvorschlag\n\nHaus = casă' });
    expect(feedbackMail({ type: 'aiReport', dictionaryPath, source: 'conversation', content: 'Bună!', notes: '' }))
      .toEqual({ subject: 'ki-meldung-conversation', text: 'Gemeldete KI-Antwort\n\nBună!' });
  });
});
