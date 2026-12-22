<template>
  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="group">
    <button
      v-for="(option, i) in options"
      :key="`${i}-${option}`"
      type="button"
      :disabled="isAnswered"
      @click="emit('choose', i)"
      class="relative w-full min-h-[3.5rem] px-3 py-3 pl-11 rounded-xl border-2 text-left text-base font-semibold transition break-words"
      :class="optionClass(i)"
    >
      <kbd
        class="absolute left-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-xs font-mono flex items-center justify-center"
        :class="isAnswered && i === correctIndex
          ? 'bg-green-600 text-white'
          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'"
      ><PadIcon v-if="gamepadName && !isAnswered && i === highlightIndex" control="a" /><template v-else>{{ i + 1 }}</template></kbd>
      <span :lang="lang">{{ option }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PadIcon from '@/components/PadIcon.vue';
import { gamepadName } from '@/services/gamepadService';

/**
 * Four answers to pick from, shared by the listening quiz and the story cloze. Numbered, so
 * the keys 1–4 map onto them without a legend; the highlight is where ↑ ↓ and a controller's
 * d-pad have moved to.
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

function optionClass(i: number): string {
  if (!isAnswered.value) {
    return i === props.highlightIndex
      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/40 text-gray-900 dark:text-slate-100'
      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-surface-900/60 text-gray-900 dark:text-slate-100 hover:border-primary-400 hover:bg-primary-50/60 dark:hover:bg-primary-900/30';
  }
  if (i === props.correctIndex) return 'border-green-500 bg-green-50 dark:bg-green-950/40 text-green-800 dark:text-green-200';
  if (i === props.chosenIndex) return 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 line-through decoration-2';
  return 'border-slate-200 dark:border-slate-700 bg-white dark:bg-surface-900/60 text-gray-400 dark:text-slate-500';
}
</script>
