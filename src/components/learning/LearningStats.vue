<template>
    <div class="space-y-4">
        <dl class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div v-for="group in groups" :key="group.label" class="p-2.5 rounded-lg border bg-white dark:bg-surface-800 flex flex-col-reverse">
                <dt class="text-xs text-slate-500 dark:text-slate-400">{{ group.label }}</dt>
                <dd class="text-2xl font-bold" :style="{ color: group.color }">{{ group.count }}</dd>
            </div>
        </dl>
        <p class="text-center">{{ $t('statistics.total') }} <strong>{{ cards.length }}</strong></p>

        <div>
            <h3 class="mb-2 font-semibold">{{ $t('statistics.forecast') }}</h3>
            <div v-if="forecast.some(day => day.count)" class="relative h-56">
                <Bar :data="forecastData" :options="barOptions" />
            </div>
            <p v-else class="italic text-slate-500 dark:text-slate-400">{{ $t('statistics.noForecast') }}</p>
        </div>
        <div>
            <h3 class="mb-2 font-semibold">{{ $t('statistics.distribution') }}</h3>
            <div class="relative h-56">
                <Pie :data="distributionData" :options="pieOptions" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Bar, Pie } from 'vue-chartjs';
import { ArcElement, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip } from 'chart.js';
import { useTheme } from '@/composables/useTheme';
import { MATURE_INTERVAL_DAYS } from '@/services/srsConstants';
import { useAppStore } from '@/stores/appStore';
import type { SrsData } from '@/types';

Chart.register(Tooltip, Legend, BarElement, CategoryScale, LinearScale, ArcElement);

const { cards } = defineProps<{ cards: SrsData[] }>();

const { t } = useI18n();
const { isDark } = useTheme();
const appStore = useAppStore();

const groups = computed(() => {
    const count = (matches: (card: SrsData) => boolean) => cards.filter(matches).length;
    const days = MATURE_INTERVAL_DAYS;
    return [
        { label: t('statistics.new'), color: '#3b82f6', count: count(card => card.state === 'new') },
        { label: t('statistics.learning'), color: '#f59e0b', count: count(card => card.state === 'learning' || card.state === 'lapsed') },
        { label: t('statistics.young', { days }), color: '#8b5cf6', count: count(card => card.state === 'review' && card.interval < days) },
        { label: t('statistics.mature', { days }), color: '#10b981', count: count(card => card.state === 'review' && card.interval >= days) },
    ];
});

/** Words already learned, by the day they come back; what is overdue counts for today. New words
 *  have no day: how many of them come is a setting. */
const forecast = computed(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
        const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
        const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i + 1).getTime();
        return {
            label: day.toLocaleDateString(appStore.currentLocale, { weekday: 'short', day: 'numeric', month: 'numeric' }),
            count: cards.filter(card => card.state !== 'new' && card.nextReviewDate < end && (i === 0 || card.nextReviewDate >= day.getTime())).length,
        };
    });
});

const forecastData = computed(() => ({
    labels: forecast.value.map(day => day.label),
    datasets: [{ label: t('statistics.dueWords'), backgroundColor: '#3b82f6', data: forecast.value.map(day => day.count) }],
}));
const distributionData = computed(() => ({
    labels: groups.value.map(group => group.label),
    datasets: [{ backgroundColor: groups.value.map(group => group.color), borderWidth: 0, data: groups.value.map(group => group.count) }],
}));

const textColor = computed(() => (isDark.value ? '#cbd5e1' : '#475569'));
const barOptions = computed(() => {
    const grid = { color: isDark.value ? '#334155' : '#e2e8f0' };
    return {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { grid, ticks: { color: textColor.value } }, y: { grid, beginAtZero: true, ticks: { precision: 0, color: textColor.value } } },
    };
});
const pieOptions = computed(() => ({
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: 'right' as const, labels: { color: textColor.value } } },
}));
</script>
