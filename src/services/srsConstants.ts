// --- Configuration for the SRS Algorithm ---

/** The absolute minimum ease factor a card can have. */
export const MIN_EASE_FACTOR = 1.3;

/** The default ease factor assigned to new cards. */
export const INITIAL_EASE_FACTOR = 2.5;

/** The sequence of intervals (in minutes) for cards in the initial learning phase. */
export const LEARNING_STEPS_MINUTES = [1, 10];

/** The first interval (in days) assigned to a card after it graduates from the learning phase. */
export const INITIAL_INTERVAL_DAYS = 1;

/** A multiplier applied to the interval when a card is rated "Easy". */
export const EASY_BONUS = 1.3;

/** A multiplier applied to the interval when a card is rated "Hard" (as in SM-2, instead of the ease). */
export const HARD_INTERVAL_FACTOR = 1.2;

/** The interval (in days) at which a card is considered "mature". */
export const MATURE_INTERVAL_DAYS = 21;

/**
 * Number of lapses after which a card is flagged as a "leech" — a word that keeps being
 * forgotten and is soaking up review time. Matches Anki's default threshold.
 *
 * Flagging is deliberately non-destructive: the card is NOT suspended, because there is no
 * UI to bring a suspended card back. It is surfaced in the learning summary so the user can
 * act on it (add a drawing, image or mnemonic from the detail view).
 */
export const LEECH_THRESHOLD = 8;

/**
 * Ease factor below which a card in the `review` state counts as "struggling".
 *
 * Ease starts at INITIAL_EASE_FACTOR (2.5) and drops 0.15 per "hard" and 0.20 per lapse, so 2.0
 * means the card has been failed or found hard roughly three times. Cards still in `learning` or
 * `lapsed` are struggling by definition and do not need this test.
 *
 * Deliberately looser than LEECH_THRESHOLD: a leech is a card that has already gone badly wrong
 * eight times, whereas this is meant to catch trouble early enough to still be worth drilling.
 */
export const STRUGGLING_EASE_THRESHOLD = 2.0;