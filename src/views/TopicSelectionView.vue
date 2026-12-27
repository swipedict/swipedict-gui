<template>
  <PageWrapper size="lg">
    <PageHeader :title="$t('topicSelection.title')" :back-to="{ name: 'dictionarySelection' }" :back-label="$t('topicSelection.dictionaries')">
      <template #action>
        <button @click="refreshDictionaryList" :disabled="isRefreshing" class="btn-icon disabled:opacity-50" :title="$t('dictionarySelection.checkUpdatesTitle')">
          <ArrowPathIcon class="h-5 w-5" :class="{ 'animate-spin': isRefreshing }" />
        </button>
      </template>
    </PageHeader>

    <!-- Loading -->
    <div v-if="store.isLoadingIndex || isLoadingCards" class="flex flex-col items-center justify-center py-10 text-slate-400">
        <LoadingSpinner class="h-8 w-8 text-primary-500 mb-3" />
        {{ $t('topicSelection.loadingIndexAndSrs') }}
    </div>

    <!-- Error -->
    <div v-else-if="store.dictionaryError && store.masterList.length === 0" class="my-4 text-center p-6 border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800 rounded-xl">
        <p class="font-bold text-red-600 dark:text-red-400 mb-2">{{ $t('topicSelection.errorLoadingDictionary') }}</p>
        <p class="text-sm text-red-500 dark:text-red-300 mb-4">{{ store.dictionaryError }}</p>
        <button @click="loadPage" class="px-5 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors shadow-sm">
            {{ $t('topicSelection.tryAgain') }}
        </button>
    </div>

    <!-- Main Content -->
    <div v-else-if="store.masterList.length > 0" class="space-y-6">

        <!-- 1. The review is what counts, so it comes first. -->
        <component
            :is="dueCards.length ? RouterLink : 'div'"
            v-bind="dueCards.length ? { to: { name: 'srsReview', params: { dictionaryPath } } } : {}"
            class="flex items-center gap-4 p-4 sm:p-5 rounded-2xl border transition-all duration-200 group"
            :class="dueCards.length
                ? 'bg-gradient-to-br from-amber-100 to-orange-50 dark:from-amber-900/40 dark:to-orange-900/20 border-amber-200 dark:border-amber-700 shadow-md hover:shadow-lg active:scale-[0.98]'
                : 'bg-slate-50 dark:bg-surface-800'"
        >
            <span class="p-2.5 rounded-full bg-white shrink-0" :class="dueCards.length ? 'dark:bg-amber-800 text-amber-500 dark:text-amber-200' : 'dark:bg-surface-700 text-slate-400'">
                <component :is="dueCards.length ? ClockIcon : CheckIcon" class="h-6 w-6" />
            </span>
            <span class="grow min-w-0">
                <span class="block text-lg font-bold leading-tight" :class="dueCards.length ? 'text-amber-900 dark:text-amber-100' : 'text-slate-700 dark:text-slate-200'">{{ $t('srsFastReview.title') }}</span>
                <span class="mt-0.5 block text-sm" :class="dueCards.length ? 'text-amber-800 dark:text-amber-200' : 'text-slate-500 dark:text-slate-400'">{{ dueText }}</span>
            </span>
            <template v-if="dueCards.length">
                <span class="text-3xl font-heading font-bold text-amber-600 dark:text-amber-400">{{ dueCards.length }}</span>
                <ChevronRightIcon class="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 group-hover:translate-x-1 transition-transform" />
            </template>
        </component>

        <!-- 2. More with the same words -->
        <LearningExercises v-if="cards.length" :dictionary-path="dictionaryPath" :cards="cards" @answered="loadCards" />

        <!-- 3. New words -->
        <div class="space-y-2.5">
             <h2 class="px-1 text-sm font-bold text-slate-600 dark:text-slate-300">{{ $t('topicSelection.newWords') }}</h2>
             <RouterLink
                :to="{ name: 'exploreTopic', params: { dictionaryPath: props.dictionaryPath, topicId: 'all' } }"
             class="flex items-center p-4 bg-gradient-to-r from-primary-500 to-indigo-600 rounded-xl shadow-md shadow-primary-500/25 text-white hover:shadow-lg hover:shadow-primary-500/35 hover:scale-[1.01] transition-all active:scale-[0.98] group"
            >
                <div class="p-2 bg-white/20 rounded-lg mr-4">
                    <RectangleStackIcon class="h-6 w-6 text-white" />
                </div>
                <div class="flex-grow">
                    <span class="text-lg font-bold block">{{ $t('topicSelection.allWords') }}</span>
                    <span class="text-xs text-primary-100 font-medium">
                        {{ $t('topicSelection.allWordsNew', { count: allWordsNoneCount }) }}
                    </span>
                </div>
                <ChevronRightIcon class="h-5 w-5 text-white/70 group-hover:text-white group-hover:translate-x-1 transition-all" />
            </RouterLink>


            <!-- Dynamic Grouped Topics -->
            <CollapsibleSection
                v-for="group in topicData.grouped"
                :key="group.key"
                :title="formatGroupKey(group.key)"
                :start-open="false"
                :header-class="SECTION_HEADER"
            >
                 <div class="grid gap-2 pt-2">
                    <RouterLink
                      v-for="topic in group.topics"
                      :key="topic.id"
                      :to="{ name: 'exploreTopic', params: { dictionaryPath: props.dictionaryPath, topicId: topic.id } }"
                      class="flex justify-between items-center p-3 bg-slate-50 dark:bg-surface-700/50 rounded-lg hover:bg-white dark:hover:bg-surface-700 border border-transparent hover:border-slate-200 dark:hover:border-slate-600 transition-all group"
                    >
                        <span class="text-sm font-semibold text-slate-700 dark:text-slate-200 capitalize group-hover:text-primary-600 dark:group-hover:text-primary-400">{{ topic.name }}</span>
                        <span class="text-xs font-medium text-slate-400 bg-white dark:bg-surface-800 px-2 py-1 rounded-md border border-slate-100 dark:border-slate-600 group-hover:border-primary-100 dark:group-hover:border-primary-900 transition-colors">
                            {{ topic.count }}
                        </span>
                    </RouterLink>
                 </div>
            </CollapsibleSection>

            <!-- Other Topics -->
            <CollapsibleSection
                v-if="topicData.other.length > 0"
                :title="$t('topicSelection.moreTopics', { count: topicData.other.length })"
                :start-open="false"
                :header-class="SECTION_HEADER"
            >
                 <div class="grid gap-2 pt-2">
                    <RouterLink
                      v-for="topic in topicData.other"
                      :key="topic.id"
                      :to="{ name: 'exploreTopic', params: { dictionaryPath: props.dictionaryPath, topicId: topic.id } }"
                      class="flex justify-between items-center p-3 bg-slate-50 dark:bg-surface-700/50 rounded-lg hover:bg-white dark:hover:bg-surface-700 border border-transparent hover:border-slate-200 dark:hover:border-slate-600 transition-all group"
                    >
                        <span class="text-sm font-semibold text-slate-700 dark:text-slate-200 capitalize group-hover:text-primary-600 dark:group-hover:text-primary-400">{{ topic.name }}</span>
                        <span class="text-xs font-medium text-slate-400 bg-white dark:bg-surface-800 px-2 py-1 rounded-md border border-slate-100 dark:border-slate-600">
                            {{ topic.count }}
                        </span>
                    </RouterLink>
                 </div>
            </CollapsibleSection>
        </div>

        <!-- 4. Statistics -->
        <div v-if="cards.length" class="space-y-2.5">
            <h2 class="px-1 text-sm font-bold text-slate-600 dark:text-slate-300">{{ $t('statistics.heading') }}</h2>
            <CollapsibleSection :title="$t('statistics.title')" :header-class="SECTION_HEADER" lazy>
                <LearningStats :cards="cards" />
            </CollapsibleSection>
        </div>
    </div>
     <div v-else-if="!store.isLoadingIndex && !store.dictionaryError" class="text-slate-500 mt-10 text-center italic">
        {{ $t('topicSelection.noWordsOrTopicsFound', { dict: dictionaryTitle || dictionaryPath }) }}
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
import { ref, watch, computed, defineAsyncComponent } from 'vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import LearningExercises from '@/components/learning/LearningExercises.vue';
import PageHeader from '@/components/layout/PageHeader.vue';
import PageWrapper from '@/components/layout/PageWrapper.vue';
import { useI18n } from 'vue-i18n';
import { RouterLink } from 'vue-router';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { db, getDueSrsCardsForSession } from '@/services/db';
import CollapsibleSection from '@/components/CollapsibleSection.vue';
import { ArrowPathIcon, CheckIcon, ChevronRightIcon, ClockIcon, RectangleStackIcon } from '@heroicons/vue/24/outline';
import type { SrsData } from '@/types';

