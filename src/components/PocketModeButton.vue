<template>
    <button
        v-if="canUsePocketMode && (inputMode === 'gamepad' || withoutPad)"
        type="button"
        class="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
        @click="start"
    >
        <DevicePhoneMobileIcon class="h-4 w-4" />
        {{ $t('pocketMode.title') }}
        <span v-if="inputMode === 'gamepad'" class="ml-0.5 inline-flex items-center gap-1 whitespace-nowrap"><KeyHint pad="start" /> {{ $t('pocketMode.hold') }}</span>
    </button>
</template>

<script setup lang="ts">
import { DevicePhoneMobileIcon } from '@heroicons/vue/24/outline';
import KeyHint from '@/components/KeyHint.vue';
import { inputMode } from '@/services/inputMode';
import { canUsePocketMode, togglePocketMode } from '@/services/pocketMode';

defineProps<{
    /** Also useful without a gamepad, because the exercise goes on by itself. */
    withoutPad?: boolean;
}>();

function start(event: MouseEvent) {
    (event.currentTarget as HTMLElement).blur(); // the keys belong to the exercise
    togglePocketMode();
}
</script>
