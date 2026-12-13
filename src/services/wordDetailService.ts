/**
 * Fetches a single word's detail record.
 *
 * Split out of `useWordDetail` so callers that are not a component with reactive inputs — the
 * audio review queue walks a list of words one at a time — can reach the same records through
 * the same HTTP cache. Two copies of the cache name and the filename-from-index dance would
 * drift the first time either changed.
 */

import { useDictionaryStore } from '@/stores/dictionaryStore';
import type { WordDetail } from '@/types';
import { BASE_SERVER_URL } from '@/config';

const DETAILS_CACHE_NAME = 'swipedict-details-cache-v1';

export interface FetchedWordDetail {
    detail: WordDetail;
    contentVersion: number;
}

/**
 * @param signal aborts the network request; a cache hit may still resolve.
 * @throws if the dictionary index has no entry for `wordId`, or the fetch fails.
 */
export async function fetchWordDetail(
    dictionaryPath: string,
    wordId: string,
    signal?: AbortSignal,
): Promise<FetchedWordDetail> {
    const dictionaryStore = useDictionaryStore();

    if (dictionaryStore.currentDictionaryPath !== dictionaryPath || dictionaryStore.masterList.length === 0) {
        await dictionaryStore.loadDictionaryIndex(dictionaryPath);
        if (dictionaryStore.dictionaryError) {
            throw new Error(`Failed to load dictionary index: ${dictionaryStore.dictionaryError}`);
        }
    }

    const wordIndexInfo = dictionaryStore.getFilenameForWord(wordId);
    if (!wordIndexInfo) throw new Error(`Word ID "${wordId}" not found in the current dictionary index.`);

    // The filename from the index already carries the version; no cache-busting query needed.
    const detailUrl = `${BASE_SERVER_URL}/${dictionaryPath}/${wordIndexInfo.filename}`;

    const cache = await caches.open(DETAILS_CACHE_NAME);
    let response = await cache.match(detailUrl);
    if (!response) {
        response = await fetch(detailUrl, { signal });
        if (response.ok) cache.put(detailUrl, response.clone());
    }

    if (!response.ok) throw new Error(`HTTP ${response.status} fetching word detail`);

    return { detail: await response.json(), contentVersion: wordIndexInfo.contentVersion };
}
