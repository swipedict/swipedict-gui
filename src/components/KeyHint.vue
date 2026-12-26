<template>
    <!-- What presses this button: on the gamepad while one is in use, on the keyboard while that is,
         and nothing for someone who only taps. -->
    <PadIcon v-if="inputMode === 'gamepad'" :control="pad" />
    <kbd
        v-else-if="keyboard && inputMode === 'keyboard'"
        class="inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded border border-current/40 px-1 align-middle font-mono text-[10px] font-normal leading-none opacity-80"
    >{{ keyboard }}</kbd>
</template>

<script setup lang="ts">
import PadIcon from '@/components/PadIcon.vue';
import { inputMode } from '@/services/inputMode';
import type { PadControl } from '@/services/controllerLayout';

defineProps<{
    pad: PadControl;
    /** Leave out where no key does this. */
    keyboard?: string;
}>();
</script>
