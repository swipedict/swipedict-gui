import JSZip from 'jszip';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { db } from '@/services/db';
import type { StateExportManifest, WordMediaData, UserProgressMap, SrsData } from '@/types';
import { wordIdFromLegacyKey } from '@/types';
import { dataUrlToBlob, detectMimeType } from '@/utils/blobUtils';
import { getDeviceName } from '@/services/deviceService';
import i18n from '@/i18n';

// ==================================================================
// --- EXPORT LOGIC ---
// ==================================================================

/**
 * Gathers all user-specific data from the database and app store.
 * @returns A promise resolving to the raw data for the manifest.
 */
async function gatherFullStateData(): Promise<Omit<StateExportManifest, 'mediaManifest'>> {
    const userInfo = await db.userInfo.get('currentUser');
    const appSettings = await db.userSettings.get('user');
    const allProgressRecords = await db.userProgress.toArray();
    const allSrsData = await db.srsData.toArray();
    const reviewLog = await db.reviewLog.toArray();
    const allMediaData = await db.wordMedia.toArray();
    const allCapturedWords = await db.capturedWords.toArray();

    const progressByDictionary: { [key: string]: UserProgressMap } = {};
    allProgressRecords.forEach(record => {
        progressByDictionary[record.dictionaryPath] = record.progress;
    });

    return {
        exportFormatVersion: "1.1-versioned-state", // Updated format version
        timestamp: new Date().toISOString(),
        syncVersion: appSettings?.settings.syncVersion || 1, // Embed the sync version
        deviceName: getDeviceName(), // Which device produced this backup

        userInfo: userInfo ? { userName: userInfo.userName ?? 'anonymous', locale: userInfo.locale } : { userName: 'anonymous' },
        appSettings: appSettings?.settings,
        userProgress: progressByDictionary,
        srsData: allSrsData,
        reviewLog,
        allMedia: allMediaData,
        capturedWords: allCapturedWords,
    };
}

/**
 * Creates a full backup ZIP file of the user's state in memory.
 * This function now RETURNS the blob and filename instead of triggering a download.
 * @returns A promise resolving to an object with the backup data or an error message.
 */
export async function exportFullState(): Promise<{ success: boolean; message: string; data?: { zipBlob: Blob; filename: string } }> {
    try {
        const rawData = await gatherFullStateData();
        const zip = new JSZip();

        const manifest: StateExportManifest = {
            ...rawData,
            mediaManifest: []
        };

        for (const mediaItem of rawData.allMedia || []) {
            const { dictionaryPath, wordId } = mediaItem;
            const mediaManifestEntry: Partial<WordMediaData> = { dictionaryPath, wordId, lastUpdated: mediaItem.lastUpdated };
            let hasAnyMedia = false;

            const processMedia = async (dataUrl: string | undefined, type: 'drawing' | 'image' | 'userAudio') => {
                if (!dataUrl) return;
                const blobResult = dataUrlToBlob(dataUrl);
                if (blobResult) {
                    const filename = `media/${dictionaryPath}/${wordId}_${type}.${blobResult.extension}`;
                    zip.file(filename, blobResult.blob);
                    
                    if (type === 'drawing') mediaManifestEntry.drawingDataUrl = filename;
                    if (type === 'image') mediaManifestEntry.imageDataUrl = filename;
                    if (type === 'userAudio') mediaManifestEntry.userAudioDataUrl = filename;
                    hasAnyMedia = true;
                }
            };

            await processMedia(mediaItem.drawingDataUrl, 'drawing');
            await processMedia(mediaItem.imageDataUrl, 'image');
            await processMedia(mediaItem.userAudioDataUrl, 'userAudio');

            if (mediaItem.userTextNote && mediaItem.userTextNote.trim()) {
                const noteFilename = `media/${dictionaryPath}/${wordId}_note.txt`;
                zip.file(noteFilename, mediaItem.userTextNote);
                mediaManifestEntry.userTextNote = noteFilename; 
                hasAnyMedia = true;
            }

            if (hasAnyMedia) {
                manifest.mediaManifest.push(mediaManifestEntry as WordMediaData);
            }
        }
        
        // Explicitly ensure sensitive data like API keys are not in the manifest
        delete (manifest as any).apiKeys;
        
        // Remove the raw media data array before saving the manifest
        delete (manifest as any).allMedia;
        zip.file("manifest.json", JSON.stringify(manifest, null, 2));
        
        const zipBlob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const usernamePart = manifest.userInfo.userName?.replace(/\W/g, '_').toLowerCase() || 'user';
        const filename = `swipedict_backup_${usernamePart}_${timestamp}.zip`;

        // Return the data for the caller to handle (e.g., download or upload to Drive)
        return { 
            success: true, 
            message: i18n.global.t('backup.prepared'),
            data: { zipBlob, filename } 
        };

    } catch (error: any) {
        console.error("Full State Export Error:", error);
        return { success: false, message: i18n.global.t('backup.createError', { error: error.message }) };
    }
}


