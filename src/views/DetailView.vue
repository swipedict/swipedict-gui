<template>
    <div
        ref="detailViewPageRoot"
        class="detail-view-container w-full"
        @pointerdown="handlePageSwipeStart"
        style="touch-action: pan-y;"
    >
        <!-- Loading Indicator (Initial Page Load / Prop Change) -->
        <div v-if="isLoadingPage" class="flex items-center justify-center min-h-[200px] text-gray-500 dark:text-slate-400 p-4">
            <LoadingSpinner class="h-8 w-8 text-blue-500 mr-2" />
            {{ $t('detailView.loadingDetails') }}
        </div>
        <!-- Error State (Initial Page Load / Prop Change) -->
        <DetailMessage
            v-else-if="pageError"
            class="text-red-500 dark:text-red-400"
            :title="$t('detailView.errorLoading')"
            :message="$t('detailView.errorGeneric', { error: pageError })"
            @back="goBack"
        />
        <!-- Data Not Ready State (Word ID not found in index after dictionary load) -->
        <DetailMessage
            v-else-if="!isWordIdValid"
            class="text-gray-500 dark:text-slate-400"
            :title="$t('detailView.errorNotFound')"
            :message="$t('detailView.errorNotFoundMessage', { wordId: props.wordId })"
            @back="goBack"
        />

        <!-- Main Content Area (Render DetailViewContent if initial checks pass) -->
        <DetailViewContent v-else
            :key="`${props.dictionaryPath}-${props.wordId}`"
            :dictionaryPath="props.dictionaryPath"
            :wordId="props.wordId"
        />
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, useTemplateRef } from 'vue';
import { usePageKeys } from '@/composables/usePageKeys';
import DetailMessage from '@/components/detail/DetailMessage.vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import { useRouter } from 'vue-router';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { stopAudio } from '@/composables/useAudioPlayer';
import { useSwipeInteraction } from '@/composables/useSwipeInteraction';
import DetailViewContent from '@/components/detail/DetailViewContent.vue';

const props = defineProps<{ dictionaryPath: string; wordId: string }>();
const router = useRouter();
const dictionaryStore = useDictionaryStore();

const isLoadingPage = ref(true);
const pageError = ref<string | null>(null);
const isWordIdValid = ref(false);

const detailViewPageRoot = useTemplateRef('detailViewPageRoot');

const {
  handlePointerDown: handlePageSwipeStartInternal,
  resetSwipeState: resetPageSwipeState,
} = useSwipeInteraction(
  detailViewPageRoot,
  { threshold: 100, maxRotation: 0 },
  () => { goBack(); resetPageSwipeState(true); },
  () => {
    const wordEntry = dictionaryStore.masterList.find(w => w.id === props.wordId);
    const searchTerm = wordEntry?.target?.headword || wordEntry?.source?.headword;
    if (searchTerm) {
        router.push({ name: 'externalSearch', params: { searchTerm } });
    }
    resetPageSwipeState(true);
  },
  () => { resetPageSwipeState(true); }
);

function handlePageSwipeStart(event: PointerEvent) {
    const targetElement = event.target as HTMLElement;
    if (targetElement.closest('button, input, select, textarea, a[href], [role="button"], [tabindex="0"], canvas, .collapsible-trigger, .word-info-item')) {
        return;
    }
    handlePageSwipeStartInternal(event);
}

function goBack() {
  if (window.history.length > 1) {
    router.back();
  } else {
    router.push({ 
        name: 'dictionaryBrowser', 
        params: { dictionaryPath: props.dictionaryPath },
        query: { selectedId: props.wordId } 
    });
  }
}

async function performInitialChecks() {
  isLoadingPage.value = true;
  pageError.value = null;
  isWordIdValid.value = false; 

  try {
      if (dictionaryStore.currentDictionaryPath !== props.dictionaryPath || dictionaryStore.masterList.length === 0) {
          await dictionaryStore.loadDictionaryIndex(props.dictionaryPath);
          if (dictionaryStore.dictionaryError) { 
            throw new Error(`Index Error: ${dictionaryStore.dictionaryError}`);
          }
      }
      const wordInfo = dictionaryStore.getFilenameForWord(props.wordId);
      isWordIdValid.value = !!wordInfo?.filename;
  } catch (err: any) {
      console.error("DetailView: Error during initial checks:", err);
      pageError.value = err.message || 'Failed to load dictionary index.';
  } finally {
      isLoadingPage.value = false;
  }
}

onMounted(performInitialChecks);

// Esc goes back to the list: for keyboards, and for Select/Back on a gamepad.
usePageKeys(event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    goBack();
});

watch(() => [props.dictionaryPath, props.wordId], (newVal, oldVal) => {
    if (newVal[0] !== oldVal[0] || newVal[1] !== oldVal[1]) { 
        performInitialChecks();
    }
}, { immediate: false }); 

onUnmounted(stopAudio);
</script>