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
 *     Select             → Escape             Start             → what the buttons do;
 *                                                                 held: pocket mode (pocketMode.ts)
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
import { moveHighlight, openDialog, pressHighlighted } from './controllerFocus';
import { gamepadGone, gamepadUsed } from './inputMode';
import { canUsePocketMode, isPocketModeOn, togglePocketMode } from './pocketMode';

/** Browsers do not always announce a gamepad that comes back after sleeping or being out of range. */
const LOOK_FOR_PAD_MS = 5000;
/** Holding Start this long is not a press any more. */
const HOLD_MS = 800;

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
const direction = createDirectionRepeater((key, isRepeat) => sendButton(DIRECTIONS[key], key, ifSeen(() => moveHighlight(key)), isRepeat));
let leavePage: () => void = () => {};
let frame: number | null = null;
let started = false;

/** Offers the page the button itself; if it has no use for it, presses the usual key. */
function sendButton(button: PadControl, usualKey: string, fallback?: () => boolean, repeat = false) {
    const name = `Pad${button[0].toUpperCase()}${button.slice(1)}`;
    sendKey(name, () => { sendKey(usualKey, fallback, repeat); return true; }, repeat);
}

/** Links and buttons cannot be chosen blindly: with the phone in the pocket only the exercise gets keys. */
function ifSeen(action: () => boolean): () => boolean {
    return () => isPocketModeOn.value || action();
}

const ACTIONS: Record<Exclude<PadButton, 'start'>, () => void> = {
    a: () => sendButton('a', 'Enter', ifSeen(() => pressHighlighted() || moveHighlight('ArrowDown'))),
    b: () => sendButton('b', 'Delete'),
    x: () => sendButton('x', 'p'),
    y: () => sendButton('y', 'o'),
    r: () => sendKey('o', pressHighlighted),
    l: () => { if (openDialog()) sendKey('Escape'); else leavePage(); },
    r2: () => sendKey('p'),
    l2: () => sendKey('h'),
    select: () => sendKey('PadSelect', ifSeen(() => { sendKey('Escape'); return true; })),
};
const CLOSES_HELP: ReadonlySet<PadButton> = new Set(['l', 'select']);
/** They open or close pages and pictures. */
const NEEDS_EYES: ReadonlySet<PadButton> = new Set(['l', 'r', 'l2']);

/** In the pocket with the exercise over: the page or list underneath must not get its buttons. */
const isLocked = computed(() => isPocketModeOn.value && !canUsePocketMode.value);

function press(button: PadButton) {
    if (button === 'start' || isLocked.value || (isPocketModeOn.value && NEEDS_EYES.has(button))) return;
    if (!isControllerHelpOpen.value) ACTIONS[button]();
    else if (CLOSES_HELP.has(button)) isControllerHelpOpen.value = false;
}

let startHeldSince: number | null = null;
/** Start acts when it is let go, because it might be held. */
function followStart(isHeld: boolean, isPressed: boolean) {
    if (isPressed) startHeldSince = performance.now();
    if (startHeldSince === null) return;
    if (!isHeld) {
        startHeldSince = null;
        if (!isPocketModeOn.value) isControllerHelpOpen.value = !isControllerHelpOpen.value;
    } else if (performance.now() - startHeldSince >= HOLD_MS && (isPocketModeOn.value || canUsePocketMode.value)) {
        startHeldSince = null;
        isControllerHelpOpen.value = false;
        togglePocketMode();
    }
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
        startHeldSince = null;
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
    direction.hold(isControllerHelpOpen.value || isLocked.value ? null : heldDirection);
    // Last, so that a handler that throws cannot stop the polling.
    frame = requestAnimationFrame(poll);
    followStart(held.has('start'), newlyPressed.includes('start'));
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
