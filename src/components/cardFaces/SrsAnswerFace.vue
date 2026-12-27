<template>
    <div class="flex flex-col justify-between h-full w-full text-center p-3">
        <!-- Answer Area -->
        <div class="flex-grow flex flex-col justify-center mb-2">
             <!-- If question was SOURCE, answer is TARGET -->
             <div v-if="questionSide === 'sourceOnly' && wordItem?.target" class="min-h-[60px]">
                 <p
                    data-interactive-slot-item="true"
                    class="text-xl md:text-2xl font-semibold text-green-700 dark:text-green-300 cursor-pointer hover:text-green-800 dark:hover:text-green-200 transition-colors"
                    @click.stop="$emit('play-audio', 'target')"
                    :title="$t('detailView.tooltips.playAudio', { lang: 'Target' })"
                  >
                    {{ wordItem.target.headword }}
                    <KeyHint pad="r2" keyboard="P" class="card-pad-hint text-slate-500 dark:text-slate-400" />
                  </p>
                 <span v-if="wordItem.target.headword_definite" class="text-lg text-green-600 dark:text-green-300 font-medium">({{ wordItem.target.headword_definite }})</span>
                 <span v-if="wordItem.target.genus" class="text-xs font-semibold ml-1">[{{ wordItem.target.genus.substring(0,1) }}]</span>
                 <p v-if="wordItem.target.pronunciation" class="text-sm text-gray-500 dark:text-slate-400 italic mt-1">{{ wordItem.target.pronunciation }}</p>
             </div>
             <!-- If question was TARGET, answer is SOURCE -->
             <div v-else-if="questionSide === 'targetOnly' && wordItem?.source" class="min-h-[60px]">
                 <h2
                    data-interactive-slot-item="true"
                    class="text-xl md:text-2xl font-bold text-blue-700 dark:text-blue-300 cursor-pointer hover:text-blue-800 dark:hover:text-blue-200 transition-colors"
                    @click.stop="$emit('play-audio', 'source')"
                    :title="$t('detailView.tooltips.playAudio', { lang: 'Source' })"
                  >
                   {{ wordItem.source.headword }}
                   <span v-if="wordItem.source.genus" class="text-xs font-semibold ml-1">({{ wordItem.source.genus.substring(0,1) }})</span>
                 </h2>
                 <p v-if="wordItem.source.pronunciation" class="text-sm text-gray-500 dark:text-slate-400 italic mt-1">{{ wordItem.source.pronunciation }}</p>
             </div>
             <!-- Fallback if data is missing -->
             <div v-else class="italic text-gray-400">{{ $t('srsCard.answerMissing') }}</div>
        </div>

        <RatingButtons class="shrink-0 pt-2 mt-2 border-t border-gray-200 dark:border-slate-700" @rate="$emit('rate', $event)" />
    </div>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue';
import type { ComputedRef } from 'vue';
import KeyHint from '@/components/KeyHint.vue';
import RatingButtons from '@/components/RatingButtons.vue';
import type { WordEntryWithMedia, SrsRating } from '@/types';
import type { BaseFaceComponentProps } from '@/types/interactiveCard';
import { WordItemInjectionKey } from '@/types/interactiveCard';

const props = defineProps<BaseFaceComponentProps>();

const wordItem = inject<ComputedRef<WordEntryWithMedia>>(WordItemInjectionKey);
if (!wordItem) {
  throw new Error("SrsAnswerFace must be a descendant of a component that provides 'wordItem'");
}

const emit = defineEmits<{
  (e: 'rate', rating: SrsRating): void
  (e: 'play-audio', side: 'source' | 'target'): void
}>();

const questionSide = computed(() => props.questionSide);
</script>
