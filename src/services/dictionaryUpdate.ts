import { useAppStore } from '@/stores/appStore';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import i18n from '@/i18n';
import { downloadDictionaryAudio, downloadDictionaryDetails, keptForOffline } from './offlineDataService';

/**
 * Brings every dictionary with an update to the current version: the word list, and of the files
 * downloaded for offline use the ones that changed. Fails as a whole, so the update stays on offer;
 * what has arrived by then is not loaded a second time.
 */
export async function updateDictionaries(onProgress: (percent: number) => void, signal: AbortSignal): Promise<void> {
    const appStore = useAppStore();
    const dictionaryStore = useDictionaryStore();
    await appStore.checkForUpdates(); // the notice may have stood there for a while
    const known = appStore.dictionariesWithUpdates.filter(({ path }) => appStore.availableDictionaries.some(dict => dict.path === path));

    for (const [index, dictionary] of known.entries()) {
        await dictionaryStore.loadDictionaryIndex(dictionary.path);
        // Without a connection the store silently stays with the list it has.
        if (dictionary.contentHash && dictionaryStore.currentDictionaryMeta?.contentHash !== dictionary.contentHash) {
            throw new Error(i18n.global.t('dictionaryUpdate.incomplete'));
        }
        const kept = await keptForOffline(dictionary);
        for (const [step, type] of kept.entries()) {
            const download = type === 'details' ? downloadDictionaryDetails : downloadDictionaryAudio;
            const { errors } = await download(dictionary, ({ current, total }) => {
                onProgress(Math.floor(100 * (index + (step + current / total) / kept.length) / known.length));
            }, signal);
            if (errors > 0) throw new Error(i18n.global.t('dictionaryUpdate.incomplete'));
        }
    }
    await appStore.applyDiscoveredUpdates();
}
