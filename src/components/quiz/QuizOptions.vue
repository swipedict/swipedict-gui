<template>
  <!-- With a gamepad the answers lie like its four letters, so the eye finds the button without reading. -->
  <div class="grid gap-2.5" :class="byPad ? 'grid-cols-4' : 'grid-cols-1 sm:grid-cols-2'" role="group">
    <button
      v-for="(option, i) in options"
      :key="`${i}-${option}`"
      type="button"
      :disabled="isAnswered"
      @click="emit('choose', i)"
      class="w-full min-h-[3.5rem] px-3 py-2.5 flex items-center gap-2.5 rounded-xl border-2 text-left text-base font-semibold transition"
      :class="[optionClass(i), byPad && ['col-span-2', PAD_PLACES[i]]]"
    >
      <span class="shrink-0 w-6 h-6 flex items-center justify-center" aria-hidden="true">
        <CheckCircleIcon v-if="isAnswered && i === correctIndex" class="w-6 h-6 text-green-600 dark:text-green-400" />
        <XCircleIcon v-else-if="isAnswered && i === chosenIndex" class="w-6 h-6 text-rose-600 dark:text-rose-400" />
        <PadIcon v-else-if="byPad && padLetters[i]" :control="padLetters[i]" size="lg" />
        <kbd v-else-if="inputMode === 'keyboard'" class="w-6 h-6 rounded-md text-xs font-mono flex items-center justify-center bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{{ i + 1 }}</kbd>
        <span v-else class="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600"></span>
      </span>
      <span class="min-w-0 break-words" :lang="lang">{{ option }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { CheckCircleIcon, XCircleIcon } from '@heroicons/vue/24/solid';
import PadIcon from '@/components/PadIcon.vue';
import { padLetters } from '@/services/gamepadService';
import { inputMode } from '@/services/inputMode';

/**
 * Four answers to pick from, shared by the listening quiz and the story cloze. Each shows what
 * picks it: a letter of the gamepad or a number key (useQuizKeys.ts). The highlight is where the
 * keyboard's arrows have moved to.
 */
const props = defineProps<{
  options: string[];
  correctIndex: number;
  /** null while unanswered; -1 for "don't know", which shows the answer without a wrong pick. */
  chosenIndex: number | null;
  highlightIndex: number | null;
  lang?: string;
}>();

const emit = defineEmits<{ (e: 'choose', index: number): void }>();

const isAnswered = computed(() => props.chosenIndex !== null);
const byPad = computed(() => inputMode.value === 'gamepad');
/** Top, left, right, bottom: the order of padLetters. */
const PAD_PLACES = ['col-start-2', 'col-start-1', 'col-start-3', 'col-start-2'];

function optionClass(i: number): string {
  if (!isAnswered.value) {
    return i === props.highlightIndex && inputMode.value === 'keyboard'
      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/40 text-gray-900 dark:text-slate-100'
      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-surface-900/60 text-gray-900 dark:text-slate-100 hover:border-primary-400 hover:bg-primary-50/60 dark:hover:bg-primary-900/30';
  }
  if (i === props.correctIndex) return 'border-green-500 bg-green-50 dark:bg-green-950/40 text-green-800 dark:text-green-200';
  if (i === props.chosenIndex) return 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 line-through decoration-2';
  return 'border-slate-200 dark:border-slate-700 bg-white dark:bg-surface-900/60 text-gray-400 dark:text-slate-500';
}
</script>
