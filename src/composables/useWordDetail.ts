import { ref, watch, onUnmounted } from 'vue';
import type { Ref } from 'vue';
import { useCustomMediaStore } from '@/stores/customMediaStore';
import { fetchWordDetail } from '@/services/wordDetailService';
import type { WordDetail, WordMediaData } from '@/types';

export function useWordDetail(dictionaryPath: Ref<string>, wordId: Ref<string>) {
  const customMediaStore = useCustomMediaStore();

  const wordDetailData = ref<WordDetail | null>(null);
  const mediaData = ref<Partial<WordMediaData> | null>(null);
  const isLoading = ref(true);
  const error = ref<string | null>(null);
  const contentVersion = ref<number | null>(null);

  let controller: AbortController | null = null;

  const loadData = async () => {
    if (controller) controller.abort('New data load request');
    controller = new AbortController();
    const { signal } = controller;

    isLoading.value = true;
    error.value = null;
    wordDetailData.value = null;
    mediaData.value = null;
    contentVersion.value = null;

    try {
      const { detail, contentVersion: version } = await fetchWordDetail(dictionaryPath.value, wordId.value, signal);
      if (signal.aborted) return;

      contentVersion.value = version;
      wordDetailData.value = detail;

      mediaData.value = await customMediaStore.getOrFetchMedia(dictionaryPath.value, wordId.value) || {};

    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error("useWordDetail error:", err);
        error.value = err.message;
      }
    } finally {
      if (!signal.aborted) {
        isLoading.value = false;
      }
    }
  };

  watch([dictionaryPath, wordId], loadData, { immediate: true });

  onUnmounted(() => {
    if (controller) controller.abort('Component unmounted');
  });

  return { 
    wordDetailData, 
    mediaData, 
    isLoading, 
    error, 
    contentVersion,
    reload: loadData
  };
}