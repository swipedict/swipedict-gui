import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDirectionRepeater, stickDirection } from '@/services/controllerKeys';
import { hasNintendoLetters, readButtons, readDirection, readableGamepadName, type PadSnapshot } from '@/services/controllerLayout';

const MICRO = '8BitDo Micro gamepad (Vendor: 2dc8 Product: 9020)';
const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const pad = (id: string, mapping: string, pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): PadSnapshot => ({
  id, mapping: mapping as GamepadMappingType, axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
});
const hat = (value: number) => [0, 0, 0, 0, 0, 0, 0, 0, 0, value];

describe('8BitDo Micro in mode D', () => {
  it('uses raw numbers on desktop and the standard order on Android', () => {
    expect([...readButtons(pad(MICRO, '', [6, 7]), false)]).toEqual(['l', 'r']);
    expect([...readButtons(pad(MICRO, '', [4, 5]), true)]).toEqual(['l', 'r']);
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

it('treats both shoulder buttons of a side as one', () => {
  expect([...readButtons(pad(MICRO, '', [8]), false)]).toEqual(['l']);
  expect([...readButtons(pad(MICRO, '', [9]), false)]).toEqual(['r']);
  expect([...readButtons(pad(XBOX, 'standard', [6]), false)]).toEqual(['l']);
  expect([...readButtons(pad(XBOX, 'standard', [5, 7]), false)]).toEqual(['r']);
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
