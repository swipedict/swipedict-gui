import { computed, watch } from 'vue';
import { usePageShown } from '@/composables/usePageShown';
import { usePocketExercise } from '@/composables/usePocketExercise';
import { announce } from '@/services/announce';
import { inputMode } from '@/services/inputMode';

/**
 * Cards by ear, with the phone in your pocket: while a gamepad is in use, the card on turn is said
 * as soon as it is its turn, and again on returning to the page. Without one nothing is said unasked.
 */
export function useHandsFree(exercise: {
    /** Tells one turn from the next; null while there is no card. */
    cardOnTurn: () => string | null | undefined;
    /** Says its question or, once revealed, its answer. */
    sayCard: () => void;
    isFinished: () => boolean;
    /** Said at the end: silence could also mean that something is broken. */
    doneText: () => string;
    /** Whether a button now leads on to something else by ear, so that the screen has to stay on. */
    leadsOn?: () => boolean;
}) {
    const isShown = usePageShown();
    const isByEar = computed(() => isShown.value && inputMode.value === 'gamepad');

    watch(() => (isByEar.value ? exercise.cardOnTurn() : null), card => { if (card) exercise.sayCard(); }, { flush: 'post' });

    watch(() => isByEar.value && exercise.isFinished(), isFinished => { if (isFinished) announce(exercise.doneText()); });

    usePocketExercise({ isActive: () => !!exercise.cardOnTurn() || !!exercise.leadsOn?.() });
}
