import Dexie, { type Table } from 'dexie';
import type {
    GlobalIndex, CachedGlobalIndex, CachedDictionaryIndexTimestamp,
    UserProgressMap, WordMediaData, UserInfo, AppSettings, CachedAppSettings,
    SrsData, ReviewLogEntry, ImageThumbnail, DictionaryIndexContent, CapturedWord
} from '@/types';
import { clearAudioCache } from '@/composables/useAudioPlayer';

export interface CachedDictionaryIndex {
    path: string; // The dictionary path acts as the primary key
    content: DictionaryIndexContent;
    fetchedAt: number;
}

/** One synthesised speech clip, from the removed OpenAI speech cache (ai/openAiTts.ts, dropped
 *  2026-12-18). The table stays so existing databases keep opening; nothing writes it any more. */
export interface TtsCacheEntry {
    id: string;
    audio: Blob;
    bytes: number;
    createdAt: number;
}

const DB_VERSION = 1;

// --- Unsynced-changes flag ---
// Single owner of this key. It used to be a bare string repeated across six call sites in four
// modules, each free to set it to whatever it liked.
const DIRTY_FLAG_KEY = 'hasUnsyncedChanges';

// Mirrors the stored value so the common case — already dirty — costs nothing. A swipe writes
// twice (userProgress + srsData), so an unguarded setItem ran hundreds of times per session.
let sessionKnownDirty = localStorage.getItem(DIRTY_FLAG_KEY) === 'true';

/** Called by the DBCore middleware on every tracked write. Only ever flips false -> true. */
function markSessionAsDirty() {
    if (sessionKnownDirty) return;
    localStorage.setItem(DIRTY_FLAG_KEY, 'true');
    sessionKnownDirty = true;
}

/** True when local data has changed since the last successful push or pull. */
export function hasUnsyncedChanges(): boolean {
    return localStorage.getItem(DIRTY_FLAG_KEY) === 'true';
}

/** Called by the sync code once local state has been safely uploaded, or replaced by a pull. */
export function clearUnsyncedChanges(): void {
    localStorage.setItem(DIRTY_FLAG_KEY, 'false');
    sessionKnownDirty = false;
}

export class SwipeDictDexie extends Dexie {
  // --- Table Definitions ---
  globalDictionaries!: Table <CachedGlobalIndex, 'global'>;
  dictionaryIndexTimestamps!: Table<CachedDictionaryIndexTimestamp, string>; 
  userProgress!: Table<{ dictionaryPath: string; progress: UserProgressMap }, string>;
  wordMedia!: Table<WordMediaData, string>; 
  userSettings!: Table<CachedAppSettings, 'user'>;
  userInfo!: Table<UserInfo & { id: 'currentUser' }, 'currentUser'>;
  srsData!: Table<SrsData, string>; 
  reviewLog!: Table<ReviewLogEntry, [string, number]>;
  introducedToday!: Table<{ wordId: string; dateIntroduced: string; dictionaryPath: string }, string>;
  imageThumbnails!: Table<ImageThumbnail, string>;
  cachedIndexes!: Table<CachedDictionaryIndex, string>;
  capturedWords!: Table<CapturedWord, string>;
  ttsCache!: Table<TtsCacheEntry, string>;

