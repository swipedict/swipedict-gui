<template>
    <div class="lookup-view w-full sm:max-w-2xl sm:mx-auto px-3 sm:px-4 pt-4 sm:pt-6 pb-6 sm:pb-8">
        <PageHeader :title="$t('lookup.title')" />

        <!-- Search input -->
        <div class="relative mb-4">
            <MagnifyingGlassIcon class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 dark:text-slate-500 pointer-events-none" />
            <input
                ref="searchInput"
                v-model="query"
                type="search"
                autocomplete="off"
                autocapitalize="none"
                spellcheck="false"
                :placeholder="$t('lookup.placeholder')"
                class="w-full pl-10 pr-4 py-3 text-lg rounded-xl border border-gray-300 dark:border-slate-600
                       bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100
                       focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
        </div>

        <!-- Loading dictionary index -->
        <div v-if="dictionaryStore.isLoadingIndex" class="text-sm text-gray-500 dark:text-slate-400 italic text-center py-6">
            <LoadingSpinner class="h-6 w-6 text-blue-500 mr-2 mb-1" />
            <br>{{ $t('lookup.loadingIndex') }}
        </div>

        <!-- Results -->
        <ul v-else-if="results.length > 0" class="space-y-2">
            <li v-for="entry in results" :key="entry.id">
                <router-link
                    :to="{ name: 'detail', params: { dictionaryPath: dictionaryPath, wordId: entry.id } }"
                    class="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700
                           hover:border-primary-400 dark:hover:border-primary-500 transition-colors"
                >
                    <div class="flex-1 min-w-0">
                        <p class="font-semibold text-gray-900 dark:text-slate-100 truncate">
                            {{ entry.target.headword }}
                            <span v-if="entry.target.genus" class="ml-1 text-xs font-normal text-gray-500 dark:text-slate-400">({{ genusAbbreviation(entry.target.genus) }})</span>
                        </p>
                        <p class="text-sm text-gray-600 dark:text-slate-300 truncate">{{ entry.source.headword }}</p>
                    </div>
                    <p v-if="entry.target.pronunciation" class="hidden sm:block text-xs text-gray-400 dark:text-slate-500 italic shrink-0">
                        {{ entry.target.pronunciation }}
                    </p>
                    <button
                        type="button"
                        class="p-2 rounded-full text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-slate-700 shrink-0"
                        :title="$t('lookup.playAudio')"
                        @click.prevent.stop="playAudio(entry)"
                    >
                        <SpeakerWaveIcon class="w-5 h-5" />
                    </button>
                </router-link>
            </li>
        </ul>

        <p v-else-if="trimmedQuery" class="px-1 text-gray-600 dark:text-slate-300 break-words">{{ $t('lookup.noResults', { term: trimmedQuery }) }}</p>

        <!-- Empty state -->
        <p v-else class="text-center text-sm text-gray-400 dark:text-slate-500 py-8">
            {{ $t('lookup.hint') }}
        </p>

        <!-- AI enrichment. Only rendered when an OpenAI key is stored, and only fires on an
             explicit press — lookup is keystroke-driven, so auto-calling would bill per keystroke. -->
        <section v-if="isAiLookupAvailable && trimmedQuery" class="mt-4">
            <button
                v-if="!aiResult && !isAiLoading && (results.length > 0 || aiError)"
                type="button"
                @click="runAiLookup"
                class="w-full py-2.5 rounded-lg border border-primary-300 dark:border-primary-700 text-sm font-semibold
                       text-primary-700 dark:text-primary-300 hover:bg-primary-50 dark:hover:bg-slate-800 transition-colors"
            >
                {{ $t('lookup.aiExplain', { term: trimmedQuery }) }}
            </button>

            <p v-if="isAiLoading" class="text-center text-sm text-gray-500 dark:text-slate-400 py-3">
                <LoadingSpinner class="h-4 w-4 text-primary-500 mr-2" />
                {{ $t('lookup.aiLoading') }}
            </p>

            <p v-if="aiError" class="text-sm text-red-600 dark:text-red-400 text-center py-2">{{ aiError }}</p>

            <div v-if="aiResult" class="text-left px-3 py-4 rounded-xl bg-white dark:bg-slate-800 border border-primary-200 dark:border-primary-800 space-y-3">
                <div class="flex items-baseline justify-between gap-2">
                    <p class="font-semibold text-gray-900 dark:text-slate-100 break-words">
                        {{ aiResult.headword }}
                        <span v-if="aiResult.partOfSpeech" class="ml-1 text-xs font-normal text-gray-500 dark:text-slate-400">
                            {{ aiResult.partOfSpeech }}<span v-if="aiResult.genus">, {{ aiResult.genus }}</span>
                        </span>
                    </p>
                    <button type="button" @click="aiResult = null" class="text-xs text-gray-400 hover:text-gray-600 shrink-0">{{ $t('general.close') }}</button>
                </div>

                <p class="text-primary-700 dark:text-primary-300 font-medium break-words">{{ aiResult.translation }}</p>
                <p v-if="aiResult.meaning" class="text-sm text-gray-700 dark:text-slate-300 break-words">{{ aiResult.meaning }}</p>

                <ul v-if="aiResult.examples.length" class="space-y-1.5 pt-1 border-t border-gray-100 dark:border-slate-700">
                    <li v-for="(ex, i) in aiResult.examples" :key="i" class="text-sm">
                        <span class="text-gray-800 dark:text-slate-200 break-words">{{ ex.text }}</span>
                        <span class="block text-xs text-gray-500 dark:text-slate-400 break-words">{{ ex.translation }}</span>
                    </li>
                </ul>

                <p v-if="aiResult.notes" class="text-xs text-amber-700 dark:text-amber-400 break-words">{{ aiResult.notes }}</p>
                <div class="flex items-baseline justify-between gap-3">
                    <p class="text-[10px] text-gray-400 dark:text-slate-500">{{ $t('lookup.aiDisclaimer') }}</p>
                    <ReportAiAnswer source="lookup" :content="aiResultText" :dictionary-path="dictionaryPath" class="shrink-0" />
                </div>
            </div>
        </section>

        <!-- Nothing found: first where the answer is, in rows like the results, then noting the word down. -->
        <template v-if="isMissing">
            <section class="mt-6" aria-labelledby="lookup-online">
                <h2 id="lookup-online" class="px-1 mb-2 text-sm font-semibold text-gray-700 dark:text-slate-200">{{ $t('lookup.online') }}</h2>
                <ul class="rounded-xl bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 divide-y divide-gray-200 dark:divide-slate-700 overflow-hidden">
                    <li v-for="source in onlineSources" :key="source.name">
                        <a
                            :href="source.url"
                            target="_blank" rel="noopener noreferrer"
                            class="group flex items-center gap-3 p-3 hover:bg-primary-50 dark:hover:bg-slate-700/60 transition-colors
                                   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
                        >
                            <span class="flex-1 min-w-0">
                                <span class="block font-semibold text-gray-900 dark:text-slate-100">{{ source.name }}</span>
                                <span class="block text-sm text-gray-600 dark:text-slate-300">{{ source.offers }}</span>
                            </span>
                            <ArrowTopRightOnSquareIcon class="w-5 h-5 mx-2 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden="true" />
                        </a>
                    </li>
                </ul>
            </section>

            <p v-if="captureStore.isCaptured(trimmedQuery)" class="mt-6 px-1 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircleIcon class="w-5 h-5 shrink-0" />
                {{ $t('lookup.alreadyCaptured') }}
            </p>
            <section v-else class="mt-6" aria-labelledby="lookup-capture">
                <h2 id="lookup-capture" class="px-1 mb-2 text-sm font-semibold text-gray-700 dark:text-slate-200">{{ $t('lookup.captureTitle') }}</h2>
                <textarea
                    v-model="captureContext"
                    rows="2"
                    :placeholder="$t('lookup.captureContextPlaceholder')"
                    :aria-label="$t('lookup.captureContextPlaceholder')"
                    class="block w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-slate-700
                           bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-500 dark:placeholder-slate-400
                           focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                ></textarea>
                <button type="button" class="btn-secondary w-full mt-2" @click="captureCurrentTerm">
                    <span class="truncate">{{ $t('lookup.captureButton', { term: trimmedQuery }) }}</span>
                </button>
            </section>
        </template>

        <!-- Found something, but maybe not the word that was meant. -->
        <p v-else-if="results.length > 0" class="mt-4 text-center">
            <a
                :href="googleUrl"
                target="_blank" rel="noopener noreferrer"
                class="inline-flex max-w-full items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-primary-600 dark:text-primary-400 hover:underline"
            >
                <span class="truncate">{{ $t('lookup.searchGoogle', { term: trimmedQuery }) }}</span>
                <ArrowTopRightOnSquareIcon class="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
        </p>

        <!-- Captures link -->
        <p v-if="captureStore.captureCount > 0" class="text-center mt-6">
            <router-link :to="{ name: 'captures' }" class="text-sm text-primary-600 dark:text-primary-400 hover:underline">
                {{ $t('lookup.capturesLink', { count: captureStore.captureCount }) }}
            </router-link>
        </p>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, useTemplateRef } from 'vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useCaptureStore } from '@/stores/captureStore';
