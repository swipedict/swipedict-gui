/**
 * What the app is being controlled with, so that buttons show the symbols of that and nothing
 * else: a gamepad's buttons, a keyboard's keys, or neither while someone only taps.
 *
 * It follows what was used last. A tap does not count while a gamepad is connected: people do
 * both, and the symbols would come and go with every tap.
 */
import { ref } from 'vue';

export type InputMode = 'gamepad' | 'keyboard' | 'touch';

/** Computers have a keyboard; on phones and tablets one shows itself with its first key. */
const WITHOUT_GAMEPAD: InputMode = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches ? 'keyboard' : 'touch';

export const inputMode = ref<InputMode>(WITHOUT_GAMEPAD);

export function gamepadUsed() {
    inputMode.value = 'gamepad';
}

export function gamepadGone() {
    if (inputMode.value === 'gamepad') inputMode.value = WITHOUT_GAMEPAD;
}

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock']);

/** Called once on app start. */
export function followInputMode() {
    window.addEventListener('keydown', event => {
        // Not the keys a gamepad sends (gamepadService.ts), nor what an on-screen keyboard types.
        if (!event.isTrusted || !event.key || event.key === 'Unidentified' || MODIFIERS.has(event.key)) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
        inputMode.value = 'keyboard';
    }, { capture: true });
    window.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch' && inputMode.value === 'keyboard') inputMode.value = 'touch';
    }, { capture: true });
}
