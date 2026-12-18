import { exportFullState, importStateFromZip, type ImportProgressCallback } from './stateService';
import emitter from './emitter';
import type { StateExportManifest } from '@/types';
import JSZip from 'jszip';
import { clearUnsyncedChanges } from './db';
// DO NOT import appStore here to prevent circular dependencies.
// It will be imported dynamically inside the functions that need it.

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const DRIVE_API_SCOPES = 'https://www.googleapis.com/auth/drive.appdata';
const STATE_BACKUP_FILENAME = 'state_backup.zip';

let tokenClient: google.accounts.oauth2.TokenClient | null = null;
let accessToken: string | null = null;
let gisLoaded = false;
let gisLoadPromise: Promise<void> | null = null;
/** Rejects the sign-in in flight when Google reports the popup closed or blocked. Without it
 *  that sign-in would wait forever and every button behind it would stay disabled. */
let failPendingSignIn: ((error: Error) => void) | null = null;

// A simple flag to know if the feature is enabled.
export const isGoogleDriveEnabled = !!CLIENT_ID;

function loadGisClient(): Promise<void> {
    if (!isGoogleDriveEnabled) return Promise.resolve(); // Do nothing if not enabled
    if (gisLoaded) return Promise.resolve();
    if (gisLoadPromise) return gisLoadPromise;
    gisLoadPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = () => { gisLoaded = true; resolve(); };
        script.onerror = () => reject(new Error("Failed to load Google Sign-In script."));
        document.body.appendChild(script);
    });
    return gisLoadPromise;
}

async function initTokenClient() {
    if (!isGoogleDriveEnabled) return;
    if (tokenClient) return;
    await loadGisClient();
    try {
        tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: CLIENT_ID,
            scope: DRIVE_API_SCOPES,
            callback: (tokenResponse) => { accessToken = tokenResponse?.access_token ?? null; },
            error_callback: (error) => {
                failPendingSignIn?.(new Error(error.message || error.type || 'Google sign-in was not completed.'));
                failPendingSignIn = null;
            },
        });
    } catch (error) {
        console.error("Error initializing Google token client:", error);
        throw error;
    }
}

/**
 * Starts loading Google's sign-in script, on the press of a control that is about to sign in.
 * The script is not in index.html: Google learns nothing about visitors who never use Drive.
 * Starting on pointerdown gives the download a head start, so the popup still opens while the
 * browser counts the click as fresh. Opens nothing itself.
 */
export async function prepareGoogleSignIn(): Promise<void> {
    if (!isGoogleDriveEnabled) return;
    try { await initTokenClient(); } catch { /* the click will retry and report it */ }
}

async function signIn(): Promise<void> {
    if (!isGoogleDriveEnabled) {
        return Promise.reject(new Error("Google Drive integration is not configured."));
    }
    return new Promise(async (resolve, reject) => {
        try { await initTokenClient(); } catch (e) { return reject(e); }
        accessToken = null;
        failPendingSignIn = reject;
        tokenClient!.callback = (tokenResponse) => {
            failPendingSignIn = null;
            if (tokenResponse && tokenResponse.access_token) {
                accessToken = tokenResponse.access_token;
                resolve();
            } else {
                accessToken = null;
                reject(new Error("Authentication failed or was cancelled by user."));
            }
        };
        tokenClient!.requestAccessToken({ prompt: '' });
    });
}

async function getRemoteBackupFile(): Promise<{ id: string, modifiedTime?: string } | null> {
    if (!isGoogleDriveEnabled) return null;
    if (!accessToken) await signIn();
    const searchUrl = new URL('https://www.googleapis.com/drive/v3/files');
    searchUrl.searchParams.append('spaces', 'appDataFolder');
    searchUrl.searchParams.append('q', `name='${STATE_BACKUP_FILENAME}'`);
    searchUrl.searchParams.append('fields', 'files(id,modifiedTime)');

    const response = await fetch(searchUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) throw new Error('Could not search for remote backup file.');

    const result = await response.json();
    return result.files?.[0] || null;
}

/**
 * The remote backup's Drive modifiedTime (RFC 3339), or 'no_backup'.
 *
 * Metadata only — deliberately NOT fetchRemoteVersionOnly, which reads syncVersion out of the
 * manifest and therefore downloads the whole backup zip (see getRemoteSyncVersion). That cost is
 * fine behind a button but not on every app start, which is the only reason this exists: it is
 * the cheap "has the other device touched anything?" probe.
 */
export async function fetchRemoteBackupTimestamp(): Promise<string | 'no_backup'> {
    if (!isGoogleDriveEnabled) return 'no_backup';
    if (!accessToken) await signIn();
    const remoteFile = await getRemoteBackupFile();
    if (!remoteFile?.modifiedTime) return 'no_backup';
    return remoteFile.modifiedTime;
}

