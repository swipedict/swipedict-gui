/**
 * The four letters of a gamepad as ratings, by where they lie: "again" left and "easy" right, like
 * the buttons on the screen. By letter it would be upside down on one maker's pad or the other's.
 */
import type { SrsRating } from '@/types';
import type { PadButton } from './controllerLayout';
import { padLetters } from './gamepadService';

/** In the order of padLetters: top, left, right, bottom. */
const BY_POSITION: SrsRating[] = ['hard', 'again', 'easy', 'good'];

export function letterForRating(rating: SrsRating): PadButton {
    return padLetters.value[BY_POSITION.indexOf(rating)];
}

/** From the name a gamepad button arrives with ("PadA"); undefined for any other key. */
export function ratingForPadKey(key: string): SrsRating | undefined {
    return BY_POSITION[padLetters.value.findIndex(letter => key === `Pad${letter.toUpperCase()}`)];
}
