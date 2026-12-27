<template>
    <AppDialog :show="isControllerHelpOpen" width="max-w-md" @close="isControllerHelpOpen = false">
        <template #title>
            <GamepadIcon class="h-6 w-6 shrink-0 text-primary-600 dark:text-primary-400" />
            <span class="truncate">{{ gamepadName ?? $t('controller.gamepadLabel') }}</span>
        </template>
        <ControllerMapping />
        <p class="mt-3 text-xs text-slate-500 dark:text-slate-400">{{ $t('controller.tryOut') }}</p>
    </AppDialog>
</template>

<script setup lang="ts">
import AppDialog from '@/components/AppDialog.vue';
import ControllerMapping from '@/components/ControllerMapping.vue';
import GamepadIcon from '@/components/GamepadIcon.vue';
import { gamepadName, isControllerHelpOpen } from '@/services/gamepadService';
</script>
