import { describe, expect, it } from 'vitest';
import { buildOptions, pickDistractors, pickRoundCards, ratingForAnswer, type QuizCard, type QuizEntry } from '@/services/quiz/listeningQuiz';
import { buildClozeQuestions } from '@/services/quiz/storyCloze';

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const cards = (prefix: string, count: number, over: Partial<QuizCard>): QuizCard[] =>
  Array.from({ length: count }, (_, i) => ({ wordId: prefix + i, state: 'review', lapses: 0, easeFactor: 2.5, nextReviewDate: NOW + DAY, ...over }));

describe('choosing a round', () => {
  const all = [
    ...cards('struggling', 4, { state: 'lapsed' }), ...cards('due', 5, { nextReviewDate: NOW - 1 }),
    ...cards('reviewed', 6, {}), ...cards('new', 3, { state: 'new' }),
  ];
  const isStruggling = (card: QuizCard) => card.state === 'lapsed';

  it('asks struggling and due words first, new ones last', () => {
    const ids = pickRoundCards(all, { isStruggling, asked: new Set(), now: NOW }).map(card => card.wordId);
    expect(ids).toHaveLength(10);
    expect(ids.filter(id => /^(struggling|due)/.test(id))).toHaveLength(9);
    expect(ids.some(id => id.startsWith('new'))).toBe(false);
  });

  it('brings unasked words first in the next round and tops up with struggling ones', () => {
    const first = pickRoundCards(all, { isStruggling, asked: new Set(), now: NOW });
    const asked = new Set(first.map(card => card.wordId));
    const second = pickRoundCards(all, { isStruggling, asked, now: NOW });
    expect(second.filter(card => !asked.has(card.wordId))).toHaveLength(8);
    expect(second.filter(card => asked.has(card.wordId)).every(isStruggling)).toBe(true);
  });
});

describe('answers offered', () => {
  const entry = (id: string, heard: string, meaning: string, partOfSpeech = 'conjunction'): QuizEntry => ({ id, heard, meaning, partOfSpeech, tags: [] });
  const that = entry('1', 'că', 'dass');
  const pool = [that, entry('2', 'că', 'da'), entry('3', 'și', 'und'), entry('4', 'sau', 'oder'), entry('5', 'dar', 'aber'), entry('6', 'casă', 'Haus', 'noun')];

  it('never offers another right meaning of the same word', () => {
    for (let i = 0; i < 30; i++) expect(pickDistractors(that, pool)).not.toContain('da');
  });

  it('prefers the same part of speech, and marks the right answer', () => {
    expect(pickDistractors(that, pool).sort()).toEqual(['aber', 'oder', 'und']);
    const { options, correctIndex } = buildOptions(that, pool);
    expect(options).toHaveLength(4);
    expect(options[correctIndex]).toBe('dass');
  });
});

it('rates a quiz answer only where the word is really being learned', () => {
  const [due] = cards('d', 1, { nextReviewDate: NOW - 1 });
  const [later] = cards('l', 1, {});
  const [fresh] = cards('n', 1, { state: 'new' });
  expect(ratingForAnswer(due, true, NOW)).toBe('good');
  expect(ratingForAnswer(later, true, NOW)).toBeNull();
  expect(ratingForAnswer(later, false, NOW)).toBe('again');
  expect(ratingForAnswer(fresh, false, NOW)).toBeNull();
});

describe('gaps in a story', () => {
  it('blanks every use of the asked word in the sentence', () => {
    const questions = buildClozeQuestions([{ text: 'Un [[cot]] și alt [[Cot]] lângă [[vultur]].' }]);
    expect(questions).toHaveLength(2);
    expect(questions[0].parts.filter(part => part.kind === 'gap')).toHaveLength(2);
    expect(questions[0].options[questions[0].correctIndex]).toBe('cot');
    expect(questions[0].options.every(option => option === option.toLowerCase())).toBe(true);
  });

  it('makes no quiz from fewer than two practised words', () => {
    expect(buildClozeQuestions([{ text: 'Doar [[cot]] aici.' }, { text: 'Și [[cot]] iar.' }])).toEqual([]);
    expect(buildClozeQuestions([{ text: 'Fără cuvinte.' }])).toEqual([]);
  });
});
