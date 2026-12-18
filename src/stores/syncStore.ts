import { defineStore } from 'pinia';
import { ref, reactive } from 'vue';
import i18n from '@/i18n';
import { useAppStore } from './appStore';
import { useSettingsStore } from './settingsStore';
import { useDictionaryStore } from './dictionaryStore';
import { useListViewStore } from './listViewStore';
import { useCustomMediaStore } from './customMediaStore';
import { uploadBackupToDrive, downloadBackupFromDrive, fetchRemoteVersionOnly, fetchRemoteBackupTimestamp, isGoogleDriveEnabled } from '@/services/googleDriveService';
import { importStateFromZip, type ImportProgressCallback } from '@/services/stateService';
import emitter from '@/services/emitter';
import { hasUnsyncedChanges, clearUnsyncedChanges } from '@/services/db';

export const useSyncStore = defineStore('sync', () => {
    const isSyncing = ref(false);
    const importStatus = reactive({ inProgress: false, completed: false, error: false, message: '', details: '', step: '', progress: 0 });
    const remoteSyncVersion = ref<number | 'loading' | 'error' | 'no_backup' | null>(null);
    /** Set by the startup check when another device has written since our last push/pull. */
    const remoteHasNewerData = ref(false);
    /** Name the remote backup was pushed under. Undefined for backups written before device
     *  names existed, so every consumer needs an unnamed fallback. */
    const remoteDeviceName = ref<string | undefined>(undefined);
    /** Drive's modifiedTime of the backup, from the last comparison; null when there is none. */
    const remoteModifiedTime = ref<string | null>(null);

    function resetImportState() {
        importStatus.inProgress = false; importStatus.completed = false; importStatus.error = false;
        importStatus.message = ''; importStatus.details = ''; importStatus.step = ''; importStatus.progress = 0;
    }

    const progressCallback: ImportProgressCallback = (data) => {
        importStatus.step = data.step;
        importStatus.progress = data.current;
    };

    async function checkRemoteSyncVersion() {
        const appStore = useAppStore();
        const settingsStore = useSettingsStore();
        if (!appStore.isUserRegistered || !settingsStore.settings.enableCloudSync) {
            remoteSyncVersion.value = null;
            remoteDeviceName.value = undefined;
            return;
        }
        isSyncing.value = true;
        remoteSyncVersion.value = 'loading';
        try {
            const { version, deviceName } = await fetchRemoteVersionOnly();
            remoteSyncVersion.value = version;
            remoteDeviceName.value = deviceName;
        } catch (error: any) {
            console.error("Failed to fetch remote sync version:", error);
            remoteSyncVersion.value = 'error';
            remoteDeviceName.value = undefined;
            emitter.emit('show-notification', { message: i18n.global.t('sync.errorCheckStatus', { error: error.message }), type: 'error' });
        } finally {
            isSyncing.value = false;
        }
    }

    /**
     * Is the backup in Drive newer than what this device last pulled or pushed? One metadata
     * request — deliberately not fetchRemoteVersionOnly, which downloads the whole backup zip.
     * Signs in first if needed, so call it from a click when no token is held yet.
     * Throws when Drive cannot be reached or sign-in is cancelled.
     */
    async function compareWithRemote(): Promise<'newer' | 'current' | 'no_backup'> {
        const settingsStore = useSettingsStore();
        const remoteStamp = await fetchRemoteBackupTimestamp();
        if (remoteStamp === 'no_backup') {
            remoteModifiedTime.value = null;
            return 'no_backup';
        }
        remoteModifiedTime.value = remoteStamp;
        // No stored stamp: this device has never synced (a new device, or sync just switched
        // on). Then any backup is newer than what is here.
        const lastSeen = settingsStore.settings.lastSeenRemoteTimestamp;
        const isNewer = !lastSeen || new Date(remoteStamp).getTime() > new Date(lastSeen).getTime();
        if (!isNewer) return 'current';
        remoteHasNewerData.value = true;
        return 'newer';
    }

    /**
     * Startup probe for the two-device case: device A pushes, device B needs to find out. Also
     * behind the refresh button in the top bar, which reports the returned outcome.
     *
     * Only when the stamp actually moved do we pay for the full version check (it names the
     * device), so the common "nothing changed" path stays one metadata request.
     *
     * Never surfaces an error itself. At launch a failure (offline, expired grant, the sign-in
     * popup blocked because no click started it) must stay silent — an error toast on every cold
     * start would be worse than the missing check. 'failed' lets a button say so instead.
     */
    async function checkRemoteForNewerData(): Promise<'newer' | 'current' | 'no_backup' | 'failed' | 'skipped'> {
        const appStore = useAppStore();
        const settingsStore = useSettingsStore();
        if (!isGoogleDriveEnabled || !appStore.isUserRegistered || !settingsStore.settings.enableCloudSync) return 'skipped';
        if (isSyncing.value) return 'skipped';

        try {
            const outcome = await compareWithRemote();
            if (outcome !== 'newer') return outcome;
            // Fills remoteDeviceName, so the toast can name the device that pushed instead of
            // saying "another device" — the whole point of stamping the name into the backup.
            await checkRemoteSyncVersion();
            emitter.emit('show-notification', {
                message: remoteDeviceName.value
                    ? i18n.global.t('sync.remoteNewerOnStartupNamed', { device: remoteDeviceName.value })
                    : i18n.global.t('sync.remoteNewerOnStartup'),
                type: 'info',
                duration: 6000
            });
            return 'newer';
        } catch (error: any) {
            console.warn('Sync: remote check failed, falling back to manual refresh.', error);
            return 'failed';
        }
    }

    /**
     * Uploads local state to Drive. Only ever called from a button — nothing in the app pushes
     * automatically, so a swipe costs one localStorage flag and no network at all.
     *
     * `force` is set by the manual "Save to Google Drive" buttons: an explicit backup should run
     * even when nothing is marked dirty, which is the normal state right after enabling sync.
     */
    async function pushChangesToCloud(force = false) {
        if (isSyncing.value) return;
        const settingsStore = useSettingsStore();
        const hasChanges = hasUnsyncedChanges();
        if (!hasChanges && !force) {
            emitter.emit('show-notification', { message: i18n.global.t('sync.noLocalChanges'), type: 'info' });
            return;
        }

        const localVersion = settingsStore.settings.syncVersion || 1;
        if (typeof remoteSyncVersion.value === 'number' && remoteSyncVersion.value > localVersion) {
            if (!window.confirm(i18n.global.t('sync.overwriteWarning', { remoteVersion: remoteSyncVersion.value, localVersion }))) {
                return;
            }
        }

        isSyncing.value = true;
        emitter.emit('show-notification', { message: i18n.global.t('sync.uploading'), type: 'info' });
        try {
            const modifiedTime = await uploadBackupToDrive();
            // Record our own write, otherwise the next startup check reads the stamp we just
            // created and reports it as another device's change.
            if (modifiedTime) await settingsStore.updateSetting('lastSeenRemoteTimestamp', modifiedTime);
            remoteHasNewerData.value = false;
            await checkRemoteSyncVersion();
            emitter.emit('show-notification', { message: i18n.global.t('sync.pushSuccess'), type: 'success' });
        } catch (error: any) {
            emitter.emit('show-notification', { message: i18n.global.t('sync.errorPush', { error: error.message }), type: 'error' });
        } finally {
            isSyncing.value = false;
        }
    }

    async function pullChangesFromCloud() {
        if (isSyncing.value) return;
        const settingsStore = useSettingsStore();
        const hasChanges = hasUnsyncedChanges();
        if (hasChanges) {
            if (!window.confirm(i18n.global.t('sync.discardWarning'))) {
                return;
            }
        }

        isSyncing.value = true;
        resetImportState();
        importStatus.inProgress = true;

        try {
            const backup = await downloadBackupFromDrive();
            if (!backup) {
                importStatus.completed = true;
                importStatus.error = true;
                importStatus.message = i18n.global.t('sync.noBackupFound');
                return;
            }

            const importResult = await importStateFromZip(backup.file, progressCallback);
            if (importResult.success) {
                // Order matters. reinitializeStoresAfterImport reloads settings from the backup
                // we just imported; updateSetting* persists the WHOLE settings object, so writing
                // before this line would save our stale pre-import settings over the restored
                // ones — the other device's settings would never actually arrive.
                await reinitializeStoresAfterImport();
                // We now hold exactly this remote state, so it must stop counting as newer.
                await settingsStore.updateSettings({
                    syncVersion: backup.remoteVersion,
                    lastSeenRemoteTimestamp: backup.modifiedTime ?? new Date().toISOString(),
                });
                remoteHasNewerData.value = false;
                // The backup we just took on was written by this device; keep the name so the
                // status line still reports the origin without re-downloading the zip.
                remoteDeviceName.value = backup.deviceName;
                clearUnsyncedChanges();
            }

            importStatus.completed = true;
            importStatus.error = !importResult.success;
            importStatus.message = importResult.message;
            importStatus.details = importResult.details || '';

        } catch (error: any) {
            importStatus.completed = true;
            importStatus.error = true;
            importStatus.message = i18n.global.t('sync.errorPull', { error: error.message });
        } finally {
            isSyncing.value = false;
            if (importStatus.completed && !importStatus.message.includes("Relaunch")) {
                importStatus.inProgress = false;
            }
        }
    }

    async function reinitializeStoresAfterImport() {
        console.log("Re-initializing all stores after data import...");
        const appStore = useAppStore();
        const settingsStore = useSettingsStore();
        useDictionaryStore().$reset();
        useListViewStore().$reset();
        useCustomMediaStore().$reset();
        appStore.$reset();
        await appStore.checkUserRegistration();
        await appStore.loadGlobalIndex();
        if (appStore.isUserRegistered) {
            await settingsStore.loadSettings();
            appStore.loadLastSelection();
        }
        console.log("Store re-initialization complete.");
    }

    function $reset() {
        isSyncing.value = false;
        resetImportState();
        remoteSyncVersion.value = null;
        remoteHasNewerData.value = false;
        remoteDeviceName.value = undefined;
        remoteModifiedTime.value = null;
    }

    return {
        isSyncing, importStatus, remoteSyncVersion, remoteHasNewerData, remoteDeviceName, remoteModifiedTime,
        compareWithRemote, checkRemoteSyncVersion, checkRemoteForNewerData, pushChangesToCloud, pullChangesFromCloud,
        resetImportState, reinitializeStoresAfterImport, $reset
    };
});
