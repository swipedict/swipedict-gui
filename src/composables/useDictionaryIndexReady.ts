import { ref } from 'vue';
import { useDictionaryStore } from '@/stores/dictionaryStore';

/**
 * Ensures the dictionary index is loaded before a component reads `masterList`.
 *
 * LearningSummaryView queries `db.srsData` directly and never loads the index, so any dialog it
 * opens starts with an empty `masterList` and renders raw wordIds instead of headwords. Three
 * modals had each grown their own copy of this guard, with three slightly different comments and
 * three chances to forget the try/finally.
 *
 * Failure is non-fatal by design: callers fall back to wordIds, which is worse-looking but still
 * usable, and better than refusing to open.
 */
export function useDictionaryIndexReady() {
    const store = useDictionaryStore();
    const isLoadingIndex = ref(false);

    async function ensureIndexLoaded(dictionaryPath: string): Promise<void> {
        if (store.currentDictionaryPath === dictionaryPath && store.masterList.length > 0) return;

        isLoadingIndex.value = true;
        try {
            await store.loadDictionaryIndex(dictionaryPath);
        } catch (error) {
            console.error('useDictionaryIndexReady: failed to load dictionary index', error);
        } finally {
            isLoadingIndex.value = false;
        }
    }

    return { isLoadingIndex, ensureIndexLoaded };
}
