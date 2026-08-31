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
    interval: number;
    easeFactor: number;
    lapses: number;
    state: 'new' | 'learning' | 'review' | 'lapsed';
    learningStep: number;
    lastReviewDate?: number;
    /** Set once `lapses` reaches LEECH_THRESHOLD. Not indexed — no Dexie migration needed. */
    isLeech?: boolean;
}
export type SrsRating = 'again' | 'hard' | 'good' | 'easy';