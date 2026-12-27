<template>
    <section>
        <h2 class="mb-2 px-1 text-sm font-bold text-slate-600 dark:text-slate-300">{{ $t('exercises.title') }}</h2>
        <div class="grid grid-cols-2 gap-2.5">
            <component
                :is="exercise.to ? RouterLink : 'button'"
                v-for="exercise in exercises"
                :key="exercise.name"
                v-bind="exercise.to ? { to: exercise.to } : { type: 'button', onClick: exercise.start }"
                class="flex items-start gap-2.5 p-3 rounded-xl text-left bg-white dark:bg-surface-800 border shadow-sm hover:border-primary-300 dark:hover:border-primary-600 transition-colors"
            >
                <component :is="exercise.icon" class="h-6 w-6 shrink-0" :class="exercise.color" aria-hidden="true" />
                <span class="min-w-0">
                    <span class="block text-sm font-bold leading-tight text-slate-800 dark:text-slate-100">{{ exercise.name }}</span>
                    <span class="mt-0.5 block text-xs leading-snug text-slate-500 dark:text-slate-400">{{ exercise.hint }}</span>
                </span>
            </component>
        </div>

        <!-- Stories opened on this device, newest first, so one stays reachable without its mail. -->
        <CollapsibleSection v-if="stories.length" :title="$t('exercises.stories', { count: stories.length })" class="mt-2.5">
            <ul class="divide-y divide-slate-100 dark:divide-slate-700">
                <li v-for="story in stories" :key="story.id">
                    <RouterLink :to="{ name: 'story', params: { id: story.id } }" class="flex items-baseline justify-between gap-3 py-2 text-slate-800 dark:text-slate-200 hover:text-primary-600">
                        <span class="font-medium">
                            {{ story.title }}
                            <span v-if="story.titleTranslation" class="font-normal text-slate-500 dark:text-slate-400">· {{ story.titleTranslation }}</span>
                        </span>
                        <span class="shrink-0 text-xs text-slate-400">{{ formatDate(story.createdAt) }}</span>
                    </RouterLink>
                </li>
            </ul>
        </CollapsibleSection>

        <PracticeStrugglingModal :show="openDialog === 'practice'" :dictionary-path="dictionaryPath" :srs-data="cards" @close="openDialog = null" @answered="$emit('answered')" />
        <LeechWordsModal :show="openDialog === 'leeches'" :dictionary-path="dictionaryPath" :srs-data="cards" @close="openDialog = null" />
    </section>
</template>

<script setup lang="ts">
import { computed, ref, type Component } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { ChatBubbleLeftRightIcon, EnvelopeIcon, ExclamationTriangleIcon, FireIcon, QuestionMarkCircleIcon, SpeakerWaveIcon } from '@heroicons/vue/24/outline';
import CollapsibleSection from '@/components/CollapsibleSection.vue';
import LeechWordsModal from '@/components/LeechWordsModal.vue';
import PracticeStrugglingModal from '@/components/PracticeStrugglingModal.vue';
import { pickPracticeWords } from '@/services/ai/practiceTextUtils';
import { hardestFirst, isLeech, isStrugglingCard } from '@/services/srsCards';
import { buildStoryMailto, listSavedStories } from '@/services/storyService';
import { useAppStore } from '@/stores/appStore';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useSettingsStore } from '@/stores/settingsStore';
import type { SrsData, WordEntry } from '@/types';

/** What can be done with the learner's words besides the review. */
const { dictionaryPath, cards } = defineProps<{ dictionaryPath: string; cards: SrsData[] }>();
defineEmits<{ (e: 'answered'): void }>();

const { t } = useI18n();
const appStore = useAppStore();
const settingsStore = useSettingsStore();
const dictionaryStore = useDictionaryStore();

const openDialog = ref<'practice' | 'leeches' | null>(null);
const stories = computed(() => listSavedStories(dictionaryPath));
const hardWords = computed(() => cards.filter(isStrugglingCard));
const leechCount = computed(() => cards.filter(isLeech).length);

interface Exercise {
    name: string;
    hint: string;
    icon: Component;
    color: string;
    to?: RouteLocationRaw;
    start?: () => void;
}

const exercises = computed(() => {
    const page = (name: string): RouteLocationRaw => ({ name, params: { dictionaryPath } });
    const list: (Exercise | false)[] = [
        hardWords.value.length > 0 && {
            name: t('practice.title'), hint: t('exercises.wordCount', { count: hardWords.value.length }, hardWords.value.length),
            icon: FireIcon, color: 'text-amber-500', start: () => { openDialog.value = 'practice'; },
        },
        { name: t('audioReview.pageTitle'), hint: t('exercises.listeningHint'), icon: SpeakerWaveIcon, color: 'text-indigo-500 dark:text-indigo-400', to: page('audioReview') },
        { name: t('listeningQuiz.pageTitle'), hint: t('exercises.quizHint'), icon: QuestionMarkCircleIcon, color: 'text-sky-500', to: page('listeningQuiz') },
        { name: t('conversation.pageTitle'), hint: t('exercises.conversationHint'), icon: ChatBubbleLeftRightIcon, color: 'text-emerald-500', to: page('conversation') },
        // Behind a setting, because that mailbox answers only senders its owner allowed. The owner's
        // PC writes and records the story and replies with a link to it.
        hardWords.value.length > 0 && !!settingsStore.settings.storyByMail && {
            name: t('exercises.story'), hint: t('exercises.storyHint'), icon: EnvelopeIcon, color: 'text-violet-500', start: orderStoryByMail,
        },
        leechCount.value > 0 && {
            name: t('leeches.title'), hint: t('exercises.leechHint', { count: leechCount.value }),
            icon: ExclamationTriangleIcon, color: 'text-rose-500', start: () => { openDialog.value = 'leeches'; },
        },
    ];
    return list.filter(exercise => exercise !== false);
});

/** Hardest first, each spelling once, not all of one part of speech — see pickPracticeWords. */
function orderStoryByMail() {
    const entriesById = new Map(dictionaryStore.masterList.map(entry => [entry.id, entry]));
    const words = pickPracticeWords([...hardWords.value]
        .sort(hardestFirst)
        .map(card => entriesById.get(card.wordId))
        // A card can outlive its index entry; drop those rather than mail a raw wordId.
        .filter((entry): entry is WordEntry => !!entry?.target?.headword)
        .map(entry => ({ headword: entry.target.headword, partOfSpeech: entry.part_of_speech })));
    if (words.length) window.location.href = buildStoryMailto(dictionaryPath, words);
}

function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString(appStore.currentLocale, { day: 'numeric', month: 'short' });
}
</script>
