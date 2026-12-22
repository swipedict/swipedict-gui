<template>
  <div class="space-y-4">
    <!-- Results -->
    <div v-if="isFinished" class="space-y-4 text-center">
      <div class="py-8 px-4 rounded-2xl bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900/60">
        <p class="text-4xl font-bold text-violet-900 dark:text-violet-100">{{ $t('quiz.result', { correct: correctCount, total: questions.length }) }}</p>
        <p v-if="correctCount === questions.length" class="mt-2 text-lg text-green-700 dark:text-green-400 font-semibold">{{ $t('quiz.allCorrect') }}</p>
      </div>
      <div class="flex flex-col sm:flex-row gap-2.5 justify-center">
        <button @click="restart" class="px-5 py-2.5 bg-violet-600 text-white rounded-lg shadow hover:bg-violet-700 text-sm font-semibold">
          {{ $t('story.clozeAgain') }} <KeyHint pad="a" keyboard="Enter" class="ml-1" />
        </button>
        <button
          @click="emit('close')"
          class="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 text-sm font-semibold text-gray-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >{{ $t('story.clozeBackToStory') }}</button>
      </div>
    </div>

    <template v-else-if="current">
      <div>
        <div class="flex justify-between items-baseline text-xs text-gray-500 dark:text-slate-400 mb-1.5">
          <span class="font-mono">{{ $t('story.clozeProgress', { current: cursor + 1, total: questions.length }) }}</span>
          <span>{{ $t('quiz.score', { correct: correctCount }) }}</span>
        </div>
        <div class="h-1.5 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden">
          <div class="h-full bg-violet-500 transition-all duration-300" :style="{ width: `${(results.length / questions.length) * 100}%` }"></div>
        </div>
      </div>

      <div class="rounded-2xl bg-violet-50 dark:bg-violet-950/30 border border-violet-200 dark:border-violet-900/60 p-4 space-y-3">
        <p class="text-xs font-semibold text-violet-800 dark:text-violet-300">{{ $t('story.clozeQuestion') }}</p>
        <!-- Text nodes only — this is model output, so never v-html. -->
        <p class="text-xl leading-relaxed text-gray-900 dark:text-slate-100 break-words" lang="ro"><template
          v-for="(part, i) in current.parts"
          :key="i"
        ><span
          v-if="part.kind === 'gap'"
          class="inline-block min-w-[5rem] px-1.5 mx-0.5 rounded-md border-b-2 text-center font-semibold"
          :class="!isAnswered
            ? 'border-violet-500 bg-white/70 dark:bg-surface-900/60 text-transparent select-none'
            : lastCorrect
              ? 'border-green-500 bg-green-100 dark:bg-green-950/50 text-green-800 dark:text-green-200'
              : 'border-amber-500 bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'"
        >{{ isAnswered ? part.text : '·' }}</span><span
          v-else-if="part.kind === 'word'"
          class="font-semibold text-green-700 dark:text-green-300"
        >{{ part.text }}</span><template v-else>{{ part.text }}</template></template></p>

        <p v-if="showTranslation" class="text-sm text-gray-600 dark:text-slate-400 break-words">{{ translation }}</p>

        <div class="flex items-center gap-4">
          <button
            type="button"
            @click="emit('play-line', current.lineIndex)"
            class="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-700 dark:text-violet-300 hover:text-violet-900 dark:hover:text-violet-100"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
            {{ $t('story.clozeListen') }} <KeyHint pad="x" keyboard="P" class="ml-0.5" />
          </button>
          <button
            type="button"
            @click="showTranslation = !showTranslation"
            class="text-xs font-semibold text-gray-500 dark:text-slate-400 hover:underline"
          >{{ showTranslation ? $t('story.clozeHideTranslation') : $t('story.clozeShowTranslation') }}</button>
        </div>
      </div>

      <p v-if="isAnswered" class="text-sm font-semibold text-center" :class="lastCorrect ? 'text-green-700 dark:text-green-400' : 'text-rose-700 dark:text-rose-400'">
        {{ lastCorrect ? $t('quiz.correct') : chosenIndex === -1 ? $t('quiz.solution') : $t('quiz.wrong') }}
      </p>

      <QuizOptions
        :options="current.options"
        :correct-index="current.correctIndex"
        :chosen-index="chosenIndex"
        :highlight-index="highlight"
        lang="ro"
        @choose="choose"
      />

      <div class="flex justify-center">
        <button
          v-if="!isAnswered"
          type="button"
          @click="giveUp"
          class="px-4 py-2 text-sm font-semibold text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white"
        >{{ $t('quiz.dontKnow') }} <KeyHint pad="b" class="ml-1" /></button>
        <button
          v-else
          type="button"
          @click="next"
          class="px-6 py-2.5 bg-violet-600 text-white rounded-lg shadow hover:bg-violet-700 text-sm font-semibold"
        >{{ $t('quiz.next') }} <KeyHint pad="a" keyboard="Enter" class="ml-1" /></button>
      </div>

      <p class="text-xs text-center text-gray-500 dark:text-slate-400 hidden sm:block">{{ $t('story.clozeKeysHint') }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import QuizOptions from '@/components/quiz/QuizOptions.vue';
import KeyHint from '@/components/KeyHint.vue';
import { useQuizKeys } from '@/composables/useQuizKeys';
import { buildClozeQuestions, type ClozeQuestion } from '@/services/quiz/storyCloze';
import { stripMarkers } from '@/services/ai/practiceTextUtils';
import type { Story } from '@/services/storyService';

/**
 * Lückentext over one story, a gap at a time in story order. Audio stays with the story page,
 * which owns the player: this only asks for a line. Nothing here touches the review schedule —
 * a story word is an inflected form, and mapping it back to a card would be guesswork.
 */
const props = defineProps<{ story: Story }>();
const emit = defineEmits<{
  (e: 'play-line', index: number): void;
  (e: 'stop-audio'): void;
  (e: 'close'): void;
}>();

const questions = ref<ClozeQuestion[]>(buildClozeQuestions(props.story.lines));
const cursor = ref(0);
/** null: unanswered; -1: "don't know"; otherwise the option picked. */
const chosenIndex = ref<number | null>(null);
const highlight = ref<number | null>(null);
const results = ref<boolean[]>([]);
const isFinished = ref(false);
const showTranslation = ref(true);

const current = computed(() => questions.value[cursor.value] ?? null);
const isAnswered = computed(() => chosenIndex.value !== null);
const lastCorrect = computed(() => !!current.value && chosenIndex.value === current.value.correctIndex);
const correctCount = computed(() => results.value.filter(Boolean).length);
const translation = computed(() => current.value ? stripMarkers(props.story.lines[current.value.lineIndex]?.translation ?? '') : '');

function choose(index: number) {
  const question = current.value;
  if (!question || isAnswered.value) return;
  chosenIndex.value = index;
  results.value = [...results.value, index === question.correctIndex];
  // The whole sentence, now with the word in it: hearing it is the point of the exercise.
  emit('play-line', question.lineIndex);
}

function giveUp() {
  choose(-1);
}

function next() {
  if (isFinished.value) {
    restart();
    return;
  }
  if (!isAnswered.value) return;
  emit('stop-audio');
  if (cursor.value + 1 >= questions.value.length) {
    isFinished.value = true;
    return;
  }
  cursor.value++;
  chosenIndex.value = null;
  highlight.value = null;
}

/** New option order each time, so a second run is not answered from memory of positions. */
function restart() {
  emit('stop-audio');
  questions.value = buildClozeQuestions(props.story.lines);
  cursor.value = 0;
  results.value = [];
  chosenIndex.value = null;
  highlight.value = null;
  isFinished.value = false;
}

useQuizKeys({
  optionCount: () => (isFinished.value ? 0 : current.value?.options.length ?? 0),
  isAnswered: () => isFinished.value || isAnswered.value,
  highlight,
  choose,
  next,
  replay: () => { if (current.value && !isFinished.value) emit('play-line', current.value.lineIndex); },
  giveUp,
  isActive: () => questions.value.length > 0,
});
</script>
