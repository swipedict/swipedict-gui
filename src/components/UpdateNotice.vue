<!-- Tells of an update, with the one button that brings it. The slot says which one. -->
<template>
  <section role="status"
           class="flex flex-wrap items-center justify-between gap-3 p-3 bg-yellow-100 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-700 rounded-xl text-sm text-yellow-900 dark:text-yellow-100 shadow-sm">
    <div class="min-w-0">
      <p class="font-semibold">{{ title }}</p>
      <div class="text-xs mt-0.5 space-y-0.5"><slot /></div>
    </div>
    <button type="button" :disabled="busy" @click="$emit('update')"
            class="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-70 disabled:cursor-wait text-white text-sm font-semibold rounded-lg transition-colors">
      {{ button }}
    </button>
  </section>
</template>

<script setup lang="ts">
defineProps<{ title: string; button: string; busy: boolean }>();
defineEmits<{ update: [] }>();
</script>
