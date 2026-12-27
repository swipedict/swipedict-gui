import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDirectionRepeater, stickDirection } from '@/services/controllerKeys';
import { hasNintendoLetters, readButtons, readDirection, readableGamepadName, type PadSnapshot } from '@/services/controllerLayout';
import { gamepadHasNintendoLetters } from '@/services/gamepadService';
import { isRevealKey, letterForRating, ratingForKey } from '@/services/padRatings';

const MICRO = '8BitDo Micro gamepad (Vendor: 2dc8 Product: 9020)';
const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const pad = (id: string, mapping: string, pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): PadSnapshot => ({
  id, mapping: mapping as GamepadMappingType, axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
});
const hat = (value: number) => [0, 0, 0, 0, 0, 0, 0, 0, 0, value];

describe('8BitDo Micro in mode D', () => {
  it('uses raw numbers on desktop and the standard order on Android', () => {
    expect([...readButtons(pad(MICRO, '', [6, 7, 8, 9]), false)]).toEqual(['l', 'r', 'l2', 'r2']);
    expect([...readButtons(pad(MICRO, '', [4, 5, 6, 7]), true)]).toEqual(['l', 'r', 'l2', 'r2']);
    expect([...readButtons(pad(MICRO, '', [3]), false)]).toEqual(['x']);
    expect([...readButtons(pad(MICRO, '', [3]), true)]).toEqual(['y']);
  });

  it('reads the d-pad from the hat axis, and nothing while it is released', () => {
    const at = (value: number) => readDirection(pad(MICRO, '', [], hat(value)), false);
    expect([-1, -3 / 7, 1 / 7, 5 / 7].map(at)).toEqual(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']);
    expect([1.2857, 3.2857, 0].map(at)).toEqual([null, null, null]);
  });

  it('is named by its letters; other pads by position', () => {
    expect(hasNintendoLetters(pad(MICRO, ''))).toBe(true);
    expect(hasNintendoLetters(pad(XBOX, 'standard'))).toBe(false);
  });
});

it('reads d-pad buttons and the stick of a standard pad', () => {
  expect(readDirection(pad(XBOX, 'standard', [15]), false)).toBe('ArrowRight');
  expect(readDirection(pad(XBOX, 'standard', [], [0, 0.9, 0, 0]), false)).toBe('ArrowDown');
  expect(readDirection(pad(XBOX, 'standard'), false)).toBeNull();
  expect(stickDirection(0.4, -0.3, 0.5)).toBeNull();
});

it('tells the two shoulder buttons of a side apart', () => {
  expect([...readButtons(pad(XBOX, 'standard', [4, 5]), false)]).toEqual(['l', 'r']);
  expect([...readButtons(pad(XBOX, 'standard', [6, 7]), false)]).toEqual(['l2', 'r2']);
});

it('ignores a trigger that is only touched', () => {
  const touched = pad(XBOX, 'standard');
  touched.buttons = touched.buttons.map((button, i) => i === 6 ? { pressed: true, value: 0.2 } : button);
  expect([...readButtons(touched, false)]).toEqual([]);
});

it('shortens the names browsers report', () => {
  expect(readableGamepadName(MICRO)).toBe('8BitDo Micro');
  expect(readableGamepadName('2dc8-9020-8BitDo Micro gamepad')).toBe('8BitDo Micro');
  expect(readableGamepadName(XBOX)).toBe('Xbox Wireless Controller');
});

describe('holding a direction', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('presses at once, repeats after a delay, and stops when released', () => {
    vi.useFakeTimers();
    const press = vi.fn();
    const repeater = createDirectionRepeater(press);
    repeater.hold('ArrowDown');
    repeater.hold('ArrowDown');
    expect(press).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(440);
    expect(press).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(170);
    expect(press).toHaveBeenCalledTimes(3);
    repeater.hold(null);
    vi.advanceTimersByTime(1000);
    expect(press).toHaveBeenCalledTimes(3);
  });
});

it('rates by where a letter lies: "again" left, "easy" right, "good" at the bottom', () => {
  const ratings = ['again', 'easy', 'good', 'hard'] as const; // left, right, bottom, top
  for (const [isNintendo, letters] of [[true, ['y', 'a', 'b', 'x']], [false, ['x', 'b', 'a', 'y']]] as const) {
    gamepadHasNintendoLetters.value = isNintendo;
    expect(ratings.map(letterForRating)).toEqual(letters);
    expect(letters.map(letter => ratingForKey(`Pad${letter.toUpperCase()}`))).toEqual(ratings);
  }
  expect(['PadSelect', 'PadR', 'a'].map(ratingForKey)).toEqual([undefined, undefined, undefined]);
});

it('rates by keyboard too, but a number only once the answer has been seen', () => {
  expect(['1', '2', '3', '4', 'Enter', ' ', 'Backspace'].map(ratingForKey)).toEqual(['again', 'hard', 'good', 'easy', 'good', 'good', 'again']);
  expect(['Enter', 'PadY', 'Delete', '3', 'p'].map(isRevealKey)).toEqual([true, true, true, false, false]);
});
