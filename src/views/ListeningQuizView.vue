<template>
  <PageWrapper size="xl">
    <PageHeader
      :title="$t('listeningQuiz.pageTitle')"
      :back-to="{ name: 'learningSummary', params: { dictionaryPath } }"
      :back-label="$t('listeningQuiz.back')"
    />

    <div v-if="isLoading" class="text-center text-gray-500 p-10">
      <span class="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-sky-500"></span>
    </div>

    <p v-else-if="round.length === 0" class="text-center text-gray-500 dark:text-slate-400 p-10">
      {{ $t('listeningQuiz.empty') }}
    </p>

    <!-- End of a round: the score, and the words that were missed, each playable once more. -->
    <div v-else-if="isFinished" class="space-y-5 text-center">
      <div class="py-8 px-4 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60">
        <p class="text-4xl font-bold text-sky-900 dark:text-sky-100">{{ $t('quiz.result', { correct: correctCount, total: round.length }) }}</p>
        <p v-if="missed.length === 0" class="mt-2 text-lg text-green-700 dark:text-green-400 font-semibold">{{ $t('quiz.allCorrect') }}</p>
      </div>

      <div v-if="missed.length" class="text-left bg-white dark:bg-surface-900/50 rounded-xl border border-slate-100 dark:border-slate-700 p-3">
        <h2 class="text-sm font-semibold text-gray-700 dark:text-slate-300 mb-1.5">{{ $t('listeningQuiz.missedTitle') }}</h2>
        <ul class="divide-y divide-gray-100 dark:divide-slate-700">
          <li v-for="q in missed" :key="q.entry.id" class="flex items-center gap-2 py-1.5">
            <button
              type="button"
              @click="play(q)"
              class="p-1 text-sky-600 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-200"
              :aria-label="$t('listeningQuiz.playWord')"
            >
              <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
            </button>
            <span class="font-semibold text-gray-900 dark:text-slate-100" :lang="q.lang">{{ q.entry.heard }}</span>
            <span class="text-gray-500 dark:text-slate-400">— {{ q.entry.meaning }}</span>
          </li>
        </ul>
      </div>

      <div class="flex flex-col sm:flex-row gap-2.5 justify-center">
        <button @click="startRound" class="px-5 py-2.5 bg-sky-600 text-white rounded-lg shadow hover:bg-sky-700 text-sm font-semibold">
          {{ $t('listeningQuiz.nextRound') }} <KeyHint pad="a" keyboard="Enter" class="ml-1" />
        </button>
        <RouterLink
          :to="{ name: 'learningSummary', params: { dictionaryPath } }"
          class="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-sm font-semibold text-gray-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >{{ $t('listeningQuiz.back') }}</RouterLink>
      </div>
    </div>

    <div v-else-if="current" class="space-y-5">
      <div>
        <div class="flex justify-between items-baseline text-xs text-gray-500 dark:text-slate-400 mb-1.5">
          <span class="font-mono">{{ $t('quiz.progress', { current: cursor + 1, total: round.length }) }}</span>
          <span>{{ $t('quiz.score', { correct: correctCount }) }}</span>
        </div>
        <div class="h-1.5 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden">
          <div class="h-full bg-sky-500 transition-all duration-300" :style="{ width: `${(results.length / round.length) * 100}%` }"></div>
        </div>
      </div>

      <!-- Only the sound until answered: reading the word would turn this into a reading quiz. -->
      <div class="text-center py-7 px-4 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 min-h-[13rem] flex flex-col items-center justify-center gap-3">
        <button
          type="button"
          @click="play(current)"
          class="h-20 w-20 rounded-full bg-sky-600 hover:bg-sky-700 text-white shadow-lg flex items-center justify-center transition"
          :class="{ 'animate-pulse': isPlaying }"
          :aria-label="$t('listeningQuiz.listen')"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 7.97v8.05A4.47 4.47 0 0016.5 12zM14 3.23v2.06a7 7 0 010 13.42v2.06A9 9 0 0014 3.23z"></path></svg>
        </button>
        <p class="text-xs text-sky-800/80 dark:text-sky-200/70">{{ $t('listeningQuiz.listen') }} <KeyHint pad="x" keyboard="P" class="ml-0.5" /></p>

        <p v-if="!isAnswered" class="text-sm font-semibold text-sky-900 dark:text-sky-100">{{ $t('listeningQuiz.question') }}</p>
        <div v-else>
          <p class="text-sm font-semibold" :class="lastCorrect ? 'text-green-700 dark:text-green-400' : 'text-rose-700 dark:text-rose-400'">
            {{ lastCorrect ? $t('quiz.correct') : chosenIndex === -1 ? $t('quiz.solution') : $t('quiz.wrong') }}
          </p>
          <p class="mt-1 text-3xl font-bold text-sky-900 dark:text-sky-100 break-words" :lang="current.lang">{{ current.entry.heard }}</p>
          <p class="text-lg text-sky-700 dark:text-sky-300 break-words">{{ current.entry.meaning }}</p>
        </div>
      </div>

      <QuizOptions
        :options="current.options"
        :correct-index="current.correctIndex"
        :chosen-index="chosenIndex"
        :highlight-index="highlight"
        @choose="choose"
      />

      <div class="flex justify-center items-center gap-2.5">
        <button
          v-if="!isAnswered"
          type="button"
          @click="giveUp"
          class="px-4 py-2 text-sm font-semibold text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white"
        >{{ $t('quiz.dontKnow') }} <KeyHint pad="b" class="ml-1" /></button>
        <template v-else>
          <button
            type="button"
            @click="openDetails"
            class="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-sm font-semibold text-gray-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >{{ $t('general.details') }} <KeyHint pad="r" keyboard="O" class="ml-1" /></button>
          <button
            type="button"
            @click="next"
            class="px-6 py-2.5 bg-sky-600 text-white rounded-lg shadow hover:bg-sky-700 text-sm font-semibold"
          >{{ $t('quiz.next') }} <KeyHint pad="a" keyboard="Enter" class="ml-1" /></button>
        </template>
      </div>

      <p class="text-xs text-center text-gray-500 dark:text-slate-400 max-w-md mx-auto hidden sm:block">{{ $t('listeningQuiz.keysHint') }}</p>
      <p class="text-xs text-center text-gray-500 dark:text-slate-400 max-w-md mx-auto">{{ $t('listeningQuiz.srsHint') }}</p>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
