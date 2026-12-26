import { onActivated, onDeactivated, onMounted, onUnmounted } from 'vue';

/**
 * Key presses for one page, only while it is on screen. A page in <keep-alive> is hidden, not
 * unmounted: listening on would let a review nobody sees rate cards.
 */
export function usePageKeys(handler: (event: KeyboardEvent) => void, { capture = false } = {}) {
    // Adding the same listener twice (mounted, then activated) registers it once.
    const start = () => document.addEventListener('keydown', handler, { capture });
    const stop = () => document.removeEventListener('keydown', handler, { capture });
    onMounted(start);
    onActivated(start);
    onDeactivated(stop);
    onUnmounted(stop);
}