import { playSoundForItem } from '@/composables/useWordAudio';
import { normalizeSearchText, stripRomanianInflection, stripRomanianVerbMarker } from '@/utils/textUtils';
import emitter from '@/services/emitter';
import type { WordEntry, GrammaticalGenus } from '@/types';
import { useAppStore } from '@/stores/appStore';
import { lookupWordWithAi, type AiLookupResult } from '@/services/ai/aiLookupService';
import PageHeader from '@/components/layout/PageHeader.vue';
import ReportAiAnswer from '@/components/ai/ReportAiAnswer.vue';
import { MagnifyingGlassIcon, SpeakerWaveIcon, ArrowTopRightOnSquareIcon, CheckCircleIcon } from '@heroicons/vue/24/outline';

const props = defineProps<{ dictionaryPath: string }>();

const route = useRoute();
const router = useRouter();
const { t, locale } = useI18n();
const dictionaryStore = useDictionaryStore();
const captureStore = useCaptureStore();
const appStore = useAppStore();


const query = ref(typeof route.query.q === 'string' ? route.query.q : '');
const captureContext = ref('');
const searchInput = useTemplateRef('searchInput');
const trimmedQuery = computed(() => query.value.trim());
/** Dictionary metadata carries the pair as e.g. "de-ro". */
const languages = computed(() => {
    const [source = 'de', target = 'ro'] = (appStore.selectedDictionary?.type ?? 'de-ro').split('-');
    return [source, target] as const;
});

