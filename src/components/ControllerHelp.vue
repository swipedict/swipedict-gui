<template>
    <transition name="modal-fade">
        <div
            v-if="isControllerHelpOpen"
            class="fixed inset-0 z-[1000] bg-black/60 flex items-center justify-center p-2 sm:p-4"
            @click.self="close"
            role="dialog"
            aria-modal="true"
            aria-labelledby="controller-help-title"
        >
            <div class="bg-white dark:bg-[#0d0d26] dark:border dark:border-slate-700/60 rounded-lg shadow-xl max-w-md w-full flex flex-col max-h-[95vh]">
                <div class="p-3 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 flex justify-between items-center gap-3 shrink-0">
                    <h2 id="controller-help-title" class="flex items-center gap-2 min-w-0 text-base sm:text-lg font-semibold text-gray-800 dark:text-slate-100">
                        <GamepadIcon class="h-6 w-6 shrink-0 text-primary-600 dark:text-primary-400" />
                        <span class="truncate">{{ gamepadName ?? $t('controller.gamepadLabel') }}</span>
                    </h2>
                    <button @click="close" class="p-1 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-full" :aria-label="$t('general.close')">
                        <XMarkIcon class="h-6 w-6" />
                    </button>
                </div>
                <div class="p-3 sm:p-4 overflow-y-auto">
                    <ControllerMapping />
                    <p class="mt-3 text-xs text-slate-500 dark:text-slate-400">{{ $t('controller.tryOut') }}</p>
                </div>
            </div>
        </div>
    </transition>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { XMarkIcon } from '@heroicons/vue/24/outline';
import ControllerMapping from '@/components/ControllerMapping.vue';
import GamepadIcon from '@/components/GamepadIcon.vue';
import { gamepadName, isControllerHelpOpen } from '@/services/gamepadService';

function close() { isControllerHelpOpen.value = false; }

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && isControllerHelpOpen.value) { event.preventDefault(); close(); }
}
onMounted(() => document.addEventListener('keydown', onKeydown));
onUnmounted(() => document.removeEventListener('keydown', onKeydown));
</script>
