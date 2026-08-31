<template>
  <transition name="modal-fade">
    <div
      v-if="show"
      class="fixed inset-0 z-[1000] bg-black bg-opacity-60 flex items-center justify-center p-2 sm:p-4"
      @click.self="close"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialogue-title"
    >
      <div class="bg-white dark:bg-[#0d0d26] dark:border dark:border-slate-700/60 rounded-lg shadow-xl max-w-2xl w-full flex flex-col max-h-[90vh]">
        <!-- Header -->
        <div class="p-3 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 flex justify-between items-center flex-shrink-0">
          <h2 id="dialogue-title" class="text-base sm:text-lg font-semibold text-gray-800 dark:text-slate-100">
            {{ $t('dialogue.title') }}
          </h2>
          <button @click="close" class="p-1 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-full" :aria-label="$t('general.close')">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41z"></path></svg>
          </button>
        </div>

        <div class="p-4 flex-grow overflow-y-auto space-y-4">
          <!-- Which words this will be built from -->
          <div v-if="targetWords.length" class="flex flex-wrap gap-1.5">
            <span
              v-for="word in targetWords"
              :key="word"
              class="px-2 py-0.5 text-xs rounded-full border"
              :class="wasUsed(word)
                ? 'bg-green-50 dark:bg-green-950/40 border-green-300 dark:border-green-800 text-green-800 dark:text-green-300'
                : 'bg-gray-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-400'"
            >{{ word }}</span>
          </div>

          <p v-if="targetWords.length === 0" class="text-sm text-gray-500 dark:text-slate-400 py-10 text-center">
            {{ $t('dialogue.empty') }}
          </p>

          <p v-else-if="isLoading || isLoadingIndex" class="text-sm text-gray-500 dark:text-slate-400 py-10 text-center">
            <span class="inline-block animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-primary-500 mr-2 align-middle"></span>
            {{ $t('dialogue.generating') }}
          </p>

          <p v-else-if="error" class="text-sm text-red-600 dark:text-red-400 text-center py-4">{{ error }}</p>

          <!-- The dialogue -->
          <div v-else-if="dialogue" class="space-y-3">
            <div>
              <h3 class="font-semibold text-gray-900 dark:text-slate-100">{{ dialogue.title }}</h3>
              <p v-if="dialogue.setting" class="text-sm text-gray-600 dark:text-slate-400">{{ dialogue.setting }}</p>
            </div>

            <button
              type="button"
              @click="showAllTranslations = !showAllTranslations"
              class="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline"
            >
              {{ showAllTranslations ? $t('dialogue.hideAll') : $t('dialogue.showAll') }}
            </button>

            <ol class="space-y-2">
              <li
                v-for="(line, i) in dialogue.lines"
                :key="i"
                class="p-3 rounded-lg bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700"
              >
                <p class="text-sm">
                  <span class="font-semibold text-primary-700 dark:text-primary-300">{{ line.speaker }}:</span>
                  <span class="text-gray-900 dark:text-slate-100 break-words"> {{ line.text }}</span>
                </p>
                <p
                  v-if="showAllTranslations || revealed.has(i)"
                  class="mt-1 text-xs text-gray-600 dark:text-slate-400 break-words"
                >{{ line.translation }}</p>
                <button
                  v-else
                  type="button"
                  @click="revealed.add(i)"
                  class="mt-1 text-xs text-gray-400 hover:text-primary-500"
                >{{ $t('dialogue.reveal') }}</button>
              </li>
            </ol>

            <p class="text-[10px] text-gray-400 dark:text-slate-500">{{ $t('dialogue.disclaimer') }}</p>
          </div>
        </div>

        <!-- Footer -->
        <div v-if="targetWords.length" class="p-3 border-t border-gray-200 dark:border-slate-700 flex-shrink-0">
          <button
            type="button"
            @click="generate"
            :disabled="isLoading"
            class="w-full py-2.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold transition disabled:opacity-50"
          >
            {{ dialogue ? $t('dialogue.regenerate') : $t('dialogue.generate') }}
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '@/stores/appStore';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useDictionaryIndexReady } from '@/composables/useDictionaryIndexReady';
import { isStrugglingCard } from '@/services/srsService';
import { generateDialogue, MAX_DIALOGUE_WORDS, type AiDialogue } from '@/services/ai/aiDialogueService';
import type { SrsData } from '@/types';

const props = defineProps<{
  show: boolean;
  dictionaryPath: string;
  srsData: SrsData[];
}>();

const emit = defineEmits<{ (e: 'close'): void }>();

const { t } = useI18n();
const appStore = useAppStore();
const store = useDictionaryStore();
const { isLoadingIndex, ensureIndexLoaded } = useDictionaryIndexReady();

const dialogue = ref<AiDialogue | null>(null);
const error = ref<string | null>(null);
const isLoading = ref(false);
const showAllTranslations = ref(false);
const revealed = ref(new Set<number>());
const targetWords = ref<string[]>([]);

/** Scene nudges, cycled per regeneration so pressing again gives a genuinely different scene
 *  rather than the same cafe conversation with the names changed. */
const SEED_HINTS = [
  'at a market', 'a phone call', 'planning a trip', 'at the doctor',
  'in a kitchen', 'running late', 'meeting a neighbour', 'at work',
];
let generationCount = 0;

function wasUsed(word: string): boolean {
  if (!dialogue.value) return false;
  const used = dialogue.value.wordsUsed.map(w => w.toLowerCase());
  return used.includes(word.toLowerCase());
}

/** The hardest struggling words, as headwords in the language being learned. */
function collectTargetWords(): string[] {
  return props.srsData
    .filter(isStrugglingCard)
    .sort((a, b) => (b.lapses - a.lapses) || (a.easeFactor - b.easeFactor))
    .slice(0, MAX_DIALOGUE_WORDS)
    .map(card => store.masterList.find(w => w.id === card.wordId)?.target?.headword)
    // A card can outlive its index entry; drop those rather than sending a raw wordId to the model.
    .filter((headword): headword is string => !!headword);
}

watch(() => props.show, async (isOpen) => {
  if (!isOpen) return;
  dialogue.value = null;
  error.value = null;
  revealed.value = new Set();
  showAllTranslations.value = false;

  await ensureIndexLoaded(props.dictionaryPath);
  targetWords.value = collectTargetWords();
});

async function generate() {
  const apiKey = appStore.apiKeys?.openai;
  if (!apiKey || isLoading.value || targetWords.value.length === 0) return;

  isLoading.value = true;
  error.value = null;
  dialogue.value = null;
  revealed.value = new Set();
  try {
    const [sourceLanguage = 'de', targetLanguage = 'ro'] = (appStore.selectedDictionary?.type ?? 'de-ro').split('-');
    dialogue.value = await generateDialogue(apiKey, {
      words: targetWords.value,
      sourceLanguage,
      targetLanguage,
      seedHint: SEED_HINTS[generationCount++ % SEED_HINTS.length],
    });
  } catch (e: any) {
    error.value = t('dialogue.error', { error: e?.message ?? 'unknown error' });
  } finally {
    isLoading.value = false;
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
