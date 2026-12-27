/**
 * Which key rates a card, for the review and for practising hard words.
 *
 * The four letters of a gamepad count by where they lie: "again" left and "easy" right, like the
 * buttons on the screen. By letter it would be upside down on one maker's pad or the other's.
 */
import type { SrsRating } from '@/types';
import type { PadButton } from './controllerLayout';
import { padLetters } from './gamepadService';

/** In the order of padLetters: top, left, right, bottom. */
const BY_POSITION: SrsRating[] = ['hard', 'again', 'easy', 'good'];

export function letterForRating(rating: SrsRating): PadButton {
    return padLetters.value[BY_POSITION.indexOf(rating)];
}

const KEYBOARD: Record<string, SrsRating> = {
    1: 'again', 2: 'hard', 3: 'good', 4: 'easy',
    Backspace: 'again', Delete: 'again', Enter: 'good', ' ': 'good',
};

/** Undefined for a key that does not rate. The gamepad's letters arrive as "PadA" and so on. */
export function ratingForKey(key: string): SrsRating | undefined {
    return KEYBOARD[key] ?? BY_POSITION[padLetters.value.findIndex(letter => key === `Pad${letter.toUpperCase()}`)];
}

/** The same keys first reveal the card. Not the numbers: they rate only what has been seen. */
export function isRevealKey(key: string): boolean {
    return !!ratingForKey(key) && !/^[1-4]$/.test(key);
}
