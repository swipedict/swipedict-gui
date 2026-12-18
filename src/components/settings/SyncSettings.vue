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
                    @pointerdown="!cloudSyncSetting && prepareGoogleSignIn()"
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

            <!-- Right after switching on: is there a newer backup in Drive than on this device? -->
            <div v-if="cloudSyncSetting && remoteCheck" class="setting-item" aria-live="polite">
                <p v-if="remoteCheck === 'checking'" class="text-xs text-gray-500 dark:text-slate-400">{{ $t('userSettings.driveChecking') }}</p>
                <div v-else-if="remoteCheck === 'newer'" class="rounded-lg border border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/20 p-3 space-y-2">
                    <p class="text-sm text-blue-900 dark:text-blue-100">{{ newerText }}</p>
                    <div class="flex flex-wrap gap-2">
                        <button @click="loadRemote" :disabled="syncStore.isSyncing" class="px-3 py-1.5 text-xs bg-blue-600 text-white rounded shadow hover:bg-blue-700 transition disabled:opacity-50">
                            {{ syncStore.isSyncing ? $t('userSettings.driveLoading') : $t('userSettings.driveLoadNow') }}
                        </button>
                        <button @click="remoteCheck = null" :disabled="syncStore.isSyncing" class="px-3 py-1.5 text-xs bg-gray-200 text-gray-700 rounded shadow hover:bg-gray-300 transition disabled:opacity-50">
                            {{ $t('userSettings.driveKeepLocal') }}
                        </button>
                    </div>
                </div>
                <p v-else-if="remoteCheck === 'current'" class="text-xs text-green-700 dark:text-green-400">✓ {{ $t('userSettings.driveCurrent') }}</p>
                <p v-else-if="remoteCheck === 'no_backup'" class="text-xs text-green-700 dark:text-green-400">✓ {{ $t('userSettings.driveNoBackup') }}</p>
                <p v-else-if="remoteCheck === 'loaded'" class="text-xs text-green-700 dark:text-green-400">✓ {{ resultMessage }}</p>
                <div v-else-if="remoteCheck === 'error'" class="space-y-1.5">
                    <p class="text-xs text-red-600 dark:text-red-400" role="alert">{{ resultMessage }}</p>
                    <button @click="runRemoteCheck" class="px-3 py-1.5 text-xs bg-gray-200 text-gray-700 rounded shadow hover:bg-gray-300 transition">{{ $t('userSettings.driveCheckAgain') }}</button>
                </div>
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
import { prepareGoogleSignIn } from '@/services/googleDriveService';

const { t, locale } = useI18n();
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

/**
 * Switching on runs the comparison straight away: the click is what lets the Google sign-in
 * popup open, and a second device should hear about the first one's backup now, not after it
 * has piled up progress of its own.
 */
async function toggleCloudSync() {
    const turningOn = !cloudSyncSetting.value;
    await settingsStore.updateSetting('enableCloudSync', turningOn);
    if (turningOn) await runRemoteCheck();
    else remoteCheck.value = null;
}

type RemoteCheck = null | 'checking' | 'newer' | 'current' | 'no_backup' | 'loaded' | 'error';
const remoteCheck = ref<RemoteCheck>(null);
const resultMessage = ref('');

async function runRemoteCheck() {
    remoteCheck.value = 'checking';
    try {
        remoteCheck.value = await syncStore.compareWithRemote();
    } catch (error: any) {
        resultMessage.value = t('userSettings.driveCheckFailed', { error: error?.message ?? String(error) });
        remoteCheck.value = 'error';
    }
}

function formatStamp(iso: string | null): string {
    return iso ? new Date(iso).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' }) : '';
}

/** "Newer" without a local stamp means this device has never synced: say what loading replaces. */
const newerText = computed(() => {
    const date = formatStamp(syncStore.remoteModifiedTime);
    return settingsStore.settings?.lastSeenRemoteTimestamp
        ? t('userSettings.driveNewer', { date })
        : t('userSettings.driveNewerFirstSync', { date });
});

async function loadRemote() {
    await syncStore.pullChangesFromCloud();
    const status = syncStore.importStatus;
    if (!status.completed) return; // the "discard local changes?" question was answered no
    if (status.error) {
        resultMessage.value = status.message || t('setup.restoreFailed');
        remoteCheck.value = 'error';
    } else {
        // The settings just came from the backup; keep sync on whatever they say.
        await settingsStore.updateSetting('enableCloudSync', true);
        resultMessage.value = status.message;
        remoteCheck.value = 'loaded';
    }
    syncStore.resetImportState();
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
