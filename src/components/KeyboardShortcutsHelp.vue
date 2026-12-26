<template>
    <transition name="modal-fade">
        <div
            v-if="show"
            class="fixed inset-0 z-[1000] bg-black bg-opacity-60 flex items-center justify-center p-2 sm:p-4"
            @click.self="$emit('close')"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-title"
        >
            <div class="bg-white dark:bg-[#0d0d26] dark:border dark:border-slate-700/60 rounded-lg shadow-xl max-w-md w-full flex flex-col max-h-[95vh]">
                <div class="p-3 border-b border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 flex justify-between items-center flex-shrink-0">
                    <h2 id="shortcuts-title" class="text-base sm:text-lg font-semibold text-gray-800 dark:text-slate-100">
                        {{ $t('shortcuts.title') }}
                    </h2>
                    <button @click="$emit('close')" class="p-1 text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-full" :aria-label="$t('general.close')">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41z"></path></svg>
                    </button>
                </div>
                <div class="p-3 sm:p-4 overflow-y-auto space-y-4 text-sm">
                    <section v-for="group in groups" :key="group.title">
                        <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-1.5">{{ group.title }}</h3>
                        <dl class="space-y-1">
                            <div v-for="row in group.rows" :key="row.label" class="flex items-center justify-between gap-3">
                                <dt class="text-slate-700 dark:text-slate-200">{{ row.label }}</dt>
                                <dd class="flex gap-1 shrink-0">
                                    <kbd v-for="k in row.keys" :key="k" class="min-w-[1.6rem] text-center px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-surface-800 text-xs font-mono text-slate-600 dark:text-slate-300">{{ k }}</kbd>
                                </dd>
                            </div>
                        </dl>
                    </section>
                    <p class="text-xs text-slate-400 dark:text-slate-500">{{ $t('shortcuts.footnote') }}</p>
                </div>
            </div>
        </div>
    </transition>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';

const { show, browseMode = true } = defineProps<{
    show: boolean;
    /** Browse list shows the filter section; a topic (explore) list shows shuffle instead. */
    browseMode?: boolean;
}>();
const emit = defineEmits<{ (e: 'close'): void }>();
const { t } = useI18n();

const groups = computed(() => {
    const cards = {
        title: t('shortcuts.groupCards'),
        rows: [
            { label: t('shortcuts.move'), keys: ['←', '→', '↑', '↓'] },
            { label: t('shortcuts.firstLast'), keys: ['Home', 'End'] },
            { label: t('shortcuts.keep'), keys: ['Enter', 'Space'] },
            { label: t('shortcuts.ignore'), keys: ['⌫', 'Del'] },
            { label: t('shortcuts.play'), keys: ['P'] },
            { label: t('shortcuts.open'), keys: ['O'] },
            { label: t('shortcuts.picture'), keys: ['H'] },
        ],
    };
    const filters = browseMode
        ? {
            title: t('shortcuts.groupFilters'),
            rows: [
                { label: t('shortcuts.search'), keys: ['/'] },
                { label: t('shortcuts.statusAll'), keys: ['1'] },
                { label: t('shortcuts.statusNew'), keys: ['2'] },
                { label: t('shortcuts.statusKeep'), keys: ['3'] },
                { label: t('shortcuts.statusIgnored'), keys: ['4'] },
                { label: t('shortcuts.srsCycle'), keys: ['5'] },
                { label: t('shortcuts.moreFilters'), keys: ['F'] },
                { label: t('shortcuts.reset'), keys: ['0'] },
            ],
        }
        : { title: t('shortcuts.groupFilters'), rows: [{ label: t('shortcuts.shuffle'), keys: ['R'] }] };
    const view = {
        title: t('shortcuts.groupView'),
        rows: [
            { label: t('shortcuts.displayMode'), keys: ['D'] },
            { label: t('shortcuts.help'), keys: ['?'] },
            { label: t('shortcuts.close'), keys: ['Esc'] },
        ],
    };
    return [filters, cards, view];
});

// Escape or a second "?" closes. The list's own handler is paused meanwhile,
// because it ignores keys while any [role="dialog"] is in the page.
function onKeydown(e: KeyboardEvent) {
    if (!show) return;
    if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        emit('close');
    }
}
onMounted(() => document.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>
