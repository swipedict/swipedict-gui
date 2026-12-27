/**
 * The phone in the pocket: a black screen over everything that ignores touches, while a gamepad
 * goes on working (PocketMode.vue). Offered only while an exercise that works by ear is on screen.
 */
import { computed, ref, shallowReactive } from 'vue';

export const isPocketModeOn = ref(false);

const exercises = shallowReactive(new Set<symbol>());
export const canUsePocketMode = computed(() => exercises.size > 0);

/** For the exercises (usePocketExercise.ts): whether this one can be done by ear right now. */
export function offerPocketMode(exercise: symbol, isOffered: boolean) {
    if (isOffered) exercises.add(exercise);
    else exercises.delete(exercise);
}

export function togglePocketMode() {
    if (!isPocketModeOn.value && !canUsePocketMode.value) return;
    isPocketModeOn.value = !isPocketModeOn.value;
    navigator.vibrate?.(60); // to be felt in the pocket, too
}

let isMovingOn = false;

/** From one exercise to the next. Any other way off the page is a touch or a gesture (PocketMode.vue). */
export async function moveOn(go: () => Promise<unknown>) {
    isMovingOn = true;
    try {
        await go();
    } finally {
        isMovingOn = false;
    }
}

export const mayLeavePage = () => !isPocketModeOn.value || isMovingOn;