import { computed, onDeactivated, onMounted, onUnmounted, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { db } from '@/services/db';
import * as srsService from '@/services/srsService';
import emitter from '@/services/emitter';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useDictionaryIndexReady } from '@/composables/useDictionaryIndexReady';
import { stopAudio as stopWordAudio } from '@/composables/useAudioPlayer';
import { useQuizKeys } from '@/composables/useQuizKeys';
import { createClipPlayer } from '@/services/audioReviewService';
import { buildOptions, pickRoundCards, ratingForAnswer, type QuizEntry } from '@/services/quiz/listeningQuiz';
import PageWrapper from '@/components/layout/PageWrapper.vue';
import PageHeader from '@/components/layout/PageHeader.vue';
import QuizOptions from '@/components/quiz/QuizOptions.vue';
import KeyHint from '@/components/KeyHint.vue';
import type { SrsData, WordEntry } from '@/types';

const props = defineProps<{ dictionaryPath: string }>();

/** A right answer moves on by itself after this; a wrong one waits, so the answer can sink in. */
const AUTO_NEXT_MS = 1100;

interface RoundQuestion {
  entry: QuizEntry;
  card: SrsData;
  audioUrl?: string;
  lang: string;
  options: string[];
  correctIndex: number;
}

const router = useRouter();
const dictionaryStore = useDictionaryStore();
const { ensureIndexLoaded } = useDictionaryIndexReady();
const player = createClipPlayer();

const isLoading = ref(true);
const round = ref<RoundQuestion[]>([]);
const cursor = ref(0);
/** null: unanswered; -1: "don't know"; otherwise the option picked. */
const chosenIndex = ref<number | null>(null);
const highlight = ref<number | null>(null);
const results = ref<boolean[]>([]);
const isFinished = ref(false);
const isPlaying = ref(false);

const current = computed(() => round.value[cursor.value] ?? null);
const isAnswered = computed(() => chosenIndex.value !== null);
const lastCorrect = computed(() => !!current.value && chosenIndex.value === current.value.correctIndex);
const correctCount = computed(() => results.value.filter(Boolean).length);
const missed = computed(() => round.value.filter((_, i) => results.value[i] === false));

