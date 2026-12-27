import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewLogEntry, SrsData } from '@/types';

const saved = new Map<string, SrsData>();
const history: ReviewLogEntry[] = [];
const introduced = vi.fn();
vi.mock('@/services/db', () => ({
  getSrsData: async (id: string) => saved.get(id),
  saveReview: async (card: SrsData, answer: ReviewLogEntry) => { saved.set(card.wordId, card); history.push(answer); },
  markCardAsIntroduced: async (id: string) => introduced(id),
}));

const { answerCard, createInitialSrsData } = await import('@/services/srsService');
const { recallProbability } = await import('@/services/memoryModel');
const { askedSide, hardestFirst, isStrugglingCard, lastLearned } = await import('@/services/srsCards');
const { LEECH_THRESHOLD, MAX_INTERVAL_DAYS, MIN_EASE_FACTOR, TARGET_RECALL } = await import('@/services/srsConstants');

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
type Rating = 'again' | 'hard' | 'good' | 'easy';
const answer = (rating: Rating) => answerCard('ms-de-ro', 'w', rating);
const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);
/** Answers one after the other, each when the word is due. */
async function answers(...ratings: Rating[]) {
  let card = saved.get('w')!;
  for (const rating of ratings) {
    if (card) wait(Math.max(0, card.nextReviewDate - Date.now()));
    card = await answer(rating);
  }
  return card;
}
/** A card as the rules before 2026-12-27 left it, just due. */
const oldCard = (over: Partial<SrsData> = {}) => {
  const interval = over.interval ?? 10;
  const card = { ...createInitialSrsData('ms-de-ro', 'w'), state: 'review', interval, lastReviewDate: Date.now() - interval * DAY, ...over } as SrsData;
  delete card.reps;
  saved.set('w', card);
  return card;
};

beforeEach(() => {
  saved.clear();
  history.length = 0;
  introduced.mockClear();
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  vi.spyOn(Math, 'random').mockReturnValue(0.5); // no spreading of the due dates
});

describe('learning a new word', () => {
  it('takes two recalls in the session, then days that grow', async () => {
    const first = await answer('good');
    expect(first).toMatchObject({ state: 'learning', interval: 0, nextReviewDate: Date.now() + 10 * MINUTE });
    const second = await answers('good');
    expect(second.state).toBe('review');
    const intervals = [second.interval];
    for (let i = 0; i < 3; i++) intervals.push((await answers('good')).interval);
    expect(intervals.map(Math.round)).toEqual([4, 16, 44, 112]);
  });

  it('asks again within the session until it is recalled, which is not forgetting', async () => {
    expect(await answers('again')).toMatchObject({ state: 'learning', lapses: 0, nextReviewDate: Date.now() + MINUTE });
    expect(await answers('again', 'hard')).toMatchObject({ state: 'learning', learningStep: 0 });
    expect((await answers('good', 'good')).interval).toBeLessThan(2);
  });

  it('lets a word one already knows go at once', async () => {
    expect(await answer('easy')).toMatchObject({ state: 'review' });
  });

  it('counts against the daily quota once, on the first answer', async () => {
    await answers('again', 'good');
    expect(introduced).toHaveBeenCalledTimes(1);
  });
});

describe('reviewing a word', () => {
  const known = async (rating: Rating) => { saved.clear(); await answers('good', 'good', 'good'); return answers(rating); };

  it('spaces hard < good < easy', async () => {
    const [hard, good, easy] = [await known('hard'), await known('good'), await known('easy')].map(card => card.interval);
    expect(hard).toBeGreaterThan(1);
    expect(good).toBeGreaterThan(hard);
    expect(easy).toBeGreaterThan(good);
  });

  it('is due when the word would be recalled with the wanted probability', async () => {
    const card = await answers('good', 'good', 'good');
    expect(recallProbability(card, Date.now() + card.interval * DAY)).toBeCloseTo(TARGET_RECALL, 2);
    expect(recallProbability(createInitialSrsData('ms-de-ro', 'w'), Date.now())).toBeNull();
  });

  it('hardly postpones a word practised ahead of time, but rewards one recalled late', async () => {
    const before = await answers('good', 'good', 'good', 'good');
    wait(DAY);
    const early = await answer('good');
    expect(early.nextReviewDate - before.nextReviewDate).toBeLessThan(0.3 * before.interval * DAY);
    saved.clear();
    const onTime = (await answers('good', 'good', 'good')).interval;
    saved.clear();
    await answers('good', 'good');
    wait(20 * DAY);
    expect((await answer('good')).interval).toBeGreaterThan(onTime * 1.5);
  });

  it('brings a forgotten word back in the session, then after a day', async () => {
    const forgotten = await known('again');
    expect(forgotten).toMatchObject({ state: 'lapsed', interval: 0, lapses: 1, nextReviewDate: Date.now() + 10 * MINUTE });
    expect(await answers('again')).toMatchObject({ state: 'lapsed', lapses: 1 }); // still the same lapse
    const back = await answers('good');
    expect(back.state).toBe('review');
    expect(back.interval).toBeLessThan(3);
  });

  it('never waits longer than the limit', async () => {
    const card = await answers('easy', 'easy', 'easy', 'easy', 'easy');
    expect(card.interval).toBe(MAX_INTERVAL_DAYS);
  });

  it('flags a leech when the threshold is reached, not before', async () => {
    oldCard({ lapses: LEECH_THRESHOLD - 2 });
    expect((await answers('again', 'good')).isLeech).toBeFalsy();
    expect((await answers('again')).isLeech).toBe(true);
  });

  it('keeps every answer', async () => {
    await answers('good', 'again', 'good');
    expect(history.map(({ grade, state }) => [grade, state])).toEqual([[3, 'new'], [1, 'learning'], [3, 'learning']]);
  });
});

