import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { AppSettings } from '@/types';
import { getAppSettings, saveAppSettings } from '@/services/db';
import i18n from '@/i18n';
import emitter from '@/services/emitter';

export const DEFAULT_SETTINGS: AppSettings = {
    initialListDisplay: 'all',
    playSoundOnTap: true,
    revealOnTap: true,
    revealOnSwipe: true,
    preferUserAudio: true,
    disableTTSFallback: false,
    newCardsPerDay: 20,
    srsQuestionSide: 'source',
    detailViewDefaultVisibility: 'all',
    enableCloudSync: false,
    storyByMail: false,
    audioReviewPause: 2,
};

export const useSettingsStore = defineStore('settings', () => {
    const settings = ref<AppSettings>({ ...DEFAULT_SETTINGS });
    const isLoading = ref(false);

    async function loadSettings() {
        if (isLoading.value) return;
        isLoading.value = true;
        try {
            const loaded = await getAppSettings();
            // Merge loaded settings with defaults to ensure new flags exist
            settings.value = { ...DEFAULT_SETTINGS, ...(loaded || {}) };
        } catch (error) {
            console.error("SettingsStore: Error loading settings:", error);
            settings.value = { ...DEFAULT_SETTINGS };
        } finally {
            isLoading.value = false;
        }
    }

    async function updateSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
        // Optimistic update
        const oldSettings = { ...settings.value };
        const newSettings = { ...settings.value, [key]: value };
        settings.value = newSettings;

        try {
            await saveAppSettings(newSettings);
            emitter.emit('show-notification', { message: i18n.global.t('userSettings.settingsSaved'), type: 'success', duration: 1500 });
        } catch (error: any) {
            settings.value = oldSettings; // Rollback
            emitter.emit('show-notification', { message: i18n.global.t('userSettings.settingsSaveError', { error: error.message }), type: 'error' });
        }
    }

    /**
     * Applies several settings in one write. Because updateSetting persists the whole settings
     * object, calling it N times means N full writes (and N "saved" toasts); worse, each one
     * snapshots settings.value, so callers that must land together should use this instead.
     */
    async function updateSettings(patch: Partial<AppSettings>) {
        const oldSettings = { ...settings.value };
        const newSettings = { ...settings.value, ...patch };
        settings.value = newSettings;

        try {
            await saveAppSettings(newSettings);
        } catch (error: any) {
            settings.value = oldSettings; // Rollback
            emitter.emit('show-notification', { message: i18n.global.t('userSettings.settingsSaveError', { error: error.message }), type: 'error' });
        }
    }

    // Explicit Setters for better Type Safety
    function setInitialListDisplay(value: 'all' | 'sourceOnly' | 'targetOnly') { updateSetting('initialListDisplay', value); }
    function setPlaySoundOnTap(value: boolean) { updateSetting('playSoundOnTap', value); }
    function setRevealOnTap(value: boolean) { updateSetting('revealOnTap', value); }
    function setRevealOnSwipe(value: boolean) { updateSetting('revealOnSwipe', value); }
    function setPreferUserAudio(value: boolean) { updateSetting('preferUserAudio', value); }
    function setDisableTTSFallback(value: boolean) { updateSetting('disableTTSFallback', value); }
    function setNewCardsPerDay(value: number) { updateSetting('newCardsPerDay', Math.max(0, value)); }
    function setSrsQuestionSide(value: 'mixed' | 'source' | 'target') { updateSetting('srsQuestionSide', value); }
    function setDetailViewDefaultVisibility(value: 'all' | 'sourceOnly' | 'targetOnly') { updateSetting('detailViewDefaultVisibility', value); }
    function setEnableCloudSync(value: boolean) { updateSetting('enableCloudSync', value); }

    // Reset settings to default (useful for full resets)
    function $reset() {
        settings.value = { ...DEFAULT_SETTINGS };
        isLoading.value = false;
    }

    return {
        settings,
        isLoading,
        loadSettings,
        updateSetting,
        updateSettings,
        setInitialListDisplay,
        setPlaySoundOnTap,
        setRevealOnTap,
        setRevealOnSwipe,
        setPreferUserAudio,
        setDisableTTSFallback,
        setNewCardsPerDay,
        setSrsQuestionSide,
        setDetailViewDefaultVisibility,
        setEnableCloudSync,
        $reset
    };
});