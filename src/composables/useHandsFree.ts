import { computed, watch } from 'vue';
import i18n from '@/i18n';
import { stopAudio } from '@/composables/useAudioPlayer';
import { usePageShown } from '@/composables/usePageShown';
import { useScreenAwake } from '@/composables/useScreenAwake';
import { inputMode } from '@/services/inputMode';
import { speakText } from '@/services/tts';
import { useSettingsStore } from '@/stores/settingsStore';
import { getLanguageCode } from '@/utils/languageUtils';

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
}) {
    const settingsStore = useSettingsStore();
    const isShown = usePageShown();
    const isByEar = computed(() => isShown.value && inputMode.value === 'gamepad');

    watch(() => (isByEar.value ? exercise.cardOnTurn() : null), card => { if (card) exercise.sayCard(); }, { flush: 'post' });

    watch(() => isByEar.value && exercise.isFinished(), isFinished => {
        const language = getLanguageCode(i18n.global.locale.value);
        if (!isFinished || !language || settingsStore.settings.disableTTSFallback) return;
        stopAudio();
        speakText(exercise.doneText(), language);
    });

    useScreenAwake(() => !!exercise.cardOnTurn());
}
