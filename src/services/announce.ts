import { stopAudio } from '@/composables/useAudioPlayer';
import i18n from '@/i18n';
import { useSettingsStore } from '@/stores/settingsStore';
import { getLanguageCode } from '@/utils/languageUtils';
import { speakText } from './tts';

/** Says something in the language of the app, for whoever is not looking. */
export function announce(text: string) {
    const language = getLanguageCode(i18n.global.locale.value);
    if (!language || useSettingsStore().settings.disableTTSFallback) return;
    stopAudio();
    speakText(text, language);
}