// --- Free sources on the web, opened in a tab of their own ---
/** The languages go with the word: without them Google takes "mare" for the English one. */
const googleUrl = computed(() => {
    const names = new Intl.DisplayNames([locale.value], { type: 'language' });
    const [source, target] = languages.value;
    return `https://www.google.com/search?q=${encodeURIComponent(`${trimmedQuery.value} ${names.of(target)} ${names.of(source)}`)}`;
});
const onlineSources = computed(() => [
    { name: 'Google', offers: t('lookup.offersGoogle'), url: googleUrl.value },
    { name: 'dexonline', offers: t('lookup.offersDexonline'), url: `https://dexonline.ro/definitie/${encodeURIComponent(trimmedQuery.value)}` },
    { name: 'Wiktionary', offers: t('lookup.offersWiktionary'), url: `https://ro.wiktionary.org/w/index.php?search=${encodeURIComponent(trimmedQuery.value)}` },
]);

// --- Optional AI enrichment ---
const aiResult = ref<AiLookupResult | null>(null);
/** For a report: everything the AI has said. */
const aiResultText = computed(() => aiResult.value ? [
    `${aiResult.value.headword} = ${aiResult.value.translation}`,
    aiResult.value.meaning,
    ...aiResult.value.examples.map(example => `${example.text} (${example.translation})`),
    aiResult.value.notes,
].filter(Boolean).join('\n') : '');
const aiError = ref<string | null>(null);
const isAiLoading = ref(false);

/** The whole feature is hidden unless the user has stored an OpenAI key in settings. */
const isAiLookupAvailable = computed(() => !!appStore.apiKeys?.openai);

// A result belongs to the term that produced it; clear it as soon as the query moves on.
watch(trimmedQuery, () => { aiResult.value = null; aiError.value = null; });

// Requests can finish out of order, so responses are stamped and only the newest may write.
// Without this, typing "abend" then "abendessen" can leave the panel showing "abend" whenever
// the first request happens to land second.
let aiRequestSeq = 0;

async function runAiLookup() {
    const term = trimmedQuery.value;
    const apiKey = appStore.apiKeys?.openai;
    if (!term || !apiKey) return;

    const seq = ++aiRequestSeq;
    isAiLoading.value = true;
    aiError.value = null;
    try {
        const [sourceLanguage, targetLanguage] = languages.value;
        const result = await lookupWordWithAi(apiKey, {
            term,
            sourceLanguage,
            targetLanguage,
            // Reuse whatever the user typed into the capture box; it disambiguates homonyms.
            context: captureContext.value.trim() || undefined,
        });
        if (seq !== aiRequestSeq) return; // superseded while in flight
        aiResult.value = result;
    } catch (error: any) {
        if (seq !== aiRequestSeq) return;
        aiError.value = t('lookup.aiError', { error: error?.message ?? 'unknown error' });
    } finally {
        // Only the newest request owns the spinner; an abandoned one must not clear it.
        if (seq === aiRequestSeq) isAiLoading.value = false;
    }
}

