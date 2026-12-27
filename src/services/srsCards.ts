/**
 * What can be told from a card without the memory model: which side is asked, whether it gives
 * trouble, which one is harder. Free of runtime imports beyond constants.
 */
import type { AppSettings, SrsData } from '@/types';
import { INITIAL_EASE_FACTOR, LEECH_THRESHOLD, MIN_EASE_FACTOR } from './srsConstants';

/** From this difficulty (1–10) on a word was forgotten or found hard more than once … */
const HARD_FROM = 7;
/** … and it gives trouble until the memory of it lasts this long. */
const SETTLED_AFTER_DAYS = 14;
/** Cards not answered since 2026-12-27 have only an ease. Below this they had failed about three times. */
const HARD_EASE = 2.0;

/**
 * Which side is asked. "mixed" alternates from one answer to the next: recalling the foreign word
 * trains speaking, recognising it trains understanding.
 */
export function askedSide(card: Pick<SrsData, 'reps'>, setting: AppSettings['srsQuestionSide']): 'source' | 'target' {
    if (setting === 'source' || setting === 'target') return setting;
    return (card.reps ?? 0) % 2 === 0 ? 'source' : 'target';
}

/** Not known yet, or forgotten: it comes back within the session until it is recalled. */
export function isBeingLearned(card: Pick<SrsData, 'state'>): boolean {
    return card.state === 'learning' || card.state === 'lapsed';
}

/**
 * Whether a card is actively giving the learner trouble: being learned, or a hard word whose memory
 * is still short. `new` cards never qualify: you cannot be failing a word you have not been asked yet.
 *
 * Shared so the practice queue, the dialogue generator and the summary count cannot disagree
 * about what "struggling" means.
 */
export function isStrugglingCard(card: Pick<SrsData, 'state' | 'memory' | 'easeFactor'>): boolean {
    if (isBeingLearned(card)) return true;
    if (card.state !== 'review') return false;
    if (!card.memory) return card.easeFactor < HARD_EASE;
    return card.memory.difficulty >= HARD_FROM && card.memory.stability < SETTLED_AFTER_DAYS;
}

/** Forgotten again and again. By the count, too: some crossed it before the mark existed. */
export function isLeech(card: Pick<SrsData, 'isLeech' | 'lapses'>): boolean {
    return !!card.isLeech || card.lapses >= LEECH_THRESHOLD;
}

/** The cards of the latest day on which anything was answered. */
export function lastLearned<T extends Pick<SrsData, 'lastReviewDate'>>(cards: T[]): T[] {
    const latest = cards.reduce((max, card) => Math.max(max, card.lastReviewDate ?? 0), 0);
    const day = new Date(latest).setHours(0, 0, 0, 0);
    return latest ? cards.filter(card => (card.lastReviewDate ?? 0) >= day) : [];
}

function difficultyOf(card: Pick<SrsData, 'memory' | 'easeFactor'>): number {
    // Only for sorting: the lowest ease next to the hardest cards, the usual one next to the average.
    return card.memory?.difficulty ?? 10 - 6.5 * (card.easeFactor - MIN_EASE_FACTOR) / (INITIAL_EASE_FACTOR - MIN_EASE_FACTOR);
}

/** For sorting: forgotten most often first, then the more difficult. */
export function hardestFirst(a: Pick<SrsData, 'lapses' | 'memory' | 'easeFactor'>, b: typeof a): number {
    return (b.lapses - a.lapses) || (difficultyOf(b) - difficultyOf(a));
}