  constructor() {
    super('SwipeDictDB_v4');

    this.version(DB_VERSION).stores({
      globalDictionaries: 'id',
      dictionaryIndexTimestamps: 'dictionaryPath',
      userProgress: 'dictionaryPath',
      wordMedia: 'id, dictionaryPath, wordId',
      userSettings: 'id',
      userInfo: 'id',
      srsData: '&uniqueId, dictionaryPath, wordId, nextReviewDate, state',
      introducedToday: '&uniqueId, dateIntroduced',
      imageThumbnails: 'id',
      cachedIndexes: 'path',
    });

    // v2: capture inbox for lookup misses. Additive — earlier tables carry forward.
    this.version(2).stores({
      capturedWords: '&id, normalizedTerm, createdAt',
    });

    // v3/v4: re-key SRS, media and the new-card ledger on wordId.
    //
    // Versions 1 and 2 above describe what those versions actually WERE and must not be edited —
    // Dexie only applies a store definition when the version number rises, so rewriting history
    // silently does nothing: the browser keeps the original keyPaths while the app writes records
    // shaped for the new ones, and every put fails with "key path did not yield a value".
    //
    // A primary key cannot be altered in place, so the change needs two steps: drop the stores,
    // then recreate them. Dropping discards their contents, which is the agreed behaviour here —
    // no migration, clean slate, restore from a backup if the data is wanted.
    this.version(3).stores({
      srsData: null,
      wordMedia: null,
      introducedToday: null,
    });

    this.version(4).stores({
      srsData: '&wordId, dictionaryPath, nextReviewDate, state',
      wordMedia: '&wordId, dictionaryPath',
      introducedToday: '&wordId, dateIntroduced, dictionaryPath',
    });

    // v5: cache for AI-synthesised speech. Additive, and deliberately outside the sync set —
    // it is paid-for but reproducible data, and shipping it in every full-snapshot backup
    // would re-upload every dialogue ever spoken, forever.
    this.version(5).stores({
      ttsCache: '&id, createdAt',
    });

    // v6: every answer given, additive. Keyed so that restoring a backup twice changes nothing.
    this.version(6).stores({
      reviewLog: '&[wordId+reviewedAt], wordId',
    });
  }
}

export const db = new SwipeDictDexie();

const TABLES_TRACKED_FOR_SYNC = new Set(['userProgress', 'wordMedia', 'userSettings', 'srsData']);

// Dexie dispatches writes through DBCore.table(name).mutate(), never DBCore.mutate(). The
// previous version of this middleware added `mutate` to the DBCore object itself, where nothing
// calls it — so markSessionAsDirty never ran, hasUnsyncedChanges stayed 'false' forever, and
// every "you have unsynced changes" code path was dead. That is why Push sat permanently
// disabled and only a forced upload could reach Drive. Wrapping the table restores it.
db.use({
  stack: "dbcore",
  name: "DirtyStateTracker",
  create(downlevelDatabase) {
    return {
      ...downlevelDatabase,
      table(tableName: string) {
        const downlevelTable = downlevelDatabase.table(tableName);
        if (!TABLES_TRACKED_FOR_SYNC.has(tableName)) return downlevelTable;
        return {
          ...downlevelTable,
          mutate: (req) => {
            if (req.type === 'put' || req.type === 'add' || req.type === 'delete') {
              markSessionAsDirty();
            }
            return downlevelTable.mutate(req);
          },
        };
      },
    };
  },
});


// --- User Info & App Settings ---

export async function getUserInfo(): Promise<UserInfo | undefined> {
    const result = await db.userInfo.get('currentUser');
    if (result) {
        const { id, ...userInfo } = result;
        return userInfo as UserInfo;
    }
    return undefined;
}
export async function saveUserInfo(userInfo: UserInfo): Promise<void> { await db.userInfo.put({ ...userInfo, id: 'currentUser' }); }
export async function deleteUserInfo(): Promise<void> { await db.userInfo.delete('currentUser'); }
export async function getAppSettings(): Promise<AppSettings | undefined> { return (await db.userSettings.get('user'))?.settings; }
export async function saveAppSettings(settings: AppSettings): Promise<void> {
    await db.userSettings.put({ id: 'user', settings });
}

// --- Dictionary Index Caching ---

