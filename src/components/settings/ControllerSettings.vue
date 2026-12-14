<template>
    <SettingsGroup :title="$t('userSettings.tabs.controller')">
        <div class="space-y-4 pt-3">
            <div class="setting-item">
                <span class="setting-label-main">{{ $t('controller.zeemoteLabel') }}</span>
                <span class="setting-description">{{ $t('controller.zeemoteDescription') }}</span>

                <p v-if="status === 'unsupported'" class="text-xs text-amber-700 dark:text-amber-300 mt-2">
                    {{ $t('controller.unsupported') }}
                </p>

                <template v-else>
                    <div class="flex items-center gap-3 mt-3">
                        <span class="inline-flex items-center gap-1.5 text-sm">
                            <span class="h-2.5 w-2.5 rounded-full" :class="STATUS_DOT[status]"></span>
                            {{ $t(`controller.status.${status}`) }}
                        </span>
                        <button
                            v-if="status === 'connected'"
                            @click="disconnectZeemote"
                            class="px-3 py-1.5 text-xs bg-gray-200 text-gray-700 rounded shadow hover:bg-gray-300 transition"
                        >{{ $t('controller.disconnect') }}</button>
                        <button
                            v-else
                            @click="connectZeemote"
                            :disabled="status === 'connecting'"
                            class="px-3 py-1.5 text-xs bg-blue-500 text-white rounded shadow hover:bg-blue-600 transition disabled:opacity-50"
                        >{{ $t('controller.connect') }}</button>
                    </div>
                    <p v-if="error" class="text-xs text-red-600 dark:text-red-400 mt-1.5">{{ $t('controller.error', { error }) }}</p>
                    <p class="text-xs text-gray-500 mt-2">{{ $t('controller.pairHint') }}</p>
                </template>

                <!-- What each control does: the same keys the keyboard shortcuts use. -->
                <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <template v-for="row in MAPPING" :key="row.control">
                        <dt class="font-semibold text-gray-700 dark:text-slate-300">{{ row.control }}</dt>
                        <dd class="text-gray-600 dark:text-slate-400">{{ $t(row.action) }}</dd>
                    </template>
                </dl>
            </div>
        </div>
    </SettingsGroup>
</template>

<script setup lang="ts">
import SettingsGroup from './SettingsGroup.vue';
import {
    zeemoteStatus as status,
    zeemoteError as error,
    connectZeemote,
    disconnectZeemote,
    type ZeemoteStatus,
} from '@/services/zeemoteService';

const STATUS_DOT: Record<ZeemoteStatus, string> = {
    connected: 'bg-green-500',
    connecting: 'bg-amber-400 animate-pulse',
    disconnected: 'bg-gray-400',
    unsupported: 'bg-gray-300',
};

const MAPPING = [
    { control: 'Stick', action: 'controller.mapStick' },
    { control: 'A', action: 'controller.mapA' },
    { control: 'B', action: 'controller.mapB' },
    { control: 'C', action: 'controller.mapC' },
    { control: 'D', action: 'controller.mapD' },
];
</script>
