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
          <!-- Story or dialogue. Each keeps its own result, so a look at the other kind does not
               throw away a text that was paid for. -->
          <div
            v-if="targetWords.length"
            role="group"
            :aria-label="$t('dialogue.modeLabel')"
            class="inline-flex rounded-lg border border-gray-200 dark:border-slate-700 p-0.5 bg-gray-50 dark:bg-slate-800/60"
          >
            <button
              v-for="option in MODES"
              :key="option"
              type="button"
              @click="setMode(option)"
              :disabled="isLoading"
              :aria-pressed="mode === option"
              class="px-3 py-1 text-xs font-semibold rounded-md transition disabled:opacity-50"
              :class="mode === option
                ? 'bg-white dark:bg-slate-700 text-primary-700 dark:text-primary-300 shadow-sm'
                : 'text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-200'"
            >{{ option === 'story' ? $t('dialogue.modeStory') : $t('dialogue.modeDialogue') }}</button>
          </div>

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
            {{ mode === 'story' ? $t('dialogue.generatingStory') : $t('dialogue.generatingDialogue') }}
          </p>

          <p v-else-if="error" class="text-sm text-red-600 dark:text-red-400 text-center py-4">{{ error }}</p>

          <!-- The dialogue or story -->
          <div v-else-if="result" class="space-y-3">
            <div>
              <h3 class="font-semibold text-gray-900 dark:text-slate-100">{{ result.title }}</h3>
              <p v-if="result.setting" class="text-sm text-gray-600 dark:text-slate-400">{{ result.setting }}</p>
            </div>

            <div class="flex items-center gap-3">
              <button
                type="button"
                @click="showAllTranslations = !showAllTranslations"
                class="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline"
              >
                {{ showAllTranslations ? $t('dialogue.hideAll') : $t('dialogue.showAll') }}
              </button>
              <button
                type="button"
                @click="playAll"
                class="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline"
              >
                {{ isPlayingAll ? $t('dialogue.stopAudio') : $t('dialogue.playAll') }}
              </button>
            </div>

            <p v-if="audioError" class="text-xs text-red-600 dark:text-red-400">{{ audioError }}</p>

            <!-- A dialogue reads as separate turns, so each sits in its own box; a story reads as
                 one text, so its sentences sit close together and only the one being read lights up. -->
            <ol :class="result.mode === 'story' ? 'space-y-0.5' : 'space-y-2'">
              <li
                v-for="(line, i) in renderedLines"
                :key="i"
                class="rounded-lg border transition-colors"
                :class="[
                  result.mode === 'story' ? 'px-2 py-1.5' : 'p-3',
                  speakingIndex === i
                    ? 'bg-primary-50 dark:bg-primary-950/40 border-primary-300 dark:border-primary-800'
                    : result.mode === 'story'
                      ? 'border-transparent'
                      : 'bg-gray-50 dark:bg-slate-800/60 border-gray-200 dark:border-slate-700',
                ]"
              >
                <p class="text-sm flex items-start gap-1.5">
                  <!-- Speaks this line only. The clip is cached after the first press, so
                       repeating a hard line is free. -->
                  <button
                    type="button"
                    @click="playLine(i)"
                    :disabled="!line.text"
                    class="mt-0.5 p-0.5 flex-shrink-0 text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-200 disabled:opacity-30"
                    :aria-label="$t('dialogue.playLine')"
                  >
                    <svg v-if="speakingIndex === i" xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"></path></svg>
                    <svg v-else xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
                  </button>
                  <span>
                    <span v-if="line.speaker" class="font-semibold text-primary-700 dark:text-primary-300">{{ line.speaker }}: </span>
                    <!-- Text nodes only — this is model output, so never v-html. The practised
                         words are highlighted in the same green as their chips above. -->
                    <span class="text-gray-900 dark:text-slate-100 break-words"><template
                      v-for="(segment, s) in line.segments"
                      :key="s"
                    ><mark
                      v-if="segment.isPracticeWord"
                      class="bg-transparent font-semibold text-green-700 dark:text-green-300 underline decoration-green-400/60 decoration-2 underline-offset-2"
                    >{{ segment.text }}</mark><template v-else>{{ segment.text }}</template></template></span>
                  </span>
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
            {{ result
              ? $t('dialogue.regenerate')
              : mode === 'story' ? $t('dialogue.generateStory') : $t('dialogue.generateDialogue') }}
          </button>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '@/stores/appStore';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useDictionaryIndexReady } from '@/composables/useDictionaryIndexReady';
