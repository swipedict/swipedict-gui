<template>
  <PageWrapper size="3xl">
    <PageHeader
      :title="story?.title || $t('story.pageTitle')"
      :back-to="backTo"
      :back-label="$t('story.back')"
    />

    <p v-if="isLoading" class="text-sm text-gray-500 dark:text-slate-400 py-10 text-center">
      <LoadingSpinner class="h-5 w-5 text-primary-500 mr-2" />
      {{ $t('story.loading') }}
    </p>

    <p v-else-if="loadError" class="text-sm text-red-600 dark:text-red-400 text-center py-10">{{ loadError }}</p>

    <div v-else-if="story" class="space-y-4">
      <div class="text-center -mt-4">
        <p v-if="story.titleTranslation" class="text-sm text-gray-600 dark:text-slate-400">{{ story.titleTranslation }}</p>
        <p class="text-xs text-gray-400 dark:text-slate-500 mt-0.5">{{ createdLabel }}</p>
      </div>

      <p v-if="audioError" class="text-xs text-red-600 dark:text-red-400 text-center">{{ audioError }}</p>

      <!-- Lückentext: replaces the text while it runs, since the text would give every gap away. -->
      <StoryCloze
        v-if="mode === 'cloze'"
        :story="story"
        @play-line="i => playLine(i, true)"
        @stop-audio="stopPlayback"
        @close="closeCloze"
      />

      <template v-else>
      <!-- The words the mail asked for. Their uses are underlined in the text below. -->
      <div class="flex flex-wrap justify-center gap-1.5">
        <span
          v-for="word in story.words"
          :key="word"
          class="px-2 py-0.5 text-xs rounded-full border bg-green-50 dark:bg-green-950/40 border-green-300 dark:border-green-800 text-green-800 dark:text-green-300"
        >{{ word }}</span>
      </div>

      <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <button
          type="button"
          @click="playAll"
          class="btn-primary"
        >
          {{ isPlayingAll ? $t('story.stopAudio') : $t('story.playAll') }}
        </button>
        <button
          v-if="hasCloze"
          type="button"
          @click="openCloze"
          class="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition"
        >
          {{ $t('story.clozeButton') }}
        </button>
        <button
          type="button"
          @click="showAllTranslations = !showAllTranslations"
          class="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline"
        >
          {{ showAllTranslations ? $t('story.hideAll') : $t('story.showAll') }}
        </button>
      </div>

      <!-- One sentence per row; only the one being read lights up. -->
      <ol class="space-y-0.5 bg-white dark:bg-surface-900/50 rounded-xl border border-slate-100 dark:border-slate-700 p-2 sm:p-3">
        <li
          v-for="(line, i) in renderedLines"
          :key="i"
          class="rounded-lg border px-2 py-1.5 transition-colors"
          :class="speakingIndex === i
            ? 'bg-primary-50 dark:bg-primary-900/40 border-primary-300 dark:border-primary-800'
            : 'border-transparent'"
        >
          <p class="text-base flex items-start gap-1.5">
            <button
              type="button"
              @click="playLine(i)"
              class="mt-1 p-0.5 flex-shrink-0 text-primary-600 dark:text-primary-400 hover:text-primary-800 dark:hover:text-primary-200"
              :aria-label="$t('story.playLine')"
            >
              <svg v-if="speakingIndex === i" xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"></path></svg>
              <svg v-else xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
            </button>
            <!-- Text nodes only — this is model output, so never v-html. -->
            <span class="text-gray-900 dark:text-slate-100 break-words"><template
              v-for="(segment, s) in line.segments"
              :key="s"
            ><mark
              v-if="segment.isPracticeWord"
              class="bg-transparent font-semibold text-green-700 dark:text-green-300 underline decoration-green-400/60 decoration-2 underline-offset-2"
            >{{ segment.text }}</mark><template v-else>{{ segment.text }}</template></template></span>
          </p>
          <p
            v-if="showAllTranslations || revealed.has(i)"
            class="ml-7 mt-0.5 text-sm text-gray-600 dark:text-slate-400 break-words"
          >{{ line.translation }}</p>
          <button
            v-else
            type="button"
            @click="revealed.add(i)"
            class="ml-7 mt-0.5 text-xs text-gray-400 hover:text-primary-500"
          >{{ $t('story.reveal') }}</button>
        </li>
      </ol>
      </template>

      <div class="text-center">
        <p class="text-[10px] text-gray-400 dark:text-slate-500">{{ $t('story.disclaimer') }}</p>
        <ReportAiAnswer source="story" :content="`${story.title}\n${storyLink}`" :dictionary-path="story.dictionaryPath" />
      </div>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import { useI18n } from 'vue-i18n';
