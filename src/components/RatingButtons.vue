<template>
    <!-- How well it was remembered: "again" left, "easy" right, the same in the review and when practising. -->
    <div class="grid grid-cols-4 gap-1 sm:gap-2">
        <button
            v-for="{ rating, key, color } in RATINGS"
            :key="rating"
            type="button"
            :data-rating="rating"
            :disabled="disabled"
            :class="color"
            class="px-1 py-2 inline-flex flex-wrap items-center justify-center gap-1 rounded text-xs font-semibold whitespace-nowrap transition-colors disabled:opacity-50"
            @click="$emit('rate', rating)"
        >
            {{ $t(`srs.${rating}`) }} <KeyHint :pad="letterForRating(rating)" :keyboard="key" class="card-pad-hint" />
        </button>
    </div>
</template>

<script setup lang="ts">
import KeyHint from '@/components/KeyHint.vue';
import { letterForRating } from '@/services/padRatings';
import type { SrsRating } from '@/types';

defineProps<{ disabled?: boolean }>();
defineEmits<{ (e: 'rate', rating: SrsRating): void }>();

const RATINGS: { rating: SrsRating; key: string; color: string }[] = [
    { rating: 'again', key: '1', color: 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/50 dark:text-red-200 dark:hover:bg-red-900' },
    { rating: 'hard', key: '2', color: 'bg-orange-100 text-orange-700 hover:bg-orange-200 dark:bg-orange-900/50 dark:text-orange-200 dark:hover:bg-orange-900' },
    { rating: 'good', key: '3', color: 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/50 dark:text-green-200 dark:hover:bg-green-900' },
    { rating: 'easy', key: '4', color: 'bg-blue-100 text-blue-700 hover:bg-blue-200 dark:bg-blue-900/50 dark:text-blue-200 dark:hover:bg-blue-900' },
];
</script>
