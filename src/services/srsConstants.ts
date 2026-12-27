// --- Configuration of the spaced repetition ---

/**
 * A word is asked again when you would still know it with this probability. Lower means fewer
 * reviews and more forgotten words. FSRS suggests 0.9; a little more here, because its parameters
 * are those of the average Anki user, not yours, and because words are for speaking.
 */
export const TARGET_RECALL = 0.93;

/** Nothing stays away longer than this, however sure the model is. */
export const MAX_INTERVAL_DAYS = 365;

/** Waits (in minutes) within the first session: a new word is recalled twice before it leaves it. */
export const LEARNING_STEPS_MINUTES = [1, 10];

/** The same for a word that was known and then forgotten. */
export const RELEARNING_STEPS_MINUTES = [10];

/** The interval (in days) at which a card is considered "mature". */
export const MATURE_INTERVAL_DAYS = 21;

/**
 * Number of times a known word was forgotten after which it is flagged as a "leech", soaking up
 * review time. Matches Anki's default threshold.
 *
 * Flagging is deliberately non-destructive: the card is NOT suspended, because there is no
 * UI to bring a suspended card back. It is surfaced in the learning summary so the user can
 * act on it (add a drawing, image or mnemonic from the detail view).
 */
export const LEECH_THRESHOLD = 8;

/** The ease of a card from before 2026-12-27 that was never hard. See `rebuiltMemory`. */
export const INITIAL_EASE_FACTOR = 2.5;
export const MIN_EASE_FACTOR = 1.3;