// ==================================================================
// --- IMPORT LOGIC ---
// ==================================================================

/** A file from the ZIP as a Data URL. The ZIP does not know its type, so its content decides. */
async function blobToDataUrl(untyped: Blob): Promise<string> {
    const type = detectMimeType(new Uint8Array(await untyped.slice(0, 16).arrayBuffer()));
    const blob = type ? new Blob([untyped], { type }) : untyped;
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

/**
 * Validates the structure and version of the manifest file.
 */
function validateManifest(manifest: any): manifest is StateExportManifest {
    if (typeof manifest !== 'object' || manifest === null) return false;
    const validVersions = ["1.0-full-state", "1.1-versioned-state"];
    if (!validVersions.includes(manifest.exportFormatVersion)) {
        throw new Error(i18n.global.t('backup.incompatibleVersion', { expected: validVersions.join(', '), found: manifest.exportFormatVersion }));
    }
    return true;
}

export type ImportProgressCallback = (data: { step: string; current: number; total: number; }) => void;

/**
 * Imports a full state backup from a ZIP file, overwriting existing data.
 * @param zipFile The user-selected ZIP file.
 * @param onProgress A callback function to report progress updates.
 * @returns A promise resolving to an object indicating the result of the import.
 */
export async function importStateFromZip(zipFile: File, onProgress: ImportProgressCallback): Promise<{ success: boolean; message: string; details?: string }> {
    const appStore = useAppStore();

    let zip: JSZip;
    let manifest: StateExportManifest;

    try {
        onProgress({ step: i18n.global.t('backup.readingZip'), current: 0, total: 100 });
        zip = await JSZip.loadAsync(zipFile);
        const manifestFile = zip.file("manifest.json");
        if (!manifestFile) throw new Error(i18n.global.t('backup.missingManifest'));
        
        const manifestContent = await manifestFile.async("string");
        const parsedManifest = JSON.parse(manifestContent);
        if (!validateManifest(parsedManifest)) throw new Error(i18n.global.t('backup.invalidManifest'));
        manifest = parsedManifest;
        onProgress({ step: i18n.global.t('backup.validated'), current: 10, total: 100 });
    } catch (error: any) {
        console.error("Import Service: Pre-flight check failed.", error);
        return { success: false, message: i18n.global.t('backup.validationError', { error: error.message }) };
    }

    try {
        let importedProgressCount = { new: 0, updated: 0 };
        let importedSrsCount = { new: 0, updated: 0 };
        let importedMediaCount = 0;

        if (manifest.userInfo) await db.userInfo.put({ ...manifest.userInfo, id: 'currentUser' });
        // Make sure to include the syncVersion from the manifest when importing settings
        if (manifest.appSettings) {
            const settingsToSave = { ...manifest.appSettings, syncVersion: manifest.syncVersion || 1 };
            await db.userSettings.put({ id: 'user', settings: settingsToSave });
        }

        // Nothing in an import is filtered by the server's current dictionary list any more.
        // Provisioning is transient; the user's work is not. Rows whose dictionary is absent sit
        // dormant in IndexedDB and become live again the moment that dictionary reappears.

        // 1. Smart Patch User Progress
        if (manifest.userProgress) {
            onProgress({ step: i18n.global.t('backup.importingProgress'), current: 20, total: 100 });
            // Like srsData below: kept regardless of whether the server still publishes this
            // dictionary. KEEP/IGNORED decisions are the user's work, not dictionary content.
            for (const [dictPath, progressData] of Object.entries(manifest.userProgress)) {
                const existingProgress = await db.userProgress.get(dictPath) || { dictionaryPath: dictPath, progress: {} };
                let hasChanges = false;
                for (const wordId in progressData) {
                    if (existingProgress.progress[wordId] !== progressData[wordId]) {
                        if (existingProgress.progress[wordId]) {
                            importedProgressCount.updated++;
                        } else {
                            importedProgressCount.new++;
                        }
                        existingProgress.progress[wordId] = progressData[wordId];
                        hasChanges = true;
                    }
                }
                if (hasChanges) await db.userProgress.put(existingProgress);
            }
        }

        // 2. Smart Patch SRS Data
        if (manifest.srsData) {
            onProgress({ step: i18n.global.t('backup.importingSrs'), current: 40, total: 100 });
            // Deliberately NOT filtered by the dictionaries the server currently publishes.
            // Learning history outlives provisioning: a dictionary that is retired, renamed or
            // temporarily missing from dictionaries.json used to make every import silently
            // delete that dictionary's review history, with no way back. Orphaned rows are
            // harmless — sessions query by dictionaryPath, so unmatched rows are never served —
            // and if the dictionary returns, the history is still there. Same reasoning as
            // capturedWords below, which was already exempted for exactly this reason.
            // Normalise legacy `<path>_<wordId>` keys from pre-v3 backups, otherwise importing
            // an older zip would add a duplicate row beside every already-migrated card.
            const srsToProcess = manifest.srsData.map(item => {
                // Older zips keyed on `<dictionaryPath>_<wordId>` and carried a separate
                // uniqueId field. Normalise here, at the boundary, so nothing downstream has to
                // know that shape ever existed.
                const legacy = item as SrsData & { uniqueId?: string };
                const wordId = wordIdFromLegacyKey(legacy.wordId ?? legacy.uniqueId ?? '');
                const { uniqueId: _discard, ...rest } = legacy;
                return { ...rest, wordId } as SrsData;
            // '' is a legal IndexedDB key, so an id-less row would not throw here — it would
            // quietly land as a junk card that every other id-less row then collides with.
            }).filter(item => !!item.wordId);
            const existingSrsItems = await db.srsData.bulkGet(srsToProcess.map(i => i.wordId));
            const itemsToPut: SrsData[] = [];
            
            srsToProcess.forEach((item, index) => {
                const existingItem = existingSrsItems[index];
                if (!existingItem) {
                    itemsToPut.push(item);
                    importedSrsCount.new++;
                } else if (JSON.stringify(item) !== JSON.stringify(existingItem)) {
                    itemsToPut.push(item);
                    importedSrsCount.updated++;
                }
            });

            if (itemsToPut.length > 0) await db.srsData.bulkPut(itemsToPut);
        }

        // Two devices each know the answers given on them; together that is the whole history.
        if (manifest.reviewLog?.length) await db.reviewLog.bulkPut(manifest.reviewLog);

        // 2b. Merge captured words (added in format 1.2; keyed by id, put is idempotent).
        // Not filtered by dictionary — captures must survive even if their dictionary is gone.
        if (manifest.capturedWords?.length) {
            // capturedWords is keyed on &id, so a row without one fails the same way the media
            // entries did. Drop those rather than lose the whole restore over them.
            const usableCaptures = manifest.capturedWords.filter(word => !!word?.id);
            const skipped = manifest.capturedWords.length - usableCaptures.length;
            if (skipped > 0) console.warn(`Import: skipped ${skipped} captured word(s) with no id.`);
            if (usableCaptures.length) await db.capturedWords.bulkPut(usableCaptures);
        }

        // 3. Smart Patch Media Data
        if (manifest.mediaManifest) {
            const totalMedia = manifest.mediaManifest.length;
            let processedMedia = 0;

            for (const mediaEntry of manifest.mediaManifest) {
                processedMedia++;
                const progressPercentage = 60 + Math.round((processedMedia / totalMedia) * 40);
                onProgress({ step: i18n.global.t('backup.importingMedia', { done: processedMedia, total: totalMedia }), current: progressPercentage, total: 100 });

                // Same legacy-key normalisation srsData gets above, and for the same reason:
                // backups written before the v4 key change carry `uniqueId` / `<path>_<wordId>`
                // instead of wordId. Without this the entry reached wordMedia.put with an
                // undefined primary key, which IndexedDB rejects ("Evaluating the object store's
                // key path did not yield a value") and which failed the whole import — after
                // progress and SRS had already been written, so the restore ended up half done.
                // Media and SRS must run through the same helper or a card's drawing would land
                // under a different key than its review record.
                const legacyMedia = mediaEntry as Partial<WordMediaData> & { uniqueId?: string };
                const mediaWordId = wordIdFromLegacyKey(legacyMedia.wordId ?? legacyMedia.uniqueId ?? '');
                if (!mediaWordId) {
                    console.warn('Import: skipping media entry with no usable wordId.', mediaEntry);
                    continue;
                }
                // Not filtered by the published dictionary list either. These are drawings,
                // recordings and notes the user made by hand — the least replaceable data in
                // the backup. Discarding them because a dictionary is momentarily absent from
                // dictionaries.json would be the worst version of this bug.
                const localMedia = await db.wordMedia.get(mediaWordId);
                const mediaToSave: Partial<WordMediaData> = {};
                let mediaWasAdded = false;

                let backupNoteContent: string | undefined;
                if (mediaEntry.userTextNote && mediaEntry.userTextNote.endsWith('.txt')) {
                     const noteFile = zip.file(mediaEntry.userTextNote);
                     if (noteFile) backupNoteContent = await noteFile.async("string");
                }
                if (backupNoteContent && backupNoteContent !== localMedia?.userTextNote) {
                    mediaToSave.userTextNote = backupNoteContent;
                    mediaWasAdded = true;
                }

                if (mediaEntry.drawingDataUrl && !localMedia?.drawingDataUrl) {
                    const file = zip.file(mediaEntry.drawingDataUrl);
                    if(file) {
                        mediaToSave.drawingDataUrl = await blobToDataUrl(await file.async("blob"));
                        mediaWasAdded = true;
                    }
                }
                if (mediaEntry.imageDataUrl && !localMedia?.imageDataUrl) {
                     const file = zip.file(mediaEntry.imageDataUrl);
                     if(file) {
                        mediaToSave.imageDataUrl = await blobToDataUrl(await file.async("blob"));
                        mediaWasAdded = true;
                     }
                }
                if (mediaEntry.userAudioDataUrl && !localMedia?.userAudioDataUrl) {
                     const file = zip.file(mediaEntry.userAudioDataUrl);
                     if(file) {
                        mediaToSave.userAudioDataUrl = await blobToDataUrl(await file.async("blob"));
                        mediaWasAdded = true;
                     }
                }
                
                if (mediaWasAdded) {
                    importedMediaCount++;
                    // dictionaryPath is descriptive only (see WordMediaData), so an old entry that
                    // lacks it keeps whatever the local row had rather than blocking the restore.
                    const finalMedia: WordMediaData = {
                        ...localMedia,
                        ...mediaToSave,
                        dictionaryPath: mediaEntry.dictionaryPath ?? localMedia?.dictionaryPath ?? '',
                        wordId: mediaWordId,
                        lastUpdated: Date.now(),
                    };
                    await db.wordMedia.put(finalMedia as WordMediaData);
                }
            }
        }

        let detailsMessage = i18n.global.t('backup.detailsProgress', { new: importedProgressCount.new, updated: importedProgressCount.updated });
        detailsMessage += '\n' + i18n.global.t('backup.detailsSrs', { new: importedSrsCount.new, updated: importedSrsCount.updated });
        detailsMessage += '\n' + i18n.global.t('backup.detailsMedia', { count: importedMediaCount });
        // The "N items skipped" line is gone with the filters that produced it: an import now
        // restores everything the backup contains, so there is nothing left to report as lost.


        await appStore.checkUserRegistration();
        await useSettingsStore().loadSettings();

        return { success: true, message: i18n.global.t('backup.importDone'), details: detailsMessage };
    } catch (error: any) {
        console.error("Full State Import Error:", error);
        return { success: false, message: i18n.global.t('backup.importError', { error: error.message }) };
    }
}