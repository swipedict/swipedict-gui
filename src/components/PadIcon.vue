<template>
    <!-- One gamepad button, drawn small enough to sit inside the button it presses. -->
    <span
        v-if="gamepadHasNintendoLetters || !(control in POSITIONS)"
        class="inline-flex h-4 items-center justify-center border border-current align-middle text-[10px] font-bold leading-none"
        :class="control in POSITIONS ? 'w-4 rounded-full' : 'min-w-4 rounded px-0.5'"
        aria-hidden="true"
    >{{ LETTERS[control] }}</span>
    <!-- Letters differ between makers, the place in the diamond does not. -->
    <svg v-else viewBox="0 0 16 16" class="inline-block h-4 w-4 align-middle" fill="none" stroke="currentColor" aria-hidden="true">
        <circle
            v-for="(at, name) in POSITIONS"
            :key="name"
            :cx="at[0]"
            :cy="at[1]"
            r="2.25"
            :fill="name === control ? 'currentColor' : 'none'"
            :stroke-opacity="name === control ? 1 : 0.55"
        />
    </svg>
</template>

<script setup lang="ts">
import { gamepadHasNintendoLetters } from '@/services/gamepadService';
import type { PadControl } from '@/services/controllerLayout';

defineProps<{ control: PadControl }>();

const LETTERS: Record<PadControl, string> = { move: '✥', a: 'A', b: 'B', x: 'X', y: 'Y', l: 'L', r: 'R', select: '−', start: '+' };
/** Where the button sits, for pads described by position (a is the bottom one, as on Xbox). */
const POSITIONS: Record<'a' | 'b' | 'x' | 'y', [x: number, y: number]> = { a: [8, 13], b: [13, 8], x: [3, 8], y: [8, 3] };
</script>