import { isStrugglingCard } from '@/services/srsService';
import { generatePracticeText, type AiPracticeText, type PracticeTextMode } from '@/services/ai/aiDialogueService';
import { normalizeHeadword, pickPracticeWords, splitMarkedText, stripMarkers } from '@/services/ai/practiceTextUtils';
import { getSpokenAudio } from '@/services/ai/openAiTts';
import { stopAudio as stopWordAudio } from '@/composables/useAudioPlayer';
import type { SrsData, WordEntry } from '@/types';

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

const MODES: PracticeTextMode[] = ['story', 'dialogue'];

/** Kept while the summary page lives, so reopening the modal stays on the kind last used. */
const mode = ref<PracticeTextMode>('story');
const results = ref<Record<PracticeTextMode, AiPracticeText | null>>({ dialogue: null, story: null });
const result = computed(() => results.value[mode.value]);
/** Lines with their highlight segments worked out once, not on every render. */
const renderedLines = computed(() =>
  (result.value?.lines ?? []).map(line => ({ ...line, segments: splitMarkedText(line.text) })),
);
const error = ref<string | null>(null);
const isLoading = ref(false);
const showAllTranslations = ref(false);
const revealed = ref(new Set<number>());
const targetWords = ref<string[]>([]);

// --- Spoken playback ---
/** The line currently loading or sounding, so the row can highlight and its button show stop. */
const speakingIndex = ref<number | null>(null);
const isPlayingAll = ref(false);
const audioError = ref<string | null>(null);
let audioEl: HTMLAudioElement | null = null;
/** Bumped by every stop. In-flight synthesis compares against it and abandons a stale run. */
let playToken = 0;

/** Nudges, cycled per regeneration so pressing again gives a genuinely different text rather
 *  than the same cafe conversation — or the same lost-keys story — with the names changed. */
const SEED_HINTS: Record<PracticeTextMode, string[]> = {
  dialogue: [
    'at a market', 'a phone call', 'planning a trip', 'at the doctor',
    'in a kitchen', 'running late', 'meeting a neighbour', 'at work',
  ],
  story: [
    'a missed train', 'a surprise visit', 'a misunderstanding between friends', 'a storm',
    'a first day at a new job', 'a found wallet', 'a birthday that goes wrong', 'a trip to the mountains',
  ],
};
let generationCount = 0;

function wasUsed(word: string): boolean {
  if (!result.value) return false;
  const target = normalizeHeadword(word);
  return result.value.wordsUsed.some(used => normalizeHeadword(used) === target);
}

/**
 * The words to build the text from, as headwords in the language being learned: hardest first,
 * each spelling once, and not all of one part of speech — see pickPracticeWords.
 */
function collectTargetWords(): string[] {
  const entriesById = new Map(store.masterList.map(entry => [entry.id, entry]));
  const candidates = props.srsData
    .filter(isStrugglingCard)
    .sort((a, b) => (b.lapses - a.lapses) || (a.easeFactor - b.easeFactor))
    .map(card => entriesById.get(card.wordId))
    // A card can outlive its index entry; drop those rather than sending a raw wordId to the model.
    .filter((entry): entry is WordEntry => !!entry?.target?.headword)
    .map(entry => ({ headword: entry.target.headword, partOfSpeech: entry.part_of_speech }));
  return pickPracticeWords(candidates);
}

function setMode(next: PracticeTextMode) {
  if (next === mode.value || isLoading.value) return;
  stopPlayback();
  mode.value = next;
  error.value = null;
  audioError.value = null;
  revealed.value = new Set();
}

