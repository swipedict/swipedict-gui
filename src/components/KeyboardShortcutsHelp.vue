<template>
    <AppDialog :show="show" :title="$t('shortcuts.title')" width="max-w-md" @close="$emit('close')" @key="onKey">
        <div class="space-y-4 text-sm">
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
    </AppDialog>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AppDialog from '@/components/AppDialog.vue';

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

// A second "?" closes it again.
function onKey(event: KeyboardEvent) {
    if (event.key !== '?') return;
    event.preventDefault();
    emit('close');
}
</script>
