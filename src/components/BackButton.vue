<template>
    <!-- One page out: a link with `to`, otherwise a button for @click. L does the same everywhere. -->
    <component :is="to ? RouterLink : 'button'" v-bind="to ? { to } : { type: 'button' }" class="page-back-btn">
        <ChevronLeftIcon class="h-4 w-4 shrink-0" />
        <span class="truncate"><slot>{{ $t('general.back') }}</slot></span>
        <KeyHint pad="l" :keyboard="keyboard" />
    </component>
</template>

<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { ChevronLeftIcon } from '@heroicons/vue/24/outline';
import KeyHint from '@/components/KeyHint.vue';

defineProps<{
    to?: RouteLocationRaw;
    /** Only where the page listens to one. */
    keyboard?: string;
}>();
</script>