watch(() => props.show, async (isOpen) => {
  // Closing by any route — backdrop, Escape, the parent — must silence a run in progress.
  stopPlayback();
  if (!isOpen) return;
  results.value = { dialogue: null, story: null };
  error.value = null;
  audioError.value = null;
  revealed.value = new Set();
  showAllTranslations.value = false;

  await ensureIndexLoaded(props.dictionaryPath);
  targetWords.value = collectTargetWords();
});

async function generate() {
  const apiKey = appStore.apiKeys?.openai;
  if (!apiKey || isLoading.value || targetWords.value.length === 0) return;

  // The switch is locked while loading, but the reply still belongs to the kind it was asked for.
  const requestMode = mode.value;
  stopPlayback();
  isLoading.value = true;
  error.value = null;
  audioError.value = null;
  results.value[requestMode] = null;
  revealed.value = new Set();
  try {
    const [sourceLanguage = 'de', targetLanguage = 'ro'] = (appStore.selectedDictionary?.type ?? 'de-ro').split('-');
    const hints = SEED_HINTS[requestMode];
    results.value[requestMode] = await generatePracticeText(apiKey, {
      mode: requestMode,
      words: targetWords.value,
      sourceLanguage,
      targetLanguage,
      seedHint: hints[generationCount++ % hints.length],
    });
  } catch (e: any) {
    error.value = t('dialogue.error', { error: e?.message ?? 'unknown error' });
  } finally {
    isLoading.value = false;
  }
}

function stopPlayback() {
  playToken++;
  isPlayingAll.value = false;
  speakingIndex.value = null;
  if (audioEl) {
    audioEl.pause();
    URL.revokeObjectURL(audioEl.src);
    audioEl = null;
  }
}

/**
 * Speaks one line and resolves when it has finished sounding.
 *
 * @returns false if the run was superseded while the audio was being fetched or played — the
 *          caller must then stop, or "play all" would carry on over the top of a new request.
 */
async function speakLine(index: number, token: number): Promise<boolean> {
  const spoken = stripMarkers(result.value?.lines[index]?.text ?? '').trim();
  if (!spoken) return token === playToken;

  speakingIndex.value = index;
  const blob = await getSpokenAudio(appStore.apiKeys.openai, spoken);
  if (token !== playToken) return false;

  const url = URL.createObjectURL(blob);
  const el = new Audio(url);
  audioEl = el;
  // Resolve on error too: one unplayable clip should not strand the rest of the dialogue.
  await new Promise<void>(resolve => {
    el.addEventListener('ended', () => resolve(), { once: true });
    el.addEventListener('error', () => resolve(), { once: true });
    el.play().catch(() => resolve());
  });
  if (audioEl === el) {
    URL.revokeObjectURL(url);
    audioEl = null;
  }
  return token === playToken;
}

function reportAudioError(e: any) {
  audioError.value = t('dialogue.audioError', { error: e?.message ?? 'unknown error' });
}

async function playLine(index: number) {
  // Pressing the button of the line that is sounding stops it.
  if (speakingIndex.value === index && !isPlayingAll.value) {
    stopPlayback();
    return;
  }
  stopWordAudio();
  stopPlayback();
  const token = playToken;
  audioError.value = null;
  try {
    await speakLine(index, token);
  } catch (e: any) {
    if (token === playToken) reportAudioError(e);
  } finally {
    if (token === playToken) speakingIndex.value = null;
  }
}

async function playAll() {
  if (isPlayingAll.value) {
    stopPlayback();
    return;
  }
  stopWordAudio();
  stopPlayback();
  const token = playToken;
  isPlayingAll.value = true;
  audioError.value = null;
  try {
    for (let i = 0; i < (result.value?.lines.length ?? 0); i++) {
      if (!await speakLine(i, token)) return;
    }
  } catch (e: any) {
    if (token === playToken) reportAudioError(e);
  } finally {
    if (token === playToken) {
      isPlayingAll.value = false;
      speakingIndex.value = null;
    }
  }
}

function close() {
  stopPlayback();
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