export async function getCachedGlobalDicts(): Promise<CachedGlobalIndex | undefined> { return await db.globalDictionaries.get('global'); }
export async function cacheGlobalDicts(indexData: GlobalIndex): Promise<void> {
    const payloadToCache: CachedGlobalIndex = {
        id: 'global',
        ...JSON.parse(JSON.stringify(indexData)),
        timestamp: Date.now()
    };
    await db.globalDictionaries.put(payloadToCache);
}
export async function getCachedDictionaryIndex(path: string): Promise<CachedDictionaryIndex | undefined> {
    return await db.cachedIndexes.get(path);
}
export async function cacheDictionaryIndex(path: string, content: DictionaryIndexContent): Promise<void> {
    await db.cachedIndexes.put({ path, content, fetchedAt: Date.now() });
}

// --- User Progress ---

export async function getProgressForDictionary(dictionaryPath: string): Promise<UserProgressMap> { return (await db.userProgress.get(dictionaryPath))?.progress || {}; }
export async function saveProgressForDictionary(dictionaryPath: string, progress: UserProgressMap): Promise<void> {
    if (Object.keys(progress).length > 0) {
        await db.userProgress.put({ dictionaryPath, progress });
    } else {
        await db.userProgress.delete(dictionaryPath);
    }
}

// --- User-Specific Word Media (Notes, Drawings, etc.) ---

export async function getMediaForWord(wordId: string): Promise<WordMediaData | undefined> { return await db.wordMedia.get(wordId); }
export async function saveMediaForWord(dictionaryPath: string, wordId: string, mediaUpdates: Partial<Pick<WordMediaData, 'drawingDataUrl' | 'imageDataUrl' | 'userAudioDataUrl' | 'userTextNote'>>): Promise<void> {
    const existing = await db.wordMedia.get(wordId);
    const dataToSave: Partial<WordMediaData> = { dictionaryPath, wordId, lastUpdated: Date.now(), ...existing, ...mediaUpdates };
    (Object.keys(dataToSave) as Array<keyof WordMediaData>).forEach(key => { if (dataToSave[key] === undefined) { delete dataToSave[key]; } });
    const hasMediaContent = !!dataToSave.drawingDataUrl || !!dataToSave.imageDataUrl || !!dataToSave.userAudioDataUrl || !!dataToSave.userTextNote;
    if (hasMediaContent) {
        await db.wordMedia.put(dataToSave as WordMediaData);
    } else if (existing) {
        await db.wordMedia.delete(wordId);
    }
}

// --- Spaced Repetition System (SRS) ---

export async function getSrsData(wordId: string): Promise<SrsData | undefined> { return await db.srsData.get(wordId); }
export async function saveSrsData(data: SrsData): Promise<void> {
    await db.srsData.put(data);
}
/** An answered card and the answer, both or neither. */
export async function saveReview(card: SrsData, answer: ReviewLogEntry): Promise<void> {
    await db.transaction('rw', db.srsData, db.reviewLog, async () => {
        await db.srsData.put(card);
        await db.reviewLog.put(answer);
    });
}
/** The history goes, too: if the word is learned again, it starts anew. */
export async function deleteSrsData(wordId: string): Promise<void> {
    await db.transaction('rw', db.srsData, db.reviewLog, async () => {
        await db.srsData.delete(wordId);
        await db.reviewLog.where('wordId').equals(wordId).delete();
    });
}
export async function getDueSrsCardsForSession(dictionaryPath: string, now: number, newCardLimit: number): Promise<SrsData[]> {
    const reviewAndLapsedCards = await db.srsData.where('dictionaryPath').equals(dictionaryPath).and(card => (card.state === 'review' || card.state === 'learning' || card.state === 'lapsed') && card.nextReviewDate <= now).sortBy('nextReviewDate');
    let cardsForSession = [...reviewAndLapsedCards];
    if (newCardLimit > 0) {
        // Cards are marked "introduced" when first ANSWERED (see srsService.answerCard), not
        // when merely selected here. Two consequences, both intended:
        //  - an abandoned session costs nothing: unanswered new cards return next time;
        //  - the limit is a true daily cap: today's already-answered new cards shrink the
        //    remaining quota instead of every session handing out a fresh newCardLimit.
        const newCardsIntroducedToday = await getIntroducedTodayIds(dictionaryPath);
        const remainingQuota = Math.max(0, newCardLimit - newCardsIntroducedToday.size);
        let newCardsAddedToSession = 0;
        const potentialNewCards = await db.srsData.where({ dictionaryPath: dictionaryPath, state: 'new' }).limit(newCardLimit * 2).toArray();
        for (const newCard of potentialNewCards) {
            if (newCardsAddedToSession >= remainingQuota) break;
            if (!newCardsIntroducedToday.has(newCard.wordId)) {
                cardsForSession.push(newCard);
                newCardsAddedToSession++;
            }
        }
    }
    return cardsForSession;
}
/**
 * How many cards a session would actually serve right now.
 *
 * Deliberately delegates to getDueSrsCardsForSession rather than running its own count query:
 * a plain `nextReviewDate <= now` count includes every new card (they are created due, see
 * srsService.createInitialSrsData) and so ignores the newCardsPerDay cap. That made the review
 * tile promise a backlog the session would never hand out — finishing every offered card still
 * left a non-zero count. Sharing one code path means the two can no longer disagree.
 */
