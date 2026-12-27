<template>
    <!-- The frame of every dialog: title, close button, footer. The close button, a tap beside it,
         Escape and L on a gamepad close it. -->
    <transition name="dialog">
        <div
            v-if="show"
            ref="dialog"
            class="fixed inset-0 z-[1000] flex bg-black/60"
            :class="drawer ? 'dialog-as-drawer justify-end' : 'items-center justify-center p-2 sm:p-4'"
            role="dialog"
            aria-modal="true"
            :aria-labelledby="titleId"
            @click.self="$emit('close')"
        >
            <div
                ref="frame"
                tabindex="-1"
                class="dialog-frame w-full flex flex-col overflow-hidden bg-white dark:bg-[#0d0d26] dark:border-slate-700/60 shadow-xl outline-none"
                :class="[width, drawer ? 'h-full dark:border-l' : 'max-h-[95dvh] rounded-lg dark:border']"
            >
                <div class="shrink-0 p-3 flex items-center justify-between gap-3 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60">
                    <h2 :id="titleId" class="min-w-0 flex items-center gap-2 text-base sm:text-lg font-semibold text-gray-800 dark:text-slate-100">
                        <slot name="title">{{ title }}</slot>
                    </h2>
                    <button
                        type="button"
                        class="shrink-0 inline-flex items-center gap-1 p-1 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-full"
                        :aria-label="$t('general.close')"
                        @click="$emit('close')"
                    >
                        <KeyHint pad="l" keyboard="Esc" />
                        <XMarkIcon class="h-6 w-6" />
                    </button>
                </div>
                <div class="grow min-h-0" :class="{ 'overflow-y-auto p-3 sm:p-4': !flush }">
                    <slot />
                </div>
                <div v-if="$slots.footer" class="shrink-0 px-4 py-3 flex justify-end gap-3 border-t border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60">
                    <slot name="footer" />
                </div>
            </div>
        </div>
    </transition>
</template>

<script setup lang="ts">
import { onUnmounted, useId, useTemplateRef, watch } from 'vue';
import { XMarkIcon } from '@heroicons/vue/24/outline';
import KeyHint from '@/components/KeyHint.vue';
import { openDialog } from '@/services/controllerFocus';

const { show, width = 'max-w-lg' } = defineProps<{
    show: boolean;
    /** Or the slot of the same name, for more than text. */
    title?: string;
    /** Tailwind class for the widest it gets. */
    width?: string;
    /** Along the right edge, over the full height. */
    drawer?: boolean;
    /** Content up to the edge, for a picture. */
    flush?: boolean;
}>();

const emit = defineEmits<{
    (e: 'close'): void;
    /** A key the dialog itself has no use for, while it lies on top. */
    (e: 'key', event: KeyboardEvent): void;
}>();

const titleId = useId();
const dialog = useTemplateRef<HTMLElement>('dialog');
const frame = useTemplateRef<HTMLElement>('frame');
/** What had the focus before: the button that opened it, or a card of the list. */
let focusedBefore: HTMLElement | null = null;

function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    if (!dialog.value || openDialog() !== dialog.value) return; // another one lies on top
    if (event.key === 'Escape') {
        event.preventDefault();
        emit('close');
    } else {
        emit('key', event);
    }
}

function release() {
    document.removeEventListener('keydown', onKeydown, { capture: true });
    // Not if the closing action has already put it somewhere else.
    const isFocusLost = !document.activeElement || document.activeElement === document.body || dialog.value?.contains(document.activeElement);
    if (isFocusLost) focusedBefore?.focus({ preventScroll: true });
    focusedBefore = null;
}

// Before the update, while the focus is still where it was.
watch(() => show, isShown => {
    if (!isShown) { release(); return; }
    focusedBefore = document.activeElement as HTMLElement | null;
    // Ahead of the page underneath, which must not see a key that is meant for the dialog.
    document.addEventListener('keydown', onKeydown, { capture: true });
}, { immediate: true });
watch(frame, el => el?.focus({ preventScroll: true }), { flush: 'post' });
onUnmounted(() => { if (show) release(); });
</script>
