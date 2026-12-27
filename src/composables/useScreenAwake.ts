import { computed, onMounted, onUnmounted, watch } from 'vue';
import { usePageShown } from '@/composables/usePageShown';

/** Keeps the screen on while the page is shown and wants it. */
export function useScreenAwake(isWanted: () => boolean) {
    if (!('wakeLock' in navigator)) return;

    const isShown = usePageShown();
    const isNeeded = computed(() => isShown.value && isWanted());
    let lock: WakeLockSentinel | null = null;
    let isAsking = false;

    async function update() {
        if (!isNeeded.value) {
            void lock?.release();
            lock = null;
            return;
        }
        // The browser takes it back whenever the app is covered; `released` then says so.
        if (isAsking || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
        isAsking = true;
        try {
            lock = await navigator.wakeLock.request('screen');
        } catch {
            // Refused, for instance to save the battery. The exercise works all the same.
        } finally {
            isAsking = false;
        }
        if (!isNeeded.value) void update(); // left in the meantime
    }

    watch(isNeeded, update);
    onMounted(() => document.addEventListener('visibilitychange', update));
    onUnmounted(() => {
        document.removeEventListener('visibilitychange', update);
        void lock?.release(); // the watcher above has ended with the page
        lock = null;
    });
}
