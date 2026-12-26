/**
 * Any gamepad the browser sees (Bluetooth or USB: Xbox, PlayStation, 8BitDo, …) as a keyboard,
 * through the Gamepad API. Android and Windows need no driver for these.
 *
 *     d-pad / left stick → arrow keys (repeating while held)
 *     R (RB)             → into: details of the word, or the highlighted link
 *     L (LB)             → back: one page out, or closes the dialog
 *     R2 (RT)            → p (play)           L2 (LT)           → h (the learner's drawing or picture)
 *     A (bottom on Xbox) → Enter (keep)       B (right on Xbox) → Delete (ignore)
 *     X (left on Xbox)   → p (play)           Y (top on Xbox)   → o (open details)
 *     Select             → Escape             Start             → what the buttons do
 *
 * Letters, Select and directions arrive as "PadA", "PadSelect", "PadUp" … first, for pages that
 * need them for something else: the review rates with the four letters, the quizzes answer with
 * them. The shoulders do not: they mean the same everywhere.
 *
 * On pages without shortcuts the arrows move a highlight between links and buttons and Enter
 * presses it (controllerFocus.ts). Which button number is which: controllerLayout.ts.
 *
 * Browsers reveal a gamepad only after one of its buttons is pressed while the page is open;
 * that first press only wakes it up: the top bar then shows it and nothing else happens.
 */
import { computed, ref, shallowRef } from 'vue';
import { sendKey, createDirectionRepeater } from './controllerKeys';
import { DIRECTIONS, hasNintendoLetters, lettersByPosition, readButtons, readDirection, readableGamepadName, type PadButton, type PadControl } from './controllerLayout';
import { closeDialog, moveHighlight, openDialog, pressHighlighted } from './controllerFocus';
import { gamepadGone, gamepadUsed } from './inputMode';

/** Browsers do not always announce a gamepad that comes back after sleeping or being out of range. */
const LOOK_FOR_PAD_MS = 5000;

export const isGamepadSupported = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
/** Name of the gamepad in use; null until the browser reports one. */
export const gamepadName = ref<string | null>(null);
/** True where the letters are Nintendo's (8BitDo): the button help then names letters, not positions. */
export const gamepadHasNintendoLetters = ref(false);
/** The four letters as they lie on this pad: top, left, right, bottom. */
export const padLetters = computed(() => lettersByPosition(gamepadHasNintendoLetters.value));
/** What is held right now, for the button help to light up. */
export const heldControls = shallowRef<ReadonlySet<PadControl>>(new Set());
/** The button help. While it is open the buttons can be tried out: they do nothing else. */
export const isControllerHelpOpen = ref(false);

const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
const previousButtons = new Map<number, Set<PadButton>>();
const direction = createDirectionRepeater((key, isRepeat) => sendButton(DIRECTIONS[key], key, () => moveHighlight(key), isRepeat));
let leavePage: () => void = () => {};
let frame: number | null = null;
let started = false;

function escapeOr(action: () => void) {
    const dialog = openDialog();
    if (dialog) closeDialog(dialog, () => sendKey('Escape'));
    else action();
}

/** Offers the page the button itself; if it has no use for it, presses the usual key. */
function sendButton(button: PadControl, usualKey: string, fallback?: () => boolean, repeat = false) {
    const name = `Pad${button[0].toUpperCase()}${button.slice(1)}`;
    sendKey(name, () => { sendKey(usualKey, fallback, repeat); return true; }, repeat);
}

const ACTIONS: Record<PadButton, () => void> = {
    a: () => sendButton('a', 'Enter', () => pressHighlighted() || moveHighlight('ArrowDown')),
    b: () => sendButton('b', 'Delete'),
    x: () => sendButton('x', 'p'),
    y: () => sendButton('y', 'o'),
    r: () => sendKey('o', pressHighlighted),
    l: () => escapeOr(leavePage),
    r2: () => sendKey('p'),
    l2: () => sendKey('h'),
    select: () => escapeOr(() => sendButton('select', 'Escape')),
    start: () => { isControllerHelpOpen.value = true; },
};
const CLOSES_HELP: ReadonlySet<PadButton> = new Set(['l', 'select', 'start']);

function press(button: PadButton) {
    if (!isControllerHelpOpen.value) ACTIONS[button]();
    else if (CLOSES_HELP.has(button)) isControllerHelpOpen.value = false;
}

function showHeld(controls: Set<PadControl>) {
    const shown = heldControls.value;
    if (controls.size === shown.size && [...controls].every(control => shown.has(control))) return;
    heldControls.value = controls;
}

function poll() {
    frame = null;
    const pads = navigator.getGamepads().filter((pad): pad is Gamepad => !!pad && pad.connected);
    if (pads.length === 0) {
        direction.stop();
        previousButtons.clear();
        showHeld(new Set());
        gamepadName.value = null;
        gamepadGone();
        return; // the next gamepadconnected event starts polling again
    }
    const isNew = gamepadName.value === null;
    gamepadName.value = readableGamepadName(pads[0].id);
    gamepadHasNintendoLetters.value = hasNintendoLetters(pads[0]);

    let heldDirection: string | null = null;
    const held = new Set<PadControl>();
    const newlyPressed: PadButton[] = [];
    for (const pad of pads) {
        const buttons = readButtons(pad, isAndroid);
        const before = previousButtons.get(pad.index);
        previousButtons.set(pad.index, buttons);
        buttons.forEach(button => held.add(button));
        if (!before) continue; // the press that revealed the pad
        // Only a press counts: holding a button must not keep a word over and over.
        for (const button of buttons) if (!before.has(button)) newlyPressed.push(button);
        heldDirection ??= readDirection(pad, isAndroid);
    }
    if (heldDirection) held.add('move').add(DIRECTIONS[heldDirection]);
    if (isNew || held.size) gamepadUsed();
    showHeld(held);
    direction.hold(isControllerHelpOpen.value ? null : heldDirection);
    // Last, so that a handler that throws cannot stop the polling.
    frame = requestAnimationFrame(poll);
    newlyPressed.forEach(press);
}

function startPolling() {
    if (frame === null) frame = requestAnimationFrame(poll);
}

/** Called once on app start with what "back" means. Costs nothing until a gamepad shows up. */
export function startGamepadSupport(onLeavePage: () => void) {
    leavePage = onLeavePage;
    if (!isGamepadSupported || started) return;
    started = true;
    window.addEventListener('gamepadconnected', startPolling);
    window.addEventListener('gamepaddisconnected', event => previousButtons.delete(event.gamepad.index));
    startPolling(); // a pad revealed before a reload is reported right away
    // While a pad is there it is polled anyway, and this does nothing.
    setInterval(startPolling, LOOK_FOR_PAD_MS);
}
