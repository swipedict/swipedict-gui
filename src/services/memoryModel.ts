/**
 * How well a word is remembered: FSRS-7, the Free Spaced Repetition Scheduler, with its published
 * default parameters (https://github.com/open-spaced-repetition). Three numbers describe the
 * memory of a word: how long it lasts (stability), the same for what was learned the same day
 * (stabilityFast), and how difficult the word is (1–10).
 *
 * Unlike the SM-2 rules used until 2026-12-27 it counts the time that really passed: practising
 * ahead of time hardly postpones a word, and one recalled long after it was due has proven more.
 */
import { FSRS7Algorithm, FSRS7_DEFAULT_WEIGHTS, FSRS7_MODEL_BOUNDS } from 'ts-fsrs/models/fsrs-7';
import type { MemoryState, SrsData, SrsRating } from '@/types';
import { INITIAL_EASE_FACTOR, LEARNING_STEPS_MINUTES, MAX_INTERVAL_DAYS, MIN_EASE_FACTOR, TARGET_RECALL } from './srsConstants';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const GRADE: Record<SrsRating, 1 | 2 | 3 | 4> = { again: 1, hard: 2, good: 3, easy: 4 };

const model = new FSRS7Algorithm(FSRS7_DEFAULT_WEIGHTS, FSRS7_MODEL_BOUNDS);

/**
 * The memory of a card from before 2026-12-27, which has an interval and an ease but no history.
 * It is replayed the way the old rules must have got there: the times it was forgotten, the steps
 * of the first session, then intervals growing by the ease up to the present one.
 */
function rebuiltMemory(card: SrsData): MemoryState | null {
    if (card.state === 'new') return null;
    let memory: MemoryState | null = null;
    const answer = (days: number, rating: SrsRating) => { memory = model.next_state(memory, memory ? days : 0, GRADE[rating]); };

    for (let i = 0; i < Math.min(card.lapses || 0, 20); i++) answer(1, 'again');
    if (card.state === 'review') {
        for (const minutes of LEARNING_STEPS_MINUTES) answer(minutes / (24 * 60), 'good');
        const growth = Math.max(MIN_EASE_FACTOR, card.easeFactor || INITIAL_EASE_FACTOR);
        for (let days = 1; days < card.interval * 0.99; days *= growth) answer(days, 'good');
    } else if (card.learningStep > 0 || !memory) {
        answer(1 / (24 * 60), 'good');
    }
    return memory;
}

/** A device still running an older version answers without the model; its stale memory is not used. */
function memoryOf(card: SrsData): MemoryState | null {
    return card.memory && card.memory.at === card.lastReviewDate ? card.memory : rebuiltMemory(card);
}

function daysSinceReview(card: SrsData, now: number): number {
    return Math.max(0, now - (card.lastReviewDate ?? now)) / DAY_MS;
}

export function memoryAfter(card: SrsData, rating: SrsRating, now: number): MemoryState {
    const { stability, stabilityFast, difficulty } = model.next_state(memoryOf(card), daysSinceReview(card, now), GRADE[rating]);
    return { stability, stabilityFast, difficulty };
}

/** Days until the word would be recalled with a probability of only TARGET_RECALL. */
export function daysUntilDue(memory: MemoryState): number {
    return Math.min(MAX_INTERVAL_DAYS, Math.max(1, model.next_interval(memory, TARGET_RECALL)));
}

/** How likely the word is known right now, 0 to 1. Null for a word never asked. */
export function recallProbability(card: SrsData, now: number): number | null {
    const memory = memoryOf(card);
    return memory && model.curve(daysSinceReview(card, now), memory).retrievability;
}