import PageWrapper from '@/components/layout/PageWrapper.vue';
import PageHeader from '@/components/layout/PageHeader.vue';
import { fetchStory, rememberStory, storyAudioUrl, StoryNotFoundError, type Story } from '@/services/storyService';
import { splitMarkedText } from '@/services/ai/practiceTextUtils';
import { buildClozeQuestions } from '@/services/quiz/storyCloze';
import StoryCloze from '@/components/quiz/StoryCloze.vue';
import ReportAiAnswer from '@/components/ai/ReportAiAnswer.vue';
import { stopAudio as stopWordAudio } from '@/composables/useAudioPlayer';
import { useAppStore } from '@/stores/appStore';

const props = defineProps<{ id: string }>();

const { t } = useI18n();
const appStore = useAppStore();

const story = ref<Story | null>(null);
const storyLink = computed(() => `${location.origin}/story/${props.id}`);
const isLoading = ref(true);
const loadError = ref<string | null>(null);
const showAllTranslations = ref(false);
const revealed = ref(new Set<number>());

/** Translations are stripped of markers too: older stories marked them by mistake. */
const renderedLines = computed(() => (story.value?.lines ?? []).map(line => ({
  ...line,
  segments: splitMarkedText(line.text),
  translation: line.translation.replace(/\[\[|\]\]/g, ''),
})));

// --- Lückentext ---
const mode = ref<'read' | 'cloze'>('read');
/** Needs two practised words at least, or there is nothing to choose between. */
const hasCloze = computed(() => !!story.value && buildClozeQuestions(story.value.lines).length > 0);

function openCloze() {
  stopPlayback();
  mode.value = 'cloze';
}

function closeCloze() {
  stopPlayback();
  mode.value = 'read';
}

const createdLabel = computed(() => story.value
  ? new Date(story.value.createdAt).toLocaleDateString(appStore.currentLocale, { day: 'numeric', month: 'long', year: 'numeric' })
  : '');

/** Back to the learning summary the story belongs to, when this device is registered. */
const backTo = computed(() => story.value?.dictionaryPath && appStore.isUserRegistered
  ? { name: 'topicSelection', params: { dictionaryPath: story.value.dictionaryPath } }
  : { name: 'root' });

async function load(id: string) {
  stopPlayback();
  mode.value = 'read';
  isLoading.value = true;
  loadError.value = null;
  story.value = null;
  revealed.value = new Set();
  try {
    story.value = await fetchStory(id);
    rememberStory(story.value);
  } catch (e: any) {
    loadError.value = e instanceof StoryNotFoundError ? t('story.notFound') : t('story.loadError', { error: e?.message ?? 'unknown error' });
  } finally {
    isLoading.value = false;
  }
}

// --- Playback: one Audio element, one sentence at a time ---
const speakingIndex = ref<number | null>(null);
const isPlayingAll = ref(false);
const audioError = ref<string | null>(null);
let audioEl: HTMLAudioElement | null = null;
/** Bumped by every stop, so a sentence still loading cannot start after "stop". */
let playToken = 0;

function stopPlayback() {
  playToken++;
  isPlayingAll.value = false;
  speakingIndex.value = null;
  if (audioEl) {
    audioEl.pause();
    audioEl = null;
  }
}

/** Plays one sentence; resolves when it ends, or false if a newer action took over. */
async function speakLine(index: number, token: number): Promise<boolean> {
  const line = story.value?.lines[index];
  if (!line) return token === playToken;
  speakingIndex.value = index;
  const el = new Audio(storyAudioUrl(story.value!.id, line.audio));
  audioEl = el;
  const ok = await new Promise<boolean>(resolve => {
    el.addEventListener('ended', () => resolve(true), { once: true });
    el.addEventListener('error', () => resolve(false), { once: true });
    el.play().catch(() => resolve(false));
  });
  if (!ok && token === playToken) audioError.value = t('story.audioError');
  if (audioEl === el) audioEl = null;
  return ok && token === playToken;
}

/** A second press on the playing line stops it — unless `fromStart`, which always restarts. */
async function playLine(index: number, fromStart = false) {
  if (!fromStart && speakingIndex.value === index && !isPlayingAll.value) {
    stopPlayback();
    return;
  }
  stopWordAudio();
  stopPlayback();
  audioError.value = null;
  const token = playToken;
  await speakLine(index, token);
  if (token === playToken) speakingIndex.value = null;
}

async function playAll() {
  if (isPlayingAll.value) {
    stopPlayback();
    return;
  }
  stopWordAudio();
  stopPlayback();
  audioError.value = null;
  const token = playToken;
  isPlayingAll.value = true;
  for (let i = 0; i < (story.value?.lines.length ?? 0); i++) {
    if (!await speakLine(i, token)) break;
  }
  if (token === playToken) {
    isPlayingAll.value = false;
    speakingIndex.value = null;
  }
}

// Last, not next to load(): `immediate` runs load at once, and load calls stopPlayback, which
// reads playToken — declared above, so it must exist before this line runs.
watch(() => props.id, load, { immediate: true });
onBeforeUnmount(stopPlayback);
</script>
