<template>
    <!-- One gamepad button, drawn like the real one: round letters, a cross with the arm to push,
         shoulders with a round corner, flat pills for Select and Start. -->
    <span v-if="shape === 'letter'" :class="[BOX, SIZES[size], 'aspect-square rounded-full border-[1.5px]']" aria-hidden="true">{{ control.toUpperCase() }}</span>
    <!-- Letters differ between makers, the place in the diamond does not. -->
    <svg v-else-if="shape === 'diamond'" viewBox="0 0 16 16" :class="[SIZES[size], 'inline-block aspect-square align-middle']" fill="none" stroke="currentColor" aria-hidden="true">
        <circle
            v-for="(at, name) in POSITIONS"
            :key="name"
            :cx="at[0]"
            :cy="at[1]"
            r="2.5"
            :fill="name === control ? 'currentColor' : 'none'"
            :stroke-opacity="name === control ? 1 : 0.5"
        />
    </svg>
    <svg v-else-if="shape === 'cross'" viewBox="0 0 16 16" :class="[SIZES[size], 'inline-block aspect-square align-middle']" stroke="currentColor" stroke-linejoin="round" aria-hidden="true">
        <path d="M5.5 1h5v4.5H15v5h-4.5V15h-5v-4.5H1v-5h4.5z" fill="currentColor" :fill-opacity="control === 'move' ? 0.85 : 0.12" />
        <path v-if="control !== 'move'" :d="ARMS[control as PadDirection]" fill="currentColor" stroke="none" />
    </svg>
    <span v-else-if="shape === 'shoulder'" :class="[BOX, SIZES[size], 'min-w-[1.6em] border-[1.5px] px-1', control === 'l' ? 'rounded-sm rounded-tl-lg' : 'rounded-sm rounded-tr-lg']" aria-hidden="true">{{ control.toUpperCase() }}</span>
    <span v-else :class="[BOX, SIZES[size], 'min-w-[1.6em] rounded-full border-[1.5px] px-1.5']" aria-hidden="true">{{ smallButtonText }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { gamepadHasNintendoLetters } from '@/services/gamepadService';
import type { PadControl, PadDirection } from '@/services/controllerLayout';

const { control, size = 'md' } = defineProps<{ control: PadControl; size?: 'md' | 'lg' }>();

const BOX = 'inline-flex items-center justify-center border-current bg-current/10 align-middle font-sans font-bold leading-none';
const SIZES = { md: 'h-[1.125rem] text-[11px]', lg: 'h-6 text-sm' };

/** Where the button sits, for pads described by position (a is the bottom one, as on Xbox). */
const POSITIONS: Record<'a' | 'b' | 'x' | 'y', [x: number, y: number]> = { a: [8, 13], b: [13, 8], x: [3, 8], y: [8, 3] };
const ARMS: Record<PadDirection, string> = {
    up: 'M5.5 1h5v5.5h-5z', down: 'M5.5 9.5h5V15h-5z', left: 'M1 5.5h5.5v5H1z', right: 'M9.5 5.5H15v5H9.5z',
};

const shape = computed(() => {
    if (control in POSITIONS) return gamepadHasNintendoLetters.value ? 'letter' : 'diamond';
    if (control === 'move' || control in ARMS) return 'cross';
    return control === 'l' || control === 'r' ? 'shoulder' : 'pill';
});
/** What is printed on or next to it: Nintendo and 8BitDo have − and +. */
const smallButtonText = computed(() => {
    if (gamepadHasNintendoLetters.value) return control === 'select' ? '−' : '+';
    return control === 'select' ? 'Select' : 'Start';
});
</script>
