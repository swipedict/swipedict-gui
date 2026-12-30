import { useDictionaryStore } from '@/stores/dictionaryStore';
import { BASE_SERVER_URL, MEDIA_BASE_URL } from '@/config';
import type { DictionaryMeta, WordEntry } from '@/types';
import { fileOf, forgetFormerVersions } from './keptFiles';

const AUDIO_CACHE_NAME = 'swipedict-audio-cache-v1';
const DETAILS_CACHE_NAME = 'swipedict-details-cache-v1';
const BATCH_SIZE = 10; // Process 10 files concurrently

export type DownloadType = 'audio' | 'details' | 'all';
export type ProgressCallback = (progress: { current: number; total: number; type: DownloadType }) => void;

const audioUrlsOf = (words: WordEntry[]) => words
    .map(word => word.target?.audioUrl)
    .filter((url): url is string => !!url)
    .map(relativeUrl => `${MEDIA_BASE_URL}${relativeUrl}`);

/** The filename from the index carries a hash of the content. */
const detailUrlsOf = (dictionary: DictionaryMeta, words: WordEntry[]) => words
    .filter(word => word.filename)
    .map(word => `${BASE_SERVER_URL}/${dictionary.path}/${word.filename}`);

/**
 * What had been downloaded for offline use, in whatever version. Single files are also kept while
 * learning, so it takes at least half of them. The index of the dictionary has to be loaded.
 */
export async function keptForOffline(dictionary: DictionaryMeta): Promise<Exclude<DownloadType, 'all'>[]> {
    const words = useDictionaryStore().masterList;
    const isKept = async (cacheName: string, urls: string[]) => {
        const kept = new Set((await (await caches.open(cacheName)).keys()).map(({ url }) => fileOf(url)));
        return urls.length > 0 && urls.filter(url => kept.has(fileOf(url))).length >= urls.length / 2;
    };
    const [details, audio] = await Promise.all([
        isKept(DETAILS_CACHE_NAME, detailUrlsOf(dictionary, words)),
        isKept(AUDIO_CACHE_NAME, audioUrlsOf(words)),
    ]);
    return [...(details ? ['details' as const] : []), ...(audio ? ['audio' as const] : [])];
}

/**
 * Downloads all target language audio files for a given dictionary and stores them in the cache.
 */
export async function downloadDictionaryAudio(
    dictionary: DictionaryMeta,
    onProgress: ProgressCallback,
    signal: AbortSignal
): Promise<{ success: number, skipped: number, errors: number }> {
    const dictionaryStore = useDictionaryStore();
    if (dictionaryStore.currentDictionaryPath !== dictionary.path) {
        await dictionaryStore.loadDictionaryIndex(dictionary.path);
    }
    if (signal.aborted) throw new Error("Aborted");

    const audioUrls = audioUrlsOf(dictionaryStore.masterList);

    const cache = await caches.open(AUDIO_CACHE_NAME);
    const renewed: string[] = [];
    let completed = 0;
    let skipped = 0;
    let errors = 0;

    for (let i = 0; i < audioUrls.length; i += BATCH_SIZE) {
        if (signal.aborted) throw new Error("Aborted");
        const batch = audioUrls.slice(i, i + BATCH_SIZE);
        const batchPromises = batch.map(async (url) => {
            if (signal.aborted) return;
            const cachedResponse = await cache.match(url);
            if (cachedResponse) {
                skipped++;
                return;
            }
            try {
                const response = await fetch(url, { signal });
                if (response.ok) {
                    await cache.put(url, response);
                    renewed.push(url);
                } else if (response.status !== 404) {
                    errors++;
                }
            } catch (fetchError: any) {
                if (fetchError.name !== 'AbortError') errors++;
            }
        });

        await Promise.all(batchPromises);
        completed += batch.length;
        onProgress({ current: completed, total: audioUrls.length, type: 'audio' });
    }
    await forgetFormerVersions(cache, renewed);
    return { success: completed - skipped - errors, skipped, errors };
}

/**
 * Downloads all detail.json files for a given dictionary and stores them in the cache.
 */
export async function downloadDictionaryDetails(
    dictionary: DictionaryMeta,
    onProgress: ProgressCallback,
    signal: AbortSignal
): Promise<{ success: number, skipped: number, errors: number }> {
    const dictionaryStore = useDictionaryStore();
    if (dictionaryStore.currentDictionaryPath !== dictionary.path) {
        await dictionaryStore.loadDictionaryIndex(dictionary.path);
    }
    if (signal.aborted) throw new Error("Aborted");

    const detailUrls = detailUrlsOf(dictionary, dictionaryStore.masterList);

    const cache = await caches.open(DETAILS_CACHE_NAME);
    const renewed: string[] = [];
    let completed = 0;
    let skipped = 0;
    let errors = 0;

    for (let i = 0; i < detailUrls.length; i += BATCH_SIZE) {
        if (signal.aborted) throw new Error("Aborted");
        const batch = detailUrls.slice(i, i + BATCH_SIZE);
        const batchPromises = batch.map(async (url) => {
            if (signal.aborted) return;
            const cachedResponse = await cache.match(url);
            if (cachedResponse) {
                skipped++;
                return;
            }
            try {
                const response = await fetch(url, { signal });
                if (response.ok) {
                    await cache.put(url, response);
                    renewed.push(url);
                } else {
                    errors++;
                }
            } catch (fetchError: any) {
                if (fetchError.name !== 'AbortError') errors++;
            }
        });

        await Promise.all(batchPromises);
        completed += batch.length;
        onProgress({ current: completed, total: detailUrls.length, type: 'details' });
    }
    await forgetFormerVersions(cache, renewed);
    return { success: completed - skipped - errors, skipped, errors };
}