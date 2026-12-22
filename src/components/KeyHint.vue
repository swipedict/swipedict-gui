<template>
    <!-- Which key presses this button: the gamepad's while one is connected, else the keyboard's. -->
    <PadIcon v-if="gamepadName" :control="pad" />
    <kbd v-else-if="keyboard" class="text-[10px] font-normal opacity-70">{{ keyboard }}</kbd>
</template>

<script setup lang="ts">
import PadIcon from '@/components/PadIcon.vue';
import { gamepadName } from '@/services/gamepadService';
import type { PadControl } from '@/services/controllerLayout';

defineProps<{
    pad: PadControl;
    /** Leave out where the keyboard hint would only be noise. */
    keyboard?: string;
}>();
</script>