/** Words asked during this visit, so the next round brings others first. */
const asked = new Set<string>();
let entriesById = new Map<string, WordEntry>();
let pool: QuizEntry[] = [];
let advanceTimer = 0;

function toQuizEntry(entry: WordEntry): QuizEntry {
  return {
    id: entry.id,
    heard: entry.target.headword,
    meaning: entry.source.headword,
    partOfSpeech: entry.part_of_speech,
    tags: entry.tags,
  };
}

let playCount = 0;
async function play(question: RoundQuestion) {
  const mine = ++playCount;
  isPlaying.value = true;
  await player.play({ role: 'headword', text: question.entry.heard, lang: question.lang, audioUrl: question.audioUrl });
  // A newer play took over: leave the indicator to it.
  if (mine === playCount) isPlaying.value = false;
}

async function startRound() {
  clearTimeout(advanceTimer);
  player.stop();
  // Fresh from the database: the last round's answers have moved cards around.
  const cards = (await db.srsData.where('dictionaryPath').equals(props.dictionaryPath).toArray())
    .filter(card => entriesById.has(card.wordId));
  if (cards.length && cards.every(card => asked.has(card.wordId))) asked.clear();

  const picked = pickRoundCards(cards, { isStruggling: srsService.isStrugglingCard, asked, now: Date.now() });
  picked.forEach(card => asked.add(card.wordId));
  round.value = picked.map(card => {
    const wordEntry = entriesById.get(card.wordId)!;
    const entry = toQuizEntry(wordEntry);
    return {
      entry,
      card,
      audioUrl: wordEntry.target.audioUrl,
      lang: wordEntry.targetLanguage ?? 'ro',
      ...buildOptions(entry, pool),
    };
  });
  cursor.value = 0;
  results.value = [];
  isFinished.value = false;
  resetQuestion();
  if (current.value) play(current.value);
}

function resetQuestion() {
  chosenIndex.value = null;
  highlight.value = null;
}

function choose(index: number) {
  const question = current.value;
  if (!question || isAnswered.value) return;
  chosenIndex.value = index;
  const correct = index === question.correctIndex;
  results.value = [...results.value, correct];
  record(question.card, correct);
  if (correct) advanceTimer = window.setTimeout(next, AUTO_NEXT_MS);
  else play(question);
}

function giveUp() {
  choose(-1);
}

/** The round waits meanwhile (App.vue keeps this page). */
function openDetails() {
  if (!current.value || isFinished.value) return;
  router.push({ name: 'detail', params: { dictionaryPath: props.dictionaryPath, wordId: current.value.entry.id } });
}

/** Through the real scheduler, like every other practice mode; see ratingForAnswer for when. */
async function record(card: SrsData, correct: boolean) {
  const rating = ratingForAnswer(card, correct, Date.now());
  if (!rating) return;
  try {
    await srsService.answerCard(props.dictionaryPath, card.wordId, rating);
  } catch (error: any) {
    emitter.emit('show-notification', { message: error?.message ?? 'Rating failed', type: 'error' });
  }
}

function next() {
  clearTimeout(advanceTimer);
  if (isFinished.value) {
    startRound();
    return;
  }
  if (!isAnswered.value) return;
  if (cursor.value + 1 >= round.value.length) {
    player.stop();
    isFinished.value = true;
    return;
  }
  cursor.value++;
  resetQuestion();
  if (current.value) play(current.value);
}

useQuizKeys({
  optionCount: () => (isFinished.value ? 0 : current.value?.options.length ?? 0),
  isAnswered: () => isFinished.value || isAnswered.value,
  highlight,
  choose,
  next,
  replay: () => { if (current.value && !isFinished.value) play(current.value); },
  giveUp,
  openDetails,
  isActive: () => !isLoading.value && round.value.length > 0,
});

onMounted(async () => {
  try {
    await ensureIndexLoaded(props.dictionaryPath);
    const usable = dictionaryStore.masterList.filter(entry => entry.target?.headword && entry.source?.headword);
    entriesById = new Map(usable.map(entry => [entry.id, entry]));
    pool = usable.map(toQuizEntry);
    await startRound();
  } finally {
    isLoading.value = false;
  }
});

function hush() {
  clearTimeout(advanceTimer);
  player.stop();
  stopWordAudio();
}
onDeactivated(hush);
onUnmounted(hush);
</script>
