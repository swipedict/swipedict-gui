<template>
  <AppDialog :show="show" :title="$t('practice.title')" @close="close" @key="onKey">
    <!-- Loading the dictionary index for headwords -->
    <p v-if="isLoadingWords" class="text-sm text-gray-500 dark:text-slate-400 py-10 text-center">
      <LoadingSpinner class="h-5 w-5 mr-2 text-amber-500" />
      {{ $t('general.loading') }}
    </p>

    <!-- Nothing to drill -->
    <p v-else-if="queue.length === 0" class="text-sm text-gray-500 dark:text-slate-400 py-10 text-center">
      {{ $t('practice.empty') }}
    </p>

    <!-- Finished the queue -->
    <div v-else-if="isFinished" class="py-10 text-center space-y-3">
      <p class="text-lg font-semibold text-green-700 dark:text-green-400">{{ $t('practice.done') }}</p>
      <p class="text-sm text-gray-600 dark:text-slate-400">{{ $t('practice.doneDetail', { count: new Set(queue.map(card => card.wordId)).size }) }}</p>
      <button @click="close" class="btn-primary">
        {{ $t('general.close') }} <KeyHint pad="a" keyboard="Enter" class="ml-1" />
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
        <p class="text-2xl font-semibold text-amber-900 dark:text-amber-100 break-words">{{ textOf(currentCard, currentCard.asked) }}</p>
        <p v-if="isRevealed" class="mt-3 pt-3 border-t border-amber-200 dark:border-amber-900/60 text-xl text-amber-800 dark:text-amber-200 break-words">
          {{ textOf(currentCard, OTHER_SIDE[currentCard.asked]) }}
        </p>
        <button
          v-if="currentCard.entry"
          @click="sayCard"
          class="mt-4 inline-flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-200 hover:underline"
        >
          <SpeakerWaveIcon class="h-4 w-4" /> {{ $t('srs.hearAgain') }} <KeyHint pad="select" />
        </button>
      </div>

      <!-- Reveal, then rate -->
      <button
        v-if="!isRevealed"
        @click="reveal"
        class="btn-primary w-full"
      >
        {{ $t('practice.reveal') }} <KeyHint pad="a" keyboard="Enter" class="ml-1" />
      </button>

      <RatingButtons v-else :disabled="isRating" @rate="rate" />

      <p class="text-xs text-gray-500 dark:text-slate-400 text-center">{{ $t('practice.countsHint') }}</p>
      <div class="text-center empty:hidden"><PocketModeButton /></div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { SpeakerWaveIcon } from '@heroicons/vue/24/outline';
import AppDialog from '@/components/AppDialog.vue';
import KeyHint from '@/components/KeyHint.vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import PocketModeButton from '@/components/PocketModeButton.vue';
import RatingButtons from '@/components/RatingButtons.vue';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useDictionaryIndexReady } from '@/composables/useDictionaryIndexReady';
import { useHandsFree } from '@/composables/useHandsFree';
import { stopAudio } from '@/composables/useAudioPlayer';
import { playSoundForItem } from '@/composables/useWordAudio';
import { useI18n } from 'vue-i18n';
import { useSettingsStore } from '@/stores/settingsStore';
import { inputMode } from '@/services/inputMode';
import { isRevealKey, ratingForKey } from '@/services/padRatings';
import { hardestFirst, isBeingLearned, isStrugglingCard } from '@/services/srsCards';
import { answerCard } from '@/services/srsService';
import emitter from '@/services/emitter';
import type { SrsData, SrsRating, WordEntry } from '@/types';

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

type Side = 'source' | 'target';
const OTHER_SIDE: Record<Side, Side> = { source: 'target', target: 'source' };

interface PracticeCard {
  wordId: string;
  /** Missing if the word is no longer in the dictionary. */
  entry?: WordEntry;
  asked: Side;
  lapses: number;
}

function textOf(card: PracticeCard, side: Side): string {
  return card.entry?.[side]?.headword ?? card.wordId;
}

const isFinished = computed(() => queue.value.length > 0 && answeredCount.value >= queue.value.length);
const currentCard = computed(() => queue.value[answeredCount.value]);

function buildQueue(): PracticeCard[] {
  const side = settingsStore.settings.srsQuestionSide ?? 'source';
  return props.srsData
    .filter(isStrugglingCard)
    .sort(hardestFirst)
    .map((card, index) => ({
      wordId: card.wordId,
      entry: store.masterList.find(w => w.id === card.wordId),
      // 'mixed' alternates by position so a session drills both directions.
      asked: side === 'mixed' ? (index % 2 === 0 ? 'source' : 'target') : side,
      lapses: card.lapses,
    }));
}

watch(() => props.show, async (isOpen) => {
  if (!isOpen) {
    stopAudio();
    return;
  }
  queue.value = [];
  isRevealed.value = false;
  isRating.value = false;
  answeredCount.value = 0;

  await ensureIndexLoaded(props.dictionaryPath);
  queue.value = buildQueue();
});

function say(side: Side) {
  const entry = currentCard.value?.entry;
  if (entry) playSoundForItem(entry, side, 'practice');
}

/** Its question; once revealed, its answer. */
function sayCard() {
  const asked = currentCard.value?.asked;
  if (asked) say(isRevealed.value ? OTHER_SIDE[asked] : asked);
}

function reveal() {
  isRevealed.value = true;
  // As in the review: the Romanian word, or by ear, where that may have been the question, the answer.
  if (inputMode.value === 'gamepad') sayCard();
  else say('target');
}

const { t } = useI18n();
useHandsFree({
  // With its number: the last word, forgotten, is also the next one.
  cardOnTurn: () => (props.show && currentCard.value ? `${answeredCount.value} ${currentCard.value.wordId}` : null),
  sayCard,
  isFinished: () => props.show && isFinished.value,
  doneText: () => t('practice.done'),
});

/** The keys of the review. The d-pad has nothing to choose here, except up, which plays as in the quizzes. */
function onKey(event: KeyboardEvent) {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  // The browser itself presses a button reached with Tab.
  if (event.isTrusted && (key === 'Enter' || key === ' ') && document.activeElement?.matches('button:focus-visible')) return;

  if (!currentCard.value) {
    if (key !== 'Enter' && key !== ' ' && key !== 'PadA') return;
    event.preventDefault();
    if (!event.repeat) close();
    return;
  }
  const rating = ratingForKey(key);
  if (!rating && key !== 'p' && !key.startsWith('Pad')) return;
  event.preventDefault();
  if (event.repeat) return;
  if (key === 'PadSelect' || key === 'PadUp') sayCard();
  else if (key === 'p') say('target');
  else if (rating && isRevealed.value) rate(rating);
  else if (isRevealKey(key)) reveal();
}

onUnmounted(stopAudio);

async function rate(rating: SrsRating) {
  const card = currentCard.value;
  if (!card || isRating.value) return;
  isRating.value = true;
  try {
    // The real scheduler: it knows how long ago the last answer was, so practising ahead of time
    // hardly postpones a word.
    const answered = await answerCard(props.dictionaryPath, card.wordId, rating);
    // Until it is recalled: that, and not reading the answer, is what makes it stay.
    if (isBeingLearned(answered)) queue.value.push({ ...card, lapses: answered.lapses });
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
