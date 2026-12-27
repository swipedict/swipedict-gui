import type { GlobalIndex } from './dictionary';
export type UserState = 'NONE' | 'KEEP' | 'IGNORED';

export interface UserInfo {
    id?: 'currentUser';
    userName: string | null;
    locale?: string;
}

export interface AppSettings {
    syncVersion?: number; // The version number for cloud sync state
    enableCloudSync?: boolean; // User preference to enable/disable cloud sync
    /** Drive modifiedTime (RFC 3339) of the remote backup this device last pushed or pulled.
     *  The startup check compares the live stamp against this to spot another device's write. */
    lastSeenRemoteTimestamp?: string;
    initialListDisplay: 'all' | 'sourceOnly' | 'targetOnly';
    playSoundOnTap: boolean;
    revealOnTap: boolean;
    revealOnSwipe: boolean;
    preferUserAudio: boolean;
    disableTTSFallback: boolean;
    newCardsPerDay: number;
    srsQuestionSide: 'mixed' | 'source' | 'target';
    detailViewDefaultVisibility: 'all' | 'sourceOnly' | 'targetOnly';
    /** Shows the "order a story by mail" button on the learning summary. Off by default: the
     *  mailbox only answers senders its owner allowed, so for everyone else it does nothing. */
    storyByMail?: boolean;
    /** No longer written: moved to listeningSettings.ts, which takes over what was chosen here. */
    audioReviewPause?: number | 'key';
}

// --- Persistence & Database Types (Dexie) ---
export interface CachedGlobalIndex extends GlobalIndex {
    id: 'global';
    timestamp: number;
}
export interface CachedDictionaryIndexTimestamp {
    dictionaryPath: string;
    lastKnownServerUpdate: number;
}
export type UserProgressMap = { [wordId: string]: 'KEEP' | 'IGNORED'; };

export interface CachedAppSettings {
    id: 'user';
    settings: AppSettings;
}

/**
 * A word captured on a lookup miss (e.g. while reading a book) — the raw material
 * for later enrichment into a full dictionary entry. Lives only in local storage
 * and backups until promoted by the enrichment pipeline.
 */
export interface CapturedWord {
    id: string;
    term: string;            // as encountered in the source text
    normalizedTerm: string;  // normalizeSearchText(term), for dedup and lookup marking
    context?: string;        // the sentence it appeared in
    note?: string;
    dictionaryPath: string;  // dictionary that was active at capture time
    createdAt: number;
}

/**
 * Shape of the backup ZIP's manifest.json (see stateService). capturedWords was added
 * in format 1.2; older backups simply lack the field.
 */
export interface StateExportManifest {
    exportFormatVersion: string;
    timestamp: string;
    syncVersion: number;
    /** Name of the device that wrote this backup, so a pull can say where the data came from.
     *  Added after format 1.1; older backups simply lack the field. */
    deviceName?: string;
    userInfo: { userName: string; locale?: string };
    appSettings?: AppSettings;
    userProgress: { [dictionaryPath: string]: UserProgressMap };
    srsData: import('./srs').SrsData[];
    /** Since 2026-12-27; older backups lack it. */
    reviewLog?: import('./srs').ReviewLogEntry[];
    allMedia?: import('./components').WordMediaData[];
    mediaManifest: Array<Partial<import('./components').WordMediaData>>;
    capturedWords?: CapturedWord[];
}