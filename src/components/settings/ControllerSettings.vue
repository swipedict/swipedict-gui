<template>
    <SettingsGroup :title="$t('userSettings.tabs.controller')">
        <div class="space-y-6 pt-3">
            <!-- Gamepad: nothing to connect, the browser reports it after a button press. -->
            <div class="setting-item">
                <span class="setting-label-main">{{ $t('controller.gamepadLabel') }}</span>
                <span class="setting-description">{{ $t('controller.gamepadDescription') }}</span>

                <p v-if="!isGamepadSupported" class="text-xs text-amber-700 dark:text-amber-300 mt-2">
                    {{ $t('controller.gamepadUnsupported') }}
                </p>
                <template v-else>
                    <div class="flex items-center gap-3 mt-3">
                        <span class="inline-flex items-center gap-1.5 text-sm">
                            <span class="h-2.5 w-2.5 rounded-full" :class="gamepadName ? 'bg-green-500' : 'bg-gray-400'"></span>
                            {{ gamepadName ? $t('controller.gamepadConnected', { name: gamepadName }) : $t('controller.gamepadNone') }}
                        </span>
                    </div>
                    <p v-if="!gamepadName" class="text-xs text-gray-500 mt-2">{{ $t('controller.gamepadHint') }}</p>
                </template>

                <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <template v-for="row in GAMEPAD_MAPPING" :key="row.control">
                        <dt class="font-semibold text-gray-700 dark:text-slate-300">{{ $t(row.control) }}</dt>
                        <dd class="text-gray-600 dark:text-slate-400">{{ $t(row.action) }}</dd>
                    </template>
                </dl>
            </div>
        </div>
    </SettingsGroup>
</template>

<script setup lang="ts">
import SettingsGroup from './SettingsGroup.vue';
import { isGamepadSupported, gamepadName } from '@/services/gamepadService';

/** By position, since pads print different letters on the same buttons. */
const GAMEPAD_MAPPING = [
    { control: 'controller.padMove', action: 'controller.mapStick' },
    { control: 'controller.padBottom', action: 'controller.mapA' },
    { control: 'controller.padRight', action: 'controller.mapB' },
    { control: 'controller.padLeft', action: 'controller.mapC' },
    { control: 'controller.padTop', action: 'controller.mapD' },
    { control: 'controller.padSelect', action: 'controller.mapSelect' },
    { control: 'controller.padStart', action: 'controller.mapStart' },
];
</script>
