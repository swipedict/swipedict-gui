/**
 * Any gamepad the browser sees (Bluetooth or USB: Xbox, PlayStation, 8BitDo, …) as a keyboard,
 * through the Gamepad API. Android and Windows need no driver for these.
 *
 * Buttons are taken by position, not by label: Nintendo-style pads print A where Xbox prints B.
 * With the browser's "standard" layout:
 *
 *     d-pad / left stick → arrow keys (repeating while held)
 *     bottom (Xbox A, PS ✕) → Enter (keep)       right (Xbox B, PS ○) → Delete (ignore)
 *     left (Xbox X, PS □)   → p (play)           top (Xbox Y, PS △)   → o (open details)
 *     Select / Back         → Escape (close, back from details)
 *     Start                 → ? (shortcut help)
 *
 * Browsers reveal a gamepad only after one of its buttons is pressed while the page is open;
 * that first press only wakes it up and does nothing else.
 */
import { ref } from 'vue';
import { sendKey, stickDirection, createDirectionRepeater } from './controllerKeys';

const STICK_THRESHOLD = 0.5;
const BUTTON_KEYS: ReadonlyArray<[button: number, key: string]> = [
    [0, 'Enter'], [1, 'Delete'], [2, 'p'], [3, 'o'], [8, 'Escape'], [9, '?'],
];
const DPAD_KEYS: ReadonlyArray<[button: number, key: string]> = [
    [12, 'ArrowUp'], [13, 'ArrowDown'], [14, 'ArrowLeft'], [15, 'ArrowRight'],
];

export const isGamepadSupported = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
/** Name of the gamepad in use; null until the browser reports one. */
export const gamepadName = ref<string | null>(null);

/** Chrome: "8BitDo Micro gamepad (STANDARD GAMEPAD Vendor: 2dc8 …)", Firefox: "2dc8-9020-8BitDo …". */
export function readableGamepadName(id: string): string {
    const name = id.replace(/\s*\([^)]*\)\s*$/, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').trim();
    return name || id;
}

const previousButtons = new Map<number, boolean[]>();
const direction = createDirectionRepeater();
let frame: number | null = null;
let started = false;

function poll() {
    frame = null;
    const pads = navigator.getGamepads().filter((pad): pad is Gamepad => !!pad && pad.connected);
    if (pads.length === 0) {
        direction.stop();
        previousButtons.clear();
        gamepadName.value = null;
        return; // the next gamepadconnected event starts polling again
    }
    gamepadName.value = readableGamepadName(pads[0].id);

    let held: string | null = null;
    for (const pad of pads) {
        const pressed = pad.buttons.map(button => button.pressed);
        const before = previousButtons.get(pad.index);
        previousButtons.set(pad.index, pressed);
        if (!before) continue; // the press that revealed the pad
        // Only a press fires: holding a button must not keep a word over and over.
        for (const [button, key] of BUTTON_KEYS) if (pressed[button] && !before[button]) sendKey(key);
        held ??= DPAD_KEYS.find(([button]) => pressed[button])?.[1]
            ?? stickDirection(pad.axes[0] ?? 0, pad.axes[1] ?? 0, STICK_THRESHOLD);
    }
    direction.hold(held);
    frame = requestAnimationFrame(poll);
}

function startPolling() {
    if (frame === null) frame = requestAnimationFrame(poll);
}

/** Called once on app start. Costs nothing until a gamepad shows up. */
export function startGamepadSupport() {
    if (!isGamepadSupported || started) return;
    started = true;
    window.addEventListener('gamepadconnected', startPolling);
    window.addEventListener('gamepaddisconnected', event => previousButtons.delete(event.gamepad.index));
    startPolling(); // a pad revealed before a reload is reported right away
}
