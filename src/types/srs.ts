/**
 * Anti-corruption adapter for data crossing in from outside: older backups keyed records as
 * `<dictionaryPath>_<wordId>`, which duplicated the package prefix already inside every wordId
 * and coupled identity to provisioning. Callers normalise at the boundary — on import — so the
 * domain itself never sees a composite key and needs no notion of a "legacy" id.
 *
 * Neither dictionary paths nor wordIds contain an underscore, so the first one is unambiguously
 * the separator. Current ids pass through untouched, making this safe to apply repeatedly.
 */
export function wordIdFromLegacyKey(key: string): string {
    const separator = key.indexOf('_');
    return separator === -1 ? key : key.slice(separator + 1);
}

export interface SrsData {
    /** Primary key. wordIds are authored globally unique (`<package>-<headword>`), so this is
     *  the whole identity of a card — there is no second, derived id to keep in sync. */
    wordId: string;
    /** Which dictionary this card came from. Descriptive only: never part of the identity, so
     *  re-pathing or retiring a dictionary cannot orphan a single review record. */
    dictionaryPath: string;
    nextReviewDate: number;
    /** Days between the last review and the next; 0 while the word is being learned. */
    interval: number;
    /** Only for cards from before 2026-12-27: their `memory` is worked out from it. */
    easeFactor: number;
    /** What is remembered of the word, as of the review at `at` (= lastReviewDate). */
    memory?: MemoryState & { at: number };
    /** Answers so far, counted since 2026-12-27. */
    reps?: number;
    /** How often it was forgotten after having been known. */
    lapses: number;
    state: 'new' | 'learning' | 'review' | 'lapsed';
    learningStep: number;
    lastReviewDate?: number;
    /** Set once `lapses` reaches LEECH_THRESHOLD. Not indexed — no Dexie migration needed. */
    isLeech?: boolean;
}

/** FSRS-7, see memoryModel.ts. */
export interface MemoryState {
    /** How long the memory lasts, in days. */
    stability: number;
    /** The same for what was learned within a day. */
    stabilityFast: number;
    /** 1 (easy) to 10. */
    difficulty: number;
}

/** One answer. Not used for scheduling yet: from the history FSRS can work out parameters of one's own. */
export interface ReviewLogEntry {
    wordId: string;
    reviewedAt: number;
    /** 1 again, 2 hard, 3 good, 4 easy. */
    grade: 1 | 2 | 3 | 4;
    /** Of the card before the answer. */
    state: SrsData['state'];
}

export type SrsRating = 'again' | 'hard' | 'good' | 'easy';