/** Uploads local state and returns the resulting Drive modifiedTime, so the caller can record
 *  it as "the remote state we already have" and not flag our own push as a foreign change. */
export async function uploadBackupToDrive(): Promise<string | null> {
    const { useSettingsStore } = await import('@/stores/settingsStore');
    const settingsStore = useSettingsStore();

    if (!isGoogleDriveEnabled) return null;
    if (!accessToken) await signIn();

    const existingFile = await getRemoteBackupFile();
    const existingFileId = existingFile?.id;

    const newVersion = (settingsStore.settings.syncVersion || 1) + 1;
    await settingsStore.updateSetting('syncVersion', newVersion);

    const updatedExport = await exportFullState();
    if (!updatedExport.success || !updatedExport.data) {
        await settingsStore.updateSetting('syncVersion', newVersion - 1); // Revert version increment on failure
        throw new Error("Failed to re-export state with incremented version.");
    }

    const metadata = { name: STATE_BACKUP_FILENAME, mimeType: 'application/zip' };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', updatedExport.data.zipBlob);

    // fields=modifiedTime: the default upload response omits it, and we need the stamp Drive
    // actually recorded for this write.
    let uploadUrl = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=modifiedTime';
    let method = 'POST';

    if (existingFileId) {
        uploadUrl = `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=modifiedTime`;
        method = 'PATCH';
    } else {
        (metadata as any).parents = ['appDataFolder'];
        form.set('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    }

    const response = await fetch(uploadUrl, { method, headers: { Authorization: `Bearer ${accessToken}` }, body: form });
    if (!response.ok) {
        const errorData = await response.json();
        await settingsStore.updateSetting('syncVersion', newVersion - 1); // Revert on failure
        throw new Error(errorData.error.message || `Upload failed with status ${response.status}`);
    }

    clearUnsyncedChanges();

    // Parsing the stamp must never fail the upload — the bytes are already safely in Drive.
    try {
        const uploaded = await response.json();
        return uploaded?.modifiedTime ?? null;
    } catch {
        return null;
    }
}

async function downloadStateBackup(fileId: string): Promise<Blob> {
    if (!isGoogleDriveEnabled) throw new Error("Google Drive integration is not configured.");
    if (!accessToken) await signIn(); // Ensure we are signed in
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error.message || `Download failed with status ${response.status}`);
    }
    return response.blob();
}

export async function downloadBackupFromDrive(): Promise<{ file: File, remoteVersion: number, modifiedTime: string | null, deviceName?: string } | null> {
    if (!isGoogleDriveEnabled) throw new Error("Google Drive integration is not configured.");
    if (!accessToken) await signIn();

    const remoteFile = await getRemoteBackupFile();
    if (!remoteFile) return null;

    const summary = await readRemoteManifestSummary(remoteFile.id);
    if (summary === null) throw new Error("Could not read remote backup version.");

    const blob = await downloadStateBackup(remoteFile.id);
    const file = new File([blob], STATE_BACKUP_FILENAME, { type: 'application/zip' });
    return { file, remoteVersion: summary.syncVersion, modifiedTime: remoteFile.modifiedTime ?? null, deviceName: summary.deviceName };
}


// --- MODIFICATION START: Removed the faulty partial download logic ---
/** Version plus the pushing device's name — both live in the same manifest, and this already
 *  pays for a full download, so reading the name here costs nothing extra. */
async function readRemoteManifestSummary(fileId: string): Promise<{ syncVersion: number; deviceName?: string } | null> {
    if (!isGoogleDriveEnabled) return null;
    if (!accessToken) await signIn();

    try {
        // Go straight to the reliable full download.
        const fullBlob = await downloadStateBackup(fileId);
        const zip = await JSZip.loadAsync(fullBlob);
        const manifestFile = zip.file("manifest.json");
        if (!manifestFile) return null;

        const content = await manifestFile.async("string");
        const manifest = JSON.parse(content) as StateExportManifest;
        return { syncVersion: manifest.syncVersion || 1, deviceName: manifest.deviceName };
    } catch (e) {
        console.error("Error reading remote manifest from backup file:", e);
        return null;
    }
}
// --- MODIFICATION END ---

export async function fetchRemoteVersionOnly(): Promise<{ version: number | 'no_backup'; deviceName?: string }> {
    if (!isGoogleDriveEnabled) return { version: 'no_backup' };
    if (!accessToken) await signIn();
    const remoteFile = await getRemoteBackupFile();
    if (!remoteFile) {
        return { version: 'no_backup' };
    }
    const summary = await readRemoteManifestSummary(remoteFile.id);
    if (!summary) return { version: 'no_backup' };
    return { version: summary.syncVersion, deviceName: summary.deviceName };
}