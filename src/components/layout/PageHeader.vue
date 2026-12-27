<template>
  <!--
    PageHeader — standard 3-column view header: [back] [title] [action?]

    Props:
      title       – page title text
      backTo      – vue-router `to` object or string; if omitted uses $router.back()
      backLabel   – text of the back button (default 'Back')

    Slots:
      #action     – optional right-side content (refresh button, etc.)
                    If unused, an invisible spacer mirrors the back button width.
  -->
  <div class="flex items-center gap-3 mb-5 sm:mb-6">
    <!-- Back button (or invisible spacer when hideBack) -->
    <div class="shrink-0">
      <div v-if="hideBack" style="min-width: 2.5rem;"></div>
      <BackButton v-else-if="backTo" :to="backTo">{{ backLabel ?? $t('general.back') }}</BackButton>
      <BackButton v-else @click="backFn ? backFn() : $router.back()">{{ backLabel ?? $t('general.back') }}</BackButton>
    </div>

    <!-- Title -->
    <h1 class="flex-1 text-center text-xl sm:text-2xl font-heading font-bold text-slate-800 dark:text-slate-100 truncate">
      {{ title }}
    </h1>

    <!-- Right action slot — mirrors back button width for perfect centering -->
    <div class="shrink-0 flex justify-end" style="min-width: 2.5rem;">
      <slot name="action" />
    </div>
  </div>
</template>

<script setup lang="ts">
import BackButton from '@/components/BackButton.vue';
import type { RouteLocationRaw } from 'vue-router';

const { hideBack = false } = defineProps<{
  title: string;
  backTo?: RouteLocationRaw;
  backLabel?: string;
  backFn?: () => void;
  hideBack?: boolean;
}>();
</script>
