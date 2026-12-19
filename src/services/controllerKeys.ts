/**
 * Game controllers (gamepadService.ts) drive the app by pressing the keys its keyboard shortcuts
 * already understand, so every view with shortcuts works from a controller without its own code.
 */

const REPEAT_DELAY_MS = 450;
const REPEAT_INTERVAL_MS = 150;

/**
 * Sent to the focused element so it bubbles through every listener a real key would reach.
 * The app's handlers ignore keys aimed at text fields, so typing is never disturbed.
 */
export function sendKey(key: string) {
    const target = (document.activeElement as HTMLElement | null) ?? document.body;
    const init: KeyboardEventInit = { key, bubbles: true, cancelable: true };
    target.dispatchEvent(new KeyboardEvent('keydown', init));
    target.dispatchEvent(new KeyboardEvent('keyup', init));
}

/** The arrow key a stick points to, or null inside the dead zone. +x is right, +y is down. */
export function stickDirection(x: number, y: number, threshold: number): string | null {
    if (Math.abs(x) >= Math.abs(y)) {
        if (x >= threshold) return 'ArrowRight';
        if (x <= -threshold) return 'ArrowLeft';
    } else {
        if (y >= threshold) return 'ArrowDown';
        if (y <= -threshold) return 'ArrowUp';
    }
    return null;
}

/** Holds one arrow key: sent once, then repeated while held, like a key on a keyboard. */
export function createDirectionRepeater() {
    let held: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    function stop() {
        if (timer) clearTimeout(timer);
        timer = null;
        held = null;
    }

    function hold(direction: string | null) {
        if (direction === held) return;
        stop();
        if (!direction) return;
        held = direction;
        sendKey(direction);
        const repeat = () => { sendKey(direction); timer = setTimeout(repeat, REPEAT_INTERVAL_MS); };
        timer = setTimeout(repeat, REPEAT_DELAY_MS);
    }

    return { hold, stop };
}
