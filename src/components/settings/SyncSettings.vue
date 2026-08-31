<template>
    <SettingsGroup :title="$t('userSettings.tabs.sync')">
        <div class="space-y-5">
            <!-- Cloud Sync toggle -->
            <div class="setting-item toggle-item">
                <label for="cloudSyncToggle" class="toggle-label">
                    <span class="setting-label-main">{{ $t('userSettings.cloudSyncLabel') }}</span>
                    <span class="setting-description">{{ $t('userSettings.cloudSyncDescription') }}</span>
                </label>
                <button
                    id="cloudSyncToggle"
                    @click="toggleCloudSync"
                    role="switch"
                    :aria-checked="cloudSyncSetting"
                    :class="cloudSyncSetting ? 'bg-blue-600' : 'bg-gray-300 dark:bg-slate-600'"
                    class="toggle-switch"
                >
                    <span class="sr-only">{{ $t('userSettings.cloudSyncLabel') }}</span>
                    <span aria-hidden="true" :class="cloudSyncSetting ? 'translate-x-5' : 'translate-x-0'" class="toggle-knob"></span>
                </button>
            </div>

            <!-- Device name. Travels in the backup, so the other device can name the source of
                 a pending change instead of saying "another device". -->
            <div v-if="cloudSyncSetting" class="setting-item">
                <label for="deviceName" class="setting-label-main">{{ $t('userSettings.deviceNameLabel') }}</label>
                <span class="setting-description">{{ $t('userSettings.deviceNameDescription') }}</span>
                <input
                    id="deviceName"
                    v-model="deviceName"
                    type="text"
                    maxlength="60"
                    :placeholder="$t('userSettings.deviceNamePlaceholder')"
                    class="mt-2 w-full px-3 py-2 border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-sm"
                    @change="saveDeviceName"
                    @blur="saveDeviceName"
                />
            </div>

            <!-- Manual backup. Only useful once sync is on, so it follows the toggle. -->
            <div v-if="cloudSyncSetting" class="setting-item">
                <span class="setting-label-main">{{ $t('userSettings.syncNowLabel') }}</span>
                <span class="setting-description">{{ $t('userSettings.syncNowDescription') }}</span>
                <button
                    @click="handleDriveBackup"
                    :disabled="syncStore.isSyncing || isBackingUp"
                    class="mt-2 px-4 py-2 bg-green-600 text-white rounded-md shadow hover:bg-green-700 transition disabled:opacity-50 text-sm"
                >
                    {{ isBackingUp ? $t('userProfile.backupToGoogleDriveInProgress') : $t('userProfile.backupToGoogleDrive') }}
                </button>
            </div>
        </div>
    </SettingsGroup>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSyncStore } from '@/stores/syncStore';
import { getDeviceName, setDeviceName } from '@/services/deviceService';
import emitter from '@/services/emitter';
import SettingsGroup from './SettingsGroup.vue';

const { t } = useI18n();
const settingsStore = useSettingsStore();
const syncStore = useSyncStore();

const isBackingUp = ref(false);
const deviceName = ref(getDeviceName());

// Clearing the field falls back to the user-agent guess rather than leaving the backup unnamed,
// so the input never ends up empty after a save.
function saveDeviceName() {
    const previous = getDeviceName();
    setDeviceName(deviceName.value);
    deviceName.value = getDeviceName();
    if (deviceName.value !== previous) {
        emitter.emit('show-notification', { message: t('userSettings.deviceNameSaved'), type: 'success', duration: 2000 });
    }
}

const cloudSyncSetting = computed(() => settingsStore.settings?.enableCloudSync ?? false);

function toggleCloudSync() {
    settingsStore.updateSetting('enableCloudSync', !cloudSyncSetting.value);
}

// Forced push: an explicit backup should upload even when nothing is flagged as unsynced,
// which is the normal state right after switching sync on. pushChangesToCloud emits its own
// success/error notification.
async function handleDriveBackup() {
    if (syncStore.isSyncing || isBackingUp.value) return;
    isBackingUp.value = true;
    try {
        await syncStore.pushChangesToCloud(true);
    } finally {
        isBackingUp.value = false;
    }
}
</script>