// Keep ?q= in the URL so lookups are shareable and the PWA share-target can land here.
watch(trimmedQuery, (q) => {
    router.replace({ query: q ? { q } : {} });
});

onMounted(async () => {
    searchInput.value?.focus();
    if (!captureStore.isLoaded) captureStore.loadCapturedWords();
    // The store's watcher only loads on dictionary *change*; on a fresh page load with
    // the dictionary already selected nothing fires, so load explicitly (same as WordListView).
    await dictionaryStore.loadDictionaryIndex(props.dictionaryPath);
});

async function captureCurrentTerm() {
    const term = trimmedQuery.value;
    if (!term) return;
    await captureStore.capture({ term, context: captureContext.value, dictionaryPath: props.dictionaryPath });
    captureContext.value = '';
    emitter.emit('show-notification', { message: t('lookup.captured', { term }), type: 'success', duration: 2500 });
}

const MAX_RESULTS = 50;

/**
 * Ranked matching, Romanian-first: exact hit beats stem hit beats prefix hit beats
 * substring hit. The stem comparison is what lets inflected book forms ("cainelui",
 * "plecase") find their citation-form entries ("caine", "a pleca").
 */
const results = computed<WordEntry[]>(() => {
    const qNorm = normalizeSearchText(trimmedQuery.value);
    if (!qNorm) return [];
    const qStem = stripRomanianInflection(qNorm);

    const ranked: Array<{ entry: WordEntry; rank: number }> = [];
    for (const entry of dictionaryStore.masterList) {
        // normalizedSearch is precomputed as "sourceNorm|targetNorm" at index load.
        const [srcNorm, tgtNorm] = (entry.normalizedSearch ?? '').split('|');
        if (srcNorm === undefined || tgtNorm === undefined) continue;
        const tgtBare = stripRomanianVerbMarker(tgtNorm);

        let rank: number | null = null;
        if (srcNorm === qNorm || tgtNorm === qNorm || tgtBare === qNorm) rank = 0;
        else if (qStem !== qNorm && (tgtBare === qStem || tgtBare.startsWith(qStem))) rank = 1;
        else if (srcNorm.startsWith(qNorm) || tgtNorm.startsWith(qNorm) || tgtBare.startsWith(qNorm)) rank = 2;
        else if (srcNorm.includes(qNorm) || tgtNorm.includes(qNorm)) rank = 3;

        if (rank !== null) ranked.push({ entry, rank });
    }

    ranked.sort((a, b) => a.rank - b.rank || a.entry.target.headword.length - b.entry.target.headword.length);
    return ranked.slice(0, MAX_RESULTS).map(r => r.entry);
});

const isMissing = computed(() => !!trimmedQuery.value && !dictionaryStore.isLoadingIndex && results.value.length === 0);

// --- Auto-lookup on a dictionary miss ---
// Fires only when the dictionary returned nothing, and only once typing settles. Words the
// dictionary can answer never reach OpenAI, so this costs one request per finished unknown word
// rather than one per keystroke.
const AI_AUTOLOOKUP_DELAY_MS = 600;
let autoLookupTimer: number | null = null;

function cancelPendingAutoLookup() {
    if (autoLookupTimer !== null) {
        clearTimeout(autoLookupTimer);
        autoLookupTimer = null;
    }
}

watch([trimmedQuery, results], ([term, entries]) => {
    cancelPendingAutoLookup();
    if (!isAiLookupAvailable.value) return;
    if (!term || entries.length > 0) return;
    autoLookupTimer = window.setTimeout(() => {
        autoLookupTimer = null;
        void runAiLookup();
    }, AI_AUTOLOOKUP_DELAY_MS);
});

onUnmounted(cancelPendingAutoLookup);

function genusAbbreviation(genus: GrammaticalGenus): string {
    return genus.charAt(0).toLowerCase();
}

function playAudio(entry: WordEntry) {
    playSoundForItem(entry, 'target', 'lookup-view');
}
</script>
