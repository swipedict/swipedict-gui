import { onActivated, onDeactivated, onMounted, onUnmounted } from 'vue';
import { openDialog } from '@/services/controllerFocus';

/**
 * Key presses for one page, only while it is on screen. A page in <keep-alive> is hidden, not
 * unmounted: listening on would let a review nobody sees rate cards. A dialog on top has the keys
 * to itself.
 */
export function usePageKeys(handler: (event: KeyboardEvent) => void, { capture = false } = {}) {
    const listener = (event: KeyboardEvent) => { if (!openDialog()) handler(event); };
    // Adding the same listener twice (mounted, then activated) registers it once.
    const start = () => document.addEventListener('keydown', listener, { capture });
    const stop = () => document.removeEventListener('keydown', listener, { capture });
    onMounted(start);
    onActivated(start);
    onDeactivated(stop);
    onUnmounted(stop);
}
