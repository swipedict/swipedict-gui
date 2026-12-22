import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SrsData } from '@/types';

const saved = new Map<string, SrsData>();
const introduced = vi.fn();
vi.mock('@/services/db', () => ({
  getSrsData: async (id: string) => saved.get(id),
  saveSrsData: async (card: SrsData) => { saved.set(card.wordId, card); },
  markCardAsIntroduced: async (id: string) => introduced(id),
}));

const { answerCard, createInitialSrsData, isStrugglingCard } = await import('@/services/srsService');
const { INITIAL_EASE_FACTOR, LEECH_THRESHOLD, MIN_EASE_FACTOR } = await import('@/services/srsConstants');

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const answer = (rating: 'again' | 'hard' | 'good' | 'easy') => answerCard('ms-de-ro', 'w', rating);
const reviewCard = (over: Partial<SrsData> = {}) =>
  saved.set('w', { ...createInitialSrsData('ms-de-ro', 'w'), state: 'review', interval: 10, ...over });

beforeEach(() => {
  saved.clear();
  introduced.mockClear();
  vi.useFakeTimers({ now: 1_800_000_000_000 });
});

describe('learning a new word', () => {
  it('takes two good answers to graduate to a one-day interval', async () => {
    const first = await answer('good');
    expect(first.state).toBe('learning');
    expect(first.nextReviewDate - Date.now()).toBeGreaterThanOrEqual(10 * MINUTE);
    const second = await answer('good');
    expect(second).toMatchObject({ state: 'review', interval: 1 });
    expect(second.nextReviewDate - Date.now()).toBeGreaterThanOrEqual(DAY);
  });

  it('counts against the daily quota once, on the first answer', async () => {
    await answer('again');
    await answer('good');
    expect(introduced).toHaveBeenCalledTimes(1);
  });
});

describe('reviewing a word', () => {
  it('spaces hard < good < easy, always longer than before', async () => {
    const next: Record<string, number> = {};
    for (const rating of ['hard', 'good', 'easy'] as const) {
      reviewCard();
      next[rating] = (await answer(rating)).interval;
    }
    expect(next.hard).toBe(12);
    expect(next.good).toBe(25);
    expect(next.easy).toBeGreaterThan(next.good);
  });

  it('sends a forgotten word back to the first step', async () => {
    reviewCard();
    const card = await answer('again');
    expect(card).toMatchObject({ state: 'lapsed', interval: 0, learningStep: 0, lapses: 1 });
    expect(card.easeFactor).toBeCloseTo(INITIAL_EASE_FACTOR - 0.2);
    expect(card.nextReviewDate - Date.now()).toBeLessThan(2 * MINUTE);
  });

  it('never drops the ease below its floor', async () => {
    reviewCard({ easeFactor: MIN_EASE_FACTOR });
    expect((await answer('again')).easeFactor).toBe(MIN_EASE_FACTOR);
  });

  it('flags a leech when the threshold is reached, not before', async () => {
    reviewCard({ lapses: LEECH_THRESHOLD - 2 });
    expect((await answer('again')).isLeech).toBeFalsy();
    expect((await answer('again')).isLeech).toBe(true);
  });
});

it('calls a word a struggle while it is relearned or its ease is low, never a new one', () => {
  const card = createInitialSrsData('ms-de-ro', 'w');
  expect(isStrugglingCard(card)).toBe(false);
  expect(isStrugglingCard({ ...card, state: 'lapsed' })).toBe(true);
  expect(isStrugglingCard({ ...card, state: 'review' })).toBe(false);
  expect(isStrugglingCard({ ...card, state: 'review', easeFactor: MIN_EASE_FACTOR })).toBe(true);
});
