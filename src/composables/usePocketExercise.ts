import { computed, onUnmounted, watch } from 'vue';
import i18n from '@/i18n';
import { usePageShown } from '@/composables/usePageShown';
import { useScreenAwake } from '@/composables/useScreenAwake';
import { announce } from '@/services/announce';
import { gamepadName } from '@/services/gamepadService';
import { inputMode } from '@/services/inputMode';
import { isPocketModeOn, offerPocketMode } from '@/services/pocketMode';

/**
 * An exercise that can be done by ear: offers the pocket mode and keeps the screen on.
 *
 * Nobody touches the phone then, and once its screen goes off the browser reports no more gamepad
 * buttons. That ends by itself: a gamepad left alone switches off, and the screen follows.
 */
export function usePocketExercise({ isActive, runsByItself = () => false, onPocketed }: {
    /** Not before it is loaded, and not once it is finished. */
    isActive: () => boolean;
    /** Goes on without anyone pressing anything, so it needs no gamepad. */
    runsByItself?: () => boolean;
    onPocketed?: () => void;
}) {
    const isShown = usePageShown();
    const isOffered = computed(() => isShown.value && isActive());
    const id = Symbol('exercise');
    watch(isOffered, value => offerPocketMode(id, value), { immediate: true });
    onUnmounted(() => offerPocketMode(id, false));

    watch(isPocketModeOn, isOn => { if (isOn && isOffered.value) onPocketed?.(); });
    // An exercise waiting for its buttons would just fall silent.
    watch(gamepadName, name => {
        if (!name && isPocketModeOn.value && isOffered.value && !runsByItself()) announce(i18n.global.t('pocketMode.padGone'));
    });
    useScreenAwake(() => isActive() && (inputMode.value === 'gamepad' || (isPocketModeOn.value && runsByItself())));
}