describe('a card from before 2026-12-27', () => {
  it('goes on about where the old rules would have', async () => {
    for (const [interval, from, to] of [[2.5, 6, 30], [15.6, 35, 90], [97, 200, 365]]) {
      oldCard({ interval });
      const card = await answer('good');
      expect(card.interval, `after ${interval} days`).toBeGreaterThan(from);
      expect(card.interval, `after ${interval} days`).toBeLessThanOrEqual(to);
    }
  });

  it('is asked sooner if it was hard', async () => {
    oldCard({ interval: 10 });
    const usual = (await answer('good')).interval;
    oldCard({ interval: 10, easeFactor: 1.9, lapses: 3 });
    expect((await answer('good')).interval).toBeLessThan(usual / 2);
  });

  it('works in the middle of learning, too', async () => {
    oldCard({ state: 'learning', learningStep: 1, interval: 0 });
    expect((await answer('good')).state).toBe('review');
    oldCard({ state: 'lapsed', learningStep: 1, interval: 0, lapses: 2, easeFactor: 2.1 });
    expect((await answer('hard')).state).toBe('lapsed');
    expect((await answer('good')).state).toBe('review');
  });

  it('ignores a memory that a device with an older version has not kept up', async () => {
    const fresh = (await answers('good', 'good')).memory!;
    oldCard({ interval: 40 });
    const usual = (await answer('good')).interval;
    oldCard({ interval: 40, memory: fresh });
    expect((await answer('good')).interval / usual).toBeCloseTo(1, 1);
  });
});

it('calls a word a struggle while it is learned, or hard and not settled yet; never a new one', async () => {
  const card = createInitialSrsData('ms-de-ro', 'w');
  expect(isStrugglingCard(card)).toBe(false);
  expect(isStrugglingCard({ ...card, state: 'lapsed' })).toBe(true);
  expect(isStrugglingCard({ ...card, state: 'review' })).toBe(false);
  expect(isStrugglingCard({ ...card, state: 'review', easeFactor: MIN_EASE_FACTOR })).toBe(true);

  expect(isStrugglingCard(await answers('good', 'good', 'good'))).toBe(false);
  expect(isStrugglingCard(await answers('again', 'good'))).toBe(true);
  expect(isStrugglingCard(await answers('good', 'good', 'good', 'good', 'good', 'good'))).toBe(false);
});

it('sorts the hardest first, cards with and without a memory', () => {
  const card = (wordId: string, over: Partial<SrsData>) => ({ ...createInitialSrsData('ms-de-ro', wordId), ...over });
  const memory = (difficulty: number) => ({ stability: 5, stabilityFast: 5, difficulty, at: 0 });
  const cards = [card('usual', {}), card('hard', { memory: memory(8) }), card('easy', { memory: memory(1) }), card('forgotten', { lapses: 2 }), card('old hard', { easeFactor: 1.3 })];
  expect(cards.sort(hardestFirst).map(({ wordId }) => wordId)).toEqual(['forgotten', 'old hard', 'hard', 'usual', 'easy']);
});

it('finds what was learned last: the whole latest day, nothing if nothing was', () => {
  const at = (day: number, hour: number) => ({ lastReviewDate: new Date(2026, 11, day, hour).getTime() });
  const [never, before, morning, evening] = [{}, at(26, 23), at(27, 0), at(27, 20)];
  expect(lastLearned([never, before, evening, morning])).toEqual([evening, morning]);
  expect(lastLearned([never, before])).toEqual([before]);
  expect(lastLearned([never])).toEqual([]);
});

it('asks both sides in turn if wanted', () => {
  expect([0, 1, 2, undefined].map(reps => askedSide({ reps }, 'mixed'))).toEqual(['source', 'target', 'source', 'source']);
  expect(askedSide({ reps: 1 }, 'source')).toBe('source');
});
