/**
 * How the listening mode reads by itself. Kept on this device and not in AppSettings: those travel
 * in the backup, and "wait for a key", chosen at a computer, would then silence the phone in your
 * pocket.
 */

/** Silence after each line in seconds, or 'key' to wait for a key press. */
export const PAUSE_OPTIONS = [0.5, 2, 4, 8, 'key'] as const;
/** How many examples follow a word, each with its translation. Most words have four, some twenty. */
export const EXAMPLE_OPTIONS = [0, 1, 2, 3, 4, 5, 'all'] as const;

export interface ListeningSettings {
    pause: (typeof PAUSE_OPTIONS)[number];
    examples: (typeof EXAMPLE_OPTIONS)[number];
}

const STORAGE_KEY = 'swipedict_listeningMode';

/** `earlierPause`: the pause was one of the AppSettings until 2026-12-26 and is taken over from there. */
export function loadListeningSettings(earlierPause?: unknown): ListeningSettings {
    let saved: Partial<Record<keyof ListeningSettings, unknown>> = {};
    try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
    } catch {
        // Unreadable or no access (Safari private mode): the defaults do.
    }
    return {
        pause: PAUSE_OPTIONS.find(option => option === (saved.pause ?? earlierPause)) ?? 2,
        examples: EXAMPLE_OPTIONS.find(option => option === saved.examples) ?? 2,
    };
}

export function saveListeningSettings(settings: ListeningSettings) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
        console.warn('Listening mode settings could not be stored; they will reset on reload.');
    }
}