// Only with the statistics open, because of the size of chart.js.
const LearningStats = defineAsyncComponent(() => import('@/components/learning/LearningStats.vue'));
const SECTION_HEADER = 'bg-white dark:bg-surface-800 border-slate-200 dark:border-slate-700 !text-sm !font-bold !py-3 !rounded-lg';

interface SimpleTopicInfo { id: string; name: string; count: number; }
interface TopicGroup {
  key: string;
  order: number;
  topics: SimpleTopicInfo[];
}

const props = defineProps<{ dictionaryPath: string }>();
const { t } = useI18n();

const store = useDictionaryStore();
const appStore = useAppStore();
const settingsStore = useSettingsStore();
const isLoadingCards = ref(true);
/** Every word kept for learning. */
const cards = ref<SrsData[]>([]);
/** What the review serves right now. */
const dueCards = ref<SrsData[]>([]);
const isRefreshing = computed(() => appStore.isCheckingForUpdates || appStore.isLoadingGlobalIndex);

const dictionaryTitle = computed(() => appStore.selectedDictionary?.message);

const dueText = computed(() => {
    if (!cards.value.length) return t('topicSelection.nothingKept');
    if (!dueCards.value.length) return t('topicSelection.allDone');
    const newCount = dueCards.value.filter(card => card.state === 'new').length;
    return newCount ? t('topicSelection.dueWithNew', { count: newCount }) : t('topicSelection.due');
});

