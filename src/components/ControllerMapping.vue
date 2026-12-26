<template>
    <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <!-- A held button lights up, so the gamepad can be tried out here. -->
        <div
            v-for="row in rows"
            :key="row.control"
            class="col-span-2 grid grid-cols-subgrid items-baseline rounded px-1.5 py-1 -mx-1.5 transition-colors duration-500"
            :class="{ 'bg-primary-100 dark:bg-primary-900 duration-0!': heldControls.has(row.control) }"
        >
            <dt class="flex items-center gap-1.5 font-semibold text-gray-700 dark:text-slate-200">
                <PadIcon :control="row.control" class="shrink-0" />
                <!-- With letters on the icon the name would only repeat it. -->
                <span :class="{ 'sr-only': $t(row.name) === row.control.toUpperCase() }">{{ $t(row.name) }}</span>
            </dt>
            <dd class="text-gray-600 dark:text-slate-300">{{ $t(row.action) }}</dd>
        </div>
        <div class="col-span-2 mt-1 text-gray-600 dark:text-slate-300">{{ $t('controller.reviewNote') }}</div>
    </dl>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PadIcon from '@/components/PadIcon.vue';
import { gamepadHasNintendoLetters, heldControls } from '@/services/gamepadService';
import type { PadControl } from '@/services/controllerLayout';

const ORDER: PadControl[] = ['move', 'r', 'l', 'r2', 'l2', 'a', 'b', 'x', 'y', 'select', 'start'];

const rows = computed(() => ORDER.map(control => ({
    control,
    name: `controller.${gamepadHasNintendoLetters.value ? 'letter' : 'pad'}.${control}`,
    action: `controller.action.${control}`,
})));
</script>
