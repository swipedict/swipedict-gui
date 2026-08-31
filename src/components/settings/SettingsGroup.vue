<template>
  <section class="rounded-lg border border-gray-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/30 shadow-sm dark:shadow-none overflow-hidden">
    <h2 class="px-4 py-2.5 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
      {{ title }}
    </h2>
    <div class="p-4">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
// Replaces CollapsibleSection for the settings page. With only 13 settings there is nothing to
// hide: the accordion cost a click per section and buried controls (Cloud Sync sat, collapsed,
// under "AI & API Keys"). CollapsibleSection itself is untouched — DetailView, TopicSelection
// and two modals still use it, where collapsing genuinely earns its place.
//
// Props are intentionally not destructured: this repo has been bitten by stale refs after
// props destructuring, which vue-tsc does not catch.
defineProps<{ title: string }>();
</script>
