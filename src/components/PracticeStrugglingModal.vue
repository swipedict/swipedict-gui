<template>
  <transition name="modal-fade">
    <div
      v-if="show"
      class="fixed inset-0 z-[1000] bg-black bg-opacity-60 flex items-center justify-center p-2 sm:p-4"
      @click.self="close"
      role="dialog"
      aria-modal="true"
      aria-labelledby="practice-title"
    >
      <div class="bg-white dark:bg-[#0d0d26] dark:border dark:border-slate-700/60 rounded-lg shadow-xl max-w-lg w-full flex flex-col max-h-[90vh]">
        <!-- Header -->
        <div class="p-3 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 flex justify-between items-center flex-shrink-0">
          <h2 id="practice-title" class="text-base sm:text-lg font-semibold text-gray-800 dark:text-slate-100">
            {{ $t('practice.title') }}
          </h2>
          <button @click="close" class="p-1 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-full" :aria-label="$t('general.close')">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41z"></path></svg>
          </button>
        </div>

        <div class="p-4 flex-grow overflow-y-auto">
          <!-- Loading the dictionary index for headwords -->
          <p v-if="isLoadingWords" class="text-sm text-gray-500 dark:text-slate-400 py-10 text-center">
            <span class="inline-block animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-amber-500 mr-2 align-middle"></span>
            {{ $t('general.loading') }}
          </p>

          <!-- Nothing to drill -->
          <p v-else-if="queue.length === 0" class="text-sm text-gray-500 dark:text-slate-400 py-10 text-center">
            {{ $t('practice.empty') }}
          </p>

          <!-- Finished the queue -->
          <div v-else-if="isFinished" class="py-10 text-center space-y-3">
            <p class="text-lg font-semibold text-green-700 dark:text-green-400">{{ $t('practice.done') }}</p>
            <p class="text-sm text-gray-600 dark:text-slate-400">{{ $t('practice.doneDetail', { count: answeredCount }) }}</p>
            <button @click="close" class="px-4 py-2 bg-blue-600 text-white rounded-md shadow hover:bg-blue-700 transition text-sm">
              {{ $t('general.close') }}
            </button>
          </div>

          <!-- The drill -->
          <div v-else-if="currentCard" class="space-y-4">
            <p class="text-xs text-gray-500 dark:text-slate-400 text-center font-mono">
              {{ $t('practice.progress', { current: answeredCount + 1, total: queue.length }) }}
              <span class="ml-2 text-rose-600 dark:text-rose-400">{{ $t('practice.lapses', { count: currentCard.lapses }) }}</span>
            </p>

            <!-- Question -->
            <div class="text-center py-6 px-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60">
              <p class="text-2xl font-semibold text-amber-900 dark:text-amber-100 break-words">{{ currentCard.question }}</p>
              <p v-if="isRevealed" class="mt-3 pt-3 border-t border-amber-200 dark:border-amber-900/60 text-xl text-amber-800 dark:text-amber-200 break-words">
                {{ currentCard.answer }}
              </p>
            </div>

            <!-- Reveal, then rate -->
            <button
              v-if="!isRevealed"
              @click="isRevealed = true"
              class="w-full px-4 py-3 bg-blue-600 text-white rounded-md shadow hover:bg-blue-700 transition font-semibold"
            >
              {{ $t('practice.reveal') }}
            </button>

            <div v-else class="grid grid-cols-4 gap-2">
              <button
                v-for="rating in RATINGS"
                :key="rating.value"
                @click="rate(rating.value)"
                :disabled="isRating"
                :class="rating.class"
                class="px-2 py-2.5 text-white text-xs font-semibold rounded shadow-sm transition disabled:opacity-50"
              >
                {{ $t(rating.labelKey) }}
              </button>
            </div>

            <p class="text-xs text-gray-500 dark:text-slate-400 text-center">{{ $t('practice.countsHint') }}</p>
          </div>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useDictionaryIndexReady } from '@/composables/useDictionaryIndexReady';
import { useSettingsStore } from '@/stores/settingsStore';
import * as srsService from '@/services/srsService';
import emitter from '@/services/emitter';
import type { SrsData, SrsRating } from '@/types';

const props = defineProps<{
  show: boolean;
  dictionaryPath: string;
  srsData: SrsData[];
}>();

const emit = defineEmits<{ (e: 'close'): void; (e: 'answered'): void }>();

const store = useDictionaryStore();
const { isLoadingIndex: isLoadingWords, ensureIndexLoaded } = useDictionaryIndexReady();
const settingsStore = useSettingsStore();

const isRevealed = ref(false);
const isRating = ref(false);
const answeredCount = ref(0);
/** Frozen when the dialog opens: rating a card reschedules it, and a live filter would drop it
 *  from the queue mid-session and renumber everything underneath. */
const queue = ref<PracticeCard[]>([]);

const RATINGS = [
  { value: 'again' as SrsRating, labelKey: 'practice.again', class: 'bg-rose-600 hover:bg-rose-700' },
  { value: 'hard'  as SrsRating, labelKey: 'practice.hard',  class: 'bg-orange-500 hover:bg-orange-600' },
  { value: 'good'  as SrsRating, labelKey: 'practice.good',  class: 'bg-green-600 hover:bg-green-700' },
  { value: 'easy'  as SrsRating, labelKey: 'practice.easy',  class: 'bg-blue-600 hover:bg-blue-700' },
];

interface PracticeCard {
  wordId: string;
  question: string;
  answer: string;
  lapses: number;
}

const isFinished = computed(() => queue.value.length > 0 && answeredCount.value >= queue.value.length);
const currentCard = computed(() => queue.value[answeredCount.value]);

function buildQueue(): PracticeCard[] {
  const side = settingsStore.settings.srsQuestionSide ?? 'source';
  return props.srsData
    .filter(srsService.isStrugglingCard)
    // Hardest first: most lapses, then lowest ease as the tiebreak.
    .sort((a, b) => (b.lapses - a.lapses) || (a.easeFactor - b.easeFactor))
    .map((card, index) => {
      const entry = store.masterList.find(w => w.id === card.wordId);
      const source = entry?.source?.headword ?? card.wordId;
      const target = entry?.target?.headword ?? card.wordId;
      // 'mixed' alternates by position so a session drills both directions.
      const askSource = side === 'source' || (side === 'mixed' && index % 2 === 0);
      return {
        wordId: card.wordId,
        question: askSource ? source : target,
        answer: askSource ? target : source,
        lapses: card.lapses,
      };
    });
}

watch(() => props.show, async (isOpen) => {
  if (!isOpen) return;
  isRevealed.value = false;
  isRating.value = false;
  answeredCount.value = 0;

  await ensureIndexLoaded(props.dictionaryPath);
  queue.value = buildQueue();
});

async function rate(rating: SrsRating) {
  const card = currentCard.value;
  if (!card || isRating.value) return;
  isRating.value = true;
  try {
    // Goes through the real scheduler, so off-schedule practice still moves the card.
    await srsService.answerCard(props.dictionaryPath, card.wordId, rating);
    emit('answered');
  } catch (error: any) {
    emitter.emit('show-notification', { message: error?.message ?? 'Rating failed', type: 'error' });
  } finally {
    isRating.value = false;
    isRevealed.value = false;
    answeredCount.value += 1;
  }
}

function close() {
  emit('close');
}
</script>

<style scoped>
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.2s ease;
}
.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}
</style>
