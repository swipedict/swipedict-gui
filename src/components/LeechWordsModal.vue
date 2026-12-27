<template>
  <AppDialog :show="show" :title="$t('leeches.title')" @close="close">
    <p class="text-xs text-gray-600 dark:text-slate-400 mb-3">
      {{ $t('leeches.hint', { count: LEECH_THRESHOLD }) }}
    </p>

    <p v-if="leechWords.length === 0" class="text-sm text-gray-500 dark:text-slate-400 py-6 text-center">
      {{ $t('leeches.empty') }}
    </p>

    <ul v-else class="space-y-1.5">
      <li v-for="word in leechWords" :key="word.wordId">
        <button
          @click="openWord(word)"
          class="w-full text-left px-3 py-2 rounded-md border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition flex items-baseline justify-between gap-3"
        >
          <span class="min-w-0">
            <span class="font-semibold text-rose-900 dark:text-rose-100 break-words">{{ word.headword }}</span>
            <span v-if="word.translation" class="block text-xs text-rose-700/80 dark:text-rose-300/70 break-words">{{ word.translation }}</span>
          </span>
          <span class="text-xs font-mono text-rose-700 dark:text-rose-300 flex-shrink-0 whitespace-nowrap">
            {{ $t('leeches.lapses', { count: word.lapses }) }}
          </span>
        </button>
      </li>
    </ul>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import AppDialog from '@/components/AppDialog.vue';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { isLeech } from '@/services/srsCards';
import { LEECH_THRESHOLD } from '@/services/srsConstants';
import type { SrsData } from '@/types';

const props = defineProps<{
  show: boolean;
  dictionaryPath: string;
  srsData: SrsData[];
}>();

const emit = defineEmits<{ (e: 'close'): void }>();

const router = useRouter();
const store = useDictionaryStore();

interface LeechWord {
  wordId: string;
  headword: string;
  translation: string;
  lapses: number;
}

const leechWords = computed<LeechWord[]>(() =>
  props.srsData
    .filter(isLeech)
    .sort((a, b) => b.lapses - a.lapses)
    .map(card => {
      // A leech can outlive its index entry (dictionary updated, word removed). Fall back to
      // the raw id rather than dropping the row, so the count and the list cannot disagree.
      const entry = store.masterList.find(w => w.id === card.wordId);
      return {
        wordId: card.wordId,
        headword: entry?.target?.headword ?? card.wordId,
        translation: entry?.source?.headword ?? '',
        lapses: card.lapses,
      };
    })
);

function close() {
  emit('close');
}

function openWord(word: LeechWord) {
  emit('close');
  router.push({ name: 'detail', params: { dictionaryPath: props.dictionaryPath, wordId: word.wordId } });
}
</script>
