import { getSrsData, markCardAsIntroduced, saveReview } from './db';
import type { SrsData, SrsRating } from '@/types';
import { DAY_MS, GRADE, daysUntilDue, memoryAfter } from './memoryModel';
import { INITIAL_EASE_FACTOR, LEARNING_STEPS_MINUTES, LEECH_THRESHOLD, RELEARNING_STEPS_MINUTES } from './srsConstants';

const MINUTE_MS = 60 * 1000;
/** Words learned together would otherwise come back together for ever. */
const SPREAD = 0.05;

/** Minutes until a word being learned is asked again; null once it has been recalled often enough. */
function learningWait(steps: number[], step: number, rating: SrsRating): number | null {
    if (rating === 'again') return steps[0];
    if (rating === 'easy') return null;
    if (rating === 'good') return steps[step + 1] ?? null;
    // "Hard" repeats the step; on the first one it waits between this and the next.
    return step > 0 ? steps[Math.min(step, steps.length - 1)] : (steps[0] + (steps[1] ?? steps[0] * 2)) / 2;
}

/** The card after an answer: a few recalls within the session first, then days by the memory model. */
function afterAnswer(card: SrsData, rating: SrsRating, now: number): SrsData {
    const isForgotten = card.state === 'review' && rating === 'again';
    const isRelearning = isForgotten || card.state === 'lapsed';
    const memory = memoryAfter(card, rating, now);
    const lapses = (card.lapses || 0) + (isForgotten ? 1 : 0);
    const answered: SrsData = {
        ...card,
        memory: { ...memory, at: now },
        reps: (card.reps ?? 0) + 1,
        lapses,
        lastReviewDate: now,
        // Set once, on the review that crosses the threshold. Callers compare with the card before
        // it, so the user is told exactly once.
        isLeech: card.isLeech || lapses >= LEECH_THRESHOLD || undefined,
    };

    const step = card.learningStep || 0;
    const wait = card.state === 'review' && !isForgotten ? null
        : learningWait(isRelearning ? RELEARNING_STEPS_MINUTES : LEARNING_STEPS_MINUTES, step, rating);
    if (wait !== null) {
        return {
            ...answered,
            state: isRelearning ? 'lapsed' : 'learning',
            learningStep: rating === 'again' ? 0 : rating === 'good' ? step + 1 : step,
            interval: 0,
            nextReviewDate: now + wait * MINUTE_MS,
        };
    }
    const days = daysUntilDue(memory);
    const spread = days < 3 ? 1 : 1 + SPREAD * (2 * Math.random() - 1);
    return {
        ...answered,
        state: 'review',
        learningStep: 0,
        interval: Math.round(days * 100) / 100,
        nextReviewDate: now + days * spread * DAY_MS,
    };
}

/** For a word newly marked as KEEP. */
export function createInitialSrsData(dictionaryPath: string, wordId: string): SrsData {
    return {
        dictionaryPath,
        wordId,
        nextReviewDate: Date.now(), // due at once
        interval: 0,
        easeFactor: INITIAL_EASE_FACTOR,
        lapses: 0,
        reps: 0,
        state: 'new',
        learningStep: 0,
        lastReviewDate: undefined
    };
}

/** Processes an answer: updates the card and adds the answer to the review history. */
export async function answerCard(dictionaryPath: string, wordId: string, rating: SrsRating): Promise<SrsData> {
    // Missing if a word is reviewed without ever having been marked KEEP.
    const card = await getSrsData(wordId) ?? createInitialSrsData(dictionaryPath, wordId);

    // First answer to a brand-new card: this is the moment it counts against the daily
    // new-card quota — not when the session merely selected it (see getDueSrsCardsForSession).
    if (card.state === 'new') await markCardAsIntroduced(wordId, dictionaryPath);

    const now = Date.now();
    const answered = afterAnswer(card, rating, now);
    await saveReview(answered, { wordId, reviewedAt: now, grade: GRADE[rating], state: card.state });
    return answered;
}