export async function getDueSrsCardsCount(dictionaryPath: string, now: number, newCardLimit: number): Promise<number> {
    return (await getDueSrsCardsForSession(dictionaryPath, now, newCardLimit)).length;
}
/** Records that a new card was answered for the first time today. Idempotent (keyed put). */
export async function markCardAsIntroduced(wordId: string, dictionaryPath: string): Promise<void> {
    await db.introducedToday.put({ wordId, dateIntroduced: new Date().toISOString().split('T')[0], dictionaryPath });
}
async function getIntroducedTodayIds(dictionaryPath: string): Promise<Set<string>> {
    const todayStr = new Date().toISOString().split('T')[0];
    const records = await db.introducedToday.where('dateIntroduced').equals(todayStr).toArray();
    // Matches on the stored field rather than a string prefix. The old prefix test would also
    // have matched a longer path sharing the same stem (e.g. "ms-ro" against "ms-ro-advanced").
    return new Set(records.filter(r => r.dictionaryPath === dictionaryPath).map(r => r.wordId));
}
export async function cleanupOldIntroducedCards(): Promise<void> {
    const yesterdayStr = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    // --- THIS IS THE FIX: Corrected the variable name from "yesterstr" to "yesterdayStr" ---
    await db.introducedToday.where('dateIntroduced').below(yesterdayStr).delete();
}

// --- Image Thumbnails ---

export async function getThumbnail(id: string): Promise<ImageThumbnail | undefined> { return await db.imageThumbnails.get(id); }
export async function saveThumbnail(thumbnail: ImageThumbnail): Promise<void> { await db.imageThumbnails.put(thumbnail); }
export async function deleteThumbnail(id: string): Promise<void> { await db.imageThumbnails.delete(id); }

// --- Full Data Management ---

export async function clearAllLocalData(): Promise<void> {
    await Promise.all([
        db.userProgress.clear(), db.wordMedia.clear(), db.userInfo.clear(),
        db.userSettings.clear(), db.globalDictionaries.clear(),
        db.dictionaryIndexTimestamps.clear(), db.srsData.clear(), db.reviewLog.clear(),
        db.introducedToday.clear(), db.imageThumbnails.clear(),
        db.cachedIndexes.clear(), db.capturedWords.clear(),
    ]);
    await clearAudioCache();
}

// --- Captured Words (lookup-miss inbox) ---

export async function saveCapturedWord(word: CapturedWord): Promise<void> { await db.capturedWords.put(word); }
export async function deleteCapturedWord(id: string): Promise<void> { await db.capturedWords.delete(id); }
export async function getAllCapturedWords(): Promise<CapturedWord[]> {
    return await db.capturedWords.orderBy('createdAt').reverse().toArray();
}