const GROUP_CONFIG = computed(() => {
    return {
        'level': { order: 1, name: t('topicSelection.groups.level'), sorter: (a: SimpleTopicInfo, b: SimpleTopicInfo) => a.id.localeCompare(b.id) },
        'pos': { order: 2, name: t('topicSelection.groups.pos') },
        'etymology': { order: 3, name: t('topicSelection.groups.etymology') },
        'topic': { order: 4, name: t('topicSelection.groups.topic') },
        'register': { order: 5, name: t('topicSelection.groups.register') },
        'property': { order: 6, name: t('topicSelection.groups.property') },
    };
});

const allWordsNoneCount = computed(() => {
    if (store.isLoadingIndex || !store.masterList) return 0;
    return store.masterList.filter(entry => entry.metadata.state === 'NONE').length;
});

const topicData = computed(() => {
    const groups: Record<string, TopicGroup> = {};
    const otherTopics: SimpleTopicInfo[] = [];

    if (store.isLoadingIndex || !store.masterList || store.masterList.length === 0) {
        return { grouped: [], other: [] };
    }

    const topicsWithNewWords = store.masterList.filter(e => e.metadata.state === 'NONE');
    const topicCounts = new Map<string, number>();

    topicsWithNewWords.forEach(entry => {
        const allTags = new Set<string>(entry.tags || []);
        if (entry.part_of_speech) {
            allTags.add(`pos:${entry.part_of_speech}`);
        }
        allTags.forEach(tag => {
            topicCounts.set(tag, (topicCounts.get(tag) || 0) + 1);
        });
    });

    topicCounts.forEach((count, rawTag) => {
        if (!rawTag) return;
        const parts = rawTag.split(':');
        if (parts.length === 2) {
            const key = parts[0].trim();
            const value = parts[1].trim();
            if (!key || !value) return;

            if (!groups[key]) {
                 const config = (GROUP_CONFIG.value as Record<string, { order: number; name: string; sorter?: (a: SimpleTopicInfo, b: SimpleTopicInfo) => number }>)[key] || { order: 99, name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) };
                 groups[key] = { key, order: config.order, topics: [] };
            }
            groups[key].topics.push({ id: rawTag, name: value, count });
        } else {
            otherTopics.push({ id: rawTag, name: rawTag, count });
        }
    });
    
    Object.values(groups).forEach(group => {
        const sorter = (GROUP_CONFIG.value as Record<string, { order: number; name: string; sorter?: (a: SimpleTopicInfo, b: SimpleTopicInfo) => number }>)[group.key]?.sorter;
        group.topics.sort(sorter || ((a, b) => a.name.localeCompare(b.name)));
    });
    
    const sortedGroups = Object.values(groups).sort((a, b) => a.order - b.order);
    otherTopics.sort((a, b) => a.name.localeCompare(b.name));

    return { grouped: sortedGroups, other: otherTopics };
});

function formatGroupKey(key: string): string {
    return (GROUP_CONFIG.value as Record<string, { order: number; name: string; sorter?: (a: SimpleTopicInfo, b: SimpleTopicInfo) => number }>)[key]?.name || key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

async function loadCards() {
  const [all, due] = await Promise.all([
      db.srsData.where('dictionaryPath').equals(props.dictionaryPath).toArray(),
      getDueSrsCardsForSession(props.dictionaryPath, Date.now(), settingsStore.settings.newCardsPerDay),
  ]);
  cards.value = all;
  dueCards.value = due;
}

async function loadPage() {
  isLoadingCards.value = true;
  if (appStore.selectedDictionaryPath !== props.dictionaryPath) {
      appStore.selectDictionary(props.dictionaryPath);
  }
  if (store.currentDictionaryPath !== props.dictionaryPath || store.masterList.length === 0) {
      await store.loadDictionaryIndex(props.dictionaryPath);
  }
  try {
      await loadCards();
  } catch (error) {
      console.error('TopicSelectionView: the learning cards could not be read', error);
  } finally {
      isLoadingCards.value = false;
  }
}

async function refreshDictionaryList() {
  await appStore.checkForUpdates();
  await loadPage();
}

watch(() => props.dictionaryPath, loadPage, { immediate: true });
</script>