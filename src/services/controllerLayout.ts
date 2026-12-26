/**
 * Which button number is which button. No imports from the app, so it can be tested on its own.
 *
 * Browsers number buttons in the "standard" order for pads they know. Chrome on Android uses that
 * order for every pad, even where it reports no mapping (GamepadMappings.java). Elsewhere an
 * unknown pad arrives with the raw numbers of its hardware: 8BitDo pads in D mode, such as the
 * Micro (2dc8:9020), do. Their numbers are from SDL's gamecontrollerdb, same for the whole family.
 */
import { stickDirection } from './controllerKeys';

export type PadButton = 'a' | 'b' | 'x' | 'y' | 'l' | 'r' | 'select' | 'start';
export type PadDirection = 'up' | 'down' | 'left' | 'right';
export type PadControl = PadButton | PadDirection | 'move';

/** The d-pad and the stick arrive as arrow keys. */
export const DIRECTIONS: Record<string, PadDirection> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/** Both shoulder buttons of a side (L and L2, R and R2) do the same: which one a finger finds must not matter. */
const STANDARD: Record<PadButton, number[]> = { a: [0], b: [1], x: [2], y: [3], l: [4, 6], r: [5, 7], select: [8], start: [9] };
const RAW_8BITDO: Record<PadButton, number[]> = { a: [0], b: [1], x: [3], y: [4], l: [6, 8], r: [7, 9], select: [10], start: [11] };
const STANDARD_DPAD: ReadonlyArray<[button: number, key: string]> = [
    [12, 'ArrowUp'], [13, 'ArrowDown'], [14, 'ArrowLeft'], [15, 'ArrowRight'],
];

/** Raw pads report the d-pad as one axis: eight steps clockwise from up = -1 to up-left = 1. */
const HAT_AXIS = 9;
const HAT_KEYS = ['ArrowUp', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];

const STICK_THRESHOLD = 0.5;
/** Browsers call an analog trigger pressed at the slightest touch. */
const TRIGGER_THRESHOLD = 0.5;

export type PadSnapshot = Pick<Gamepad, 'id' | 'mapping' | 'axes'> & { buttons: ReadonlyArray<{ pressed: boolean; value: number }> };

const is8BitDo = (id: string) => /2dc8|8bitdo/i.test(id);

function isRaw8BitDo(pad: PadSnapshot, isAndroid: boolean): boolean {
    return !isAndroid && pad.mapping !== 'standard' && is8BitDo(pad.id);
}

/**
 * 8BitDo prints letters Nintendo's way (A on the right) and, in D mode, reports buttons by letter.
 * Every other pad is described by position, because the letters differ between makers.
 */
export function hasNintendoLetters(pad: PadSnapshot): boolean {
    return pad.mapping !== 'standard' && is8BitDo(pad.id);
}

/** The four letters as they lie on the pad: top, left, right, bottom. */
export function lettersByPosition(nintendoLetters: boolean): PadButton[] {
    return nintendoLetters ? ['x', 'y', 'a', 'b'] : ['y', 'x', 'b', 'a'];
}

/** Buttons held right now. */
export function readButtons(pad: PadSnapshot, isAndroid: boolean): Set<PadButton> {
    const layout = isRaw8BitDo(pad, isAndroid) ? RAW_8BITDO : STANDARD;
    const isHeld = (number: number) => pad.buttons[number]?.pressed && pad.buttons[number].value >= TRIGGER_THRESHOLD;
    return new Set((Object.keys(layout) as PadButton[]).filter(name => layout[name].some(isHeld)));
}

function readHat(value: number | undefined): string | null {
    if (value === undefined) return null;
    const step = Math.round((value + 1) * 3.5);
    // Released is a value outside -1…1; before the first report the axis may read 0, between steps.
    if (step < 0 || step > 7 || Math.abs(step / 3.5 - 1 - value) > 0.05) return null;
    return HAT_KEYS[step];
}

/** The arrow key for the d-pad or left stick, or null. */
export function readDirection(pad: PadSnapshot, isAndroid: boolean): string | null {
    const dpad = isRaw8BitDo(pad, isAndroid)
        ? readHat(pad.axes[HAT_AXIS])
        : STANDARD_DPAD.find(([button]) => pad.buttons[button]?.pressed)?.[1];
    return dpad ?? stickDirection(pad.axes[0] ?? 0, pad.axes[1] ?? 0, STICK_THRESHOLD);
}

/** Chrome: "8BitDo Micro gamepad (Vendor: 2dc8 Product: 9020)", Firefox: "2dc8-9020-8BitDo Micro gamepad". */
export function readableGamepadName(id: string): string {
    const name = id
        .replace(/\s*\([^)]*\)\s*$/, '')
        .replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '')
        .replace(/\s+gamepad$/i, '')
        .trim();
    return name || id;
}
