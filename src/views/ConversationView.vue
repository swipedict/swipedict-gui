<template>
  <PageWrapper size="xl">
    <PageHeader
      :title="$t('conversation.pageTitle')"
      :back-to="{ name: 'topicSelection', params: { dictionaryPath } }"
      :back-label="$t('topicSelection.title')"
    />

    <div class="space-y-5">
      <!-- The in-app call runs on the learner's own OpenAI key; the ChatGPT route below does not. -->
      <div v-if="!apiKey" class="text-center space-y-3 p-5 rounded-2xl border border-gray-200 dark:border-slate-700">
        <p class="text-sm text-gray-600 dark:text-slate-300">{{ $t('conversation.noKey') }}</p>
        <RouterLink :to="{ name: 'settings' }" class="btn-primary">
          {{ $t('conversation.openSettings') }}
        </RouterLink>
      </div>

      <!-- Before the call: what happens, which words come up, and where the voice goes. -->
      <section
        v-if="apiKey && (state.status === 'idle' || state.status === 'error')"
        class="space-y-4 p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60"
      >
        <p class="text-gray-800 dark:text-slate-200">{{ $t('conversation.intro', { language: targetDisplayName }) }}</p>

        <div v-if="words.length">
          <p class="text-xs font-semibold text-emerald-800 dark:text-emerald-300">{{ $t('conversation.wordsHeading') }}</p>
          <div class="flex flex-wrap gap-1.5 mt-1.5">
            <span
              v-for="word in words"
              :key="word"
              class="px-2 py-0.5 text-xs rounded-full border bg-white dark:bg-slate-800 border-emerald-200 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200"
            >{{ word }}</span>
          </div>
        </div>

        <p class="text-xs text-gray-500 dark:text-slate-400">{{ $t('conversation.privacy') }}</p>
        <p v-if="startError" class="text-sm text-red-600 dark:text-red-400">{{ startError }}</p>

        <button
          type="button"
          @click="start"
          :disabled="isPreparing"
          class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow transition disabled:opacity-50"
        >
          {{ startError ? $t('general.tryAgain') : $t('conversation.start') }}
        </button>
      </section>

      <!-- During the call. Sticky so the controls stay in reach as the transcript grows. -->
      <section
        v-if="isActive"
        class="sticky top-2 z-10 flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-2xl border border-gray-200 dark:border-slate-700 bg-white/95 dark:bg-[#0d0d26]/95 backdrop-blur shadow-sm"
        aria-live="polite"
      >
        <span class="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white" :class="orb.color">
          <span v-if="orb.pulse" class="absolute inset-0 rounded-full animate-ping opacity-40" :class="orb.color"></span>
          <svg v-if="micMuted" xmlns="http://www.w3.org/2000/svg" class="relative h-6 w-6" viewBox="0 0 24 24" fill="currentColor"><path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"/></svg>
          <svg v-else xmlns="http://www.w3.org/2000/svg" class="relative h-6 w-6" viewBox="0 0 24 24" fill="currentColor"><path d="M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/></svg>
        </span>

        <div class="flex-grow min-w-0">
          <p class="font-semibold text-gray-900 dark:text-slate-100 truncate">{{ statusText }}</p>
          <p class="text-xs text-gray-500 dark:text-slate-400 font-mono">{{ elapsedLabel }} · {{ costLabel }}</p>
        </div>

        <button
          type="button"
          @click="toggleMute"
          :aria-pressed="micMuted"
          :disabled="state.status === 'connecting'"
          class="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition disabled:opacity-50"
        >
          {{ micMuted ? $t('conversation.unmute') : $t('conversation.mute') }}
        </button>
        <button
          type="button"
          @click="end('user')"
          class="px-3 py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white transition"
        >
          {{ $t('conversation.end') }}
        </button>
      </section>

      <!-- Most API errors are not fatal: the call carries on, so this is a note, not a stop. -->
      <p v-if="state.error && isActive" class="text-xs text-amber-700 dark:text-amber-400">{{ state.error }}</p>

      <!-- Transcript. Model output, so text nodes only. -->
      <ol v-if="state.turns.length" class="space-y-2.5">
        <li
          v-for="turn in state.turns"
          :key="turn.id"
          class="flex"
          :class="turn.role === 'learner' ? 'justify-end' : 'justify-start'"
        >
          <div
            class="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm"
            :class="turn.role === 'learner'
              ? 'bg-emerald-600 text-white rounded-br-md'
              : 'bg-gray-100 dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-bl-md'"
          >
            <p class="break-words">
              <template v-if="turn.text">{{ turn.text }}</template>
              <span v-else-if="turn.final" class="italic opacity-75">{{ $t('conversation.notUnderstood') }}</span>
              <span v-else class="opacity-75">…</span>
            </p>
            <template v-if="turn.role === 'tutor' && turn.text && turn.final">
              <p v-if="translations.get(turn.id)?.shown" class="mt-1 text-xs italic text-gray-600 dark:text-slate-400 break-words">
                {{ translations.get(turn.id)?.text }}
              </p>
              <div class="mt-1 flex flex-wrap gap-x-4">
                <button
                  type="button"
                  @click="toggleTranslation(turn)"
                  :disabled="translations.get(turn.id)?.loading"
                  class="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline disabled:opacity-60"
                >{{ translationLabel(turn) }}</button>
                <ReportAiAnswer source="conversation" :content="turn.text" :dictionary-path="dictionaryPath" />
              </div>
            </template>
          </div>
        </li>
      </ol>
      <div ref="transcriptEnd" aria-hidden="true"></div>

      <!-- After the call -->
      <section v-if="state.status === 'ended'" class="text-center space-y-3 pt-2">
        <p class="text-sm text-gray-600 dark:text-slate-300">
          {{ $t('conversation.ended', { answers: $t('conversation.answers', answerCount), duration: elapsedLabel, cost: costLabel }) }}
        </p>
        <p v-if="endReasonText" class="text-xs text-amber-700 dark:text-amber-400">{{ endReasonText }}</p>
        <button
          type="button"
          @click="start"
          class="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow text-sm font-semibold"
        >
          {{ $t('conversation.again') }}
        </button>
      </section>

      <!-- The free route: hand a ready tutor prompt to ChatGPT and talk there, in its own voice
           mode. No API cost and no key needed — but the transcript lives in ChatGPT, not here.
           A plain link, so opening the tab is never caught by a popup blocker; the copy starts
           in the same click, before the new tab takes focus (the clipboard needs both). -->
      <section
        v-if="!isActive && !isPreparing"
        class="space-y-3 p-5 rounded-2xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800/40"
      >
        <h2 class="font-semibold text-gray-900 dark:text-slate-100">{{ $t('conversation.chatgpt.title') }}</h2>
        <p class="text-sm text-gray-600 dark:text-slate-300">{{ $t('conversation.chatgpt.explain') }}</p>
        <a
          :href="CHATGPT_URL"
          target="_blank"
          rel="noopener noreferrer"
          @click="copyChatGptPrompt"
          class="block w-full text-center py-3 rounded-xl bg-gray-900 hover:bg-black dark:bg-slate-100 dark:hover:bg-white text-white dark:text-gray-900 font-semibold shadow transition"
        >{{ $t('conversation.chatgpt.button') }}</a>
        <p v-if="chatGptCopy === 'copied'" class="text-sm text-emerald-700 dark:text-emerald-400">{{ $t('conversation.chatgpt.copied') }}</p>
        <p v-else-if="chatGptCopy === 'failed'" class="text-sm text-amber-700 dark:text-amber-400">{{ $t('conversation.chatgpt.copyFailed') }}</p>
        <button
          type="button"
          @click="showChatGptPrompt = !showChatGptPrompt"
          class="text-xs font-semibold text-primary-600 dark:text-primary-400 hover:underline"
        >{{ showChatGptPrompt ? $t('conversation.chatgpt.hidePrompt') : $t('conversation.chatgpt.showPrompt') }}</button>
        <textarea
          v-if="showChatGptPrompt"
          readonly
          rows="10"
          :value="chatGptPrompt"
          @focus="($event.target as HTMLTextAreaElement).select()"
          class="w-full text-xs p-2.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-900 text-gray-800 dark:text-slate-200"
        ></textarea>
      </section>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '@/stores/appStore';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { db } from '@/services/db';
import { hardestFirst, isStrugglingCard } from '@/services/srsCards';
import { useDictionaryIndexReady } from '@/composables/useDictionaryIndexReady';
import { stopAudio as stopWordAudio } from '@/composables/useAudioPlayer';
import { languageName, pickPracticeWords } from '@/services/ai/practiceTextUtils';
import {
  buildRealtimeSession, openingInstructions, CONVERSATION_TOPICS, REALTIME_PRICING, type TutorSetup,
} from '@/services/ai/conversationPrompt';
import { applyRealtimeEvent, createConversationState, type ConversationTurn } from '@/services/ai/conversationState';
import { connectRealtime, type RealtimeConnection } from '@/services/ai/realtimeConnection';
import { translateLine } from '@/services/ai/aiTranslate';
import PageWrapper from '@/components/layout/PageWrapper.vue';
import PageHeader from '@/components/layout/PageHeader.vue';
import ReportAiAnswer from '@/components/ai/ReportAiAnswer.vue';
import type { WordEntry } from '@/types';

const props = defineProps<{ dictionaryPath: string }>();

const { t, locale } = useI18n();
const appStore = useAppStore();
const store = useDictionaryStore();
const { ensureIndexLoaded } = useDictionaryIndexReady();

/** No learner speech for this long ends the call: background noise or a forgotten tab must
 *  not keep a paid session open. */
const IDLE_LIMIT_MS = 2 * 60 * 1000;
/** Hard stop per conversation, well inside OpenAI's 60-minute session limit. */
const SESSION_LIMIT_MS = 30 * 60 * 1000;

type EndReason = 'user' | 'idle' | 'limit' | 'dropped';
interface Translation { text?: string; loading?: boolean; failed?: boolean; shown?: boolean }

const state = reactive(createConversationState());
const words = ref<string[]>([]);
const isPreparing = ref(true);
const startError = ref<string | null>(null);
const endReason = ref<EndReason | null>(null);
const micMuted = ref(false);
const elapsedMs = ref(0);
const translations = reactive(new Map<string, Translation>());
const transcriptEnd = ref<HTMLElement | null>(null);

const apiKey = computed(() => appStore.apiKeys?.openai);
const languages = computed(() => {
  const [source = 'de', target = 'ro'] = (appStore.selectedDictionary?.type ?? 'de-ro').split('-');
  return { source, target };
});
/** A language named in the UI's language — "Rumänisch" on a German screen. */
function displayLanguage(code: string): string {
  try {
    return new Intl.DisplayNames([locale.value], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}
const targetDisplayName = computed(() => displayLanguage(languages.value.target));

// --- The free ChatGPT route ---
const CHATGPT_URL = 'https://chatgpt.com/';
const chatGptCopy = ref<'idle' | 'copied' | 'failed'>('idle');
const showChatGptPrompt = ref(false);
/** In the UI language, so the learner can read what they paste. Same rules as the in-app tutor. */
const chatGptPrompt = computed(() => {
  const prompt = t('conversation.chatgpt.prompt', {
    language: targetDisplayName.value,
    learner: displayLanguage(languages.value.source),
  });
  return words.value.length
    ? `${prompt}\n\n${t('conversation.chatgpt.promptWords', { words: words.value.join(', ') })}`
    : prompt;
});

function copyChatGptPrompt() {
  const failed = () => { chatGptCopy.value = 'failed'; showChatGptPrompt.value = true; };
  if (!navigator.clipboard?.writeText) { failed(); return; }
  navigator.clipboard.writeText(chatGptPrompt.value).then(() => { chatGptCopy.value = 'copied'; }, failed);
}

const ACTIVE = ['connecting', 'listening', 'learnerSpeaking', 'thinking', 'tutorSpeaking'];
const isActive = computed(() => ACTIVE.includes(state.status));
const statusText = computed(() => micMuted.value && state.status === 'listening'
  ? t('conversation.status.muted')
  : t(`conversation.status.${state.status}`));
const answerCount = computed(() => state.turns.filter(turn => turn.role === 'learner').length);
const elapsedLabel = computed(() => {
  const seconds = Math.floor(elapsedMs.value / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
});
const costLabel = computed(() => `≈ $${state.estimatedCostUsd.toFixed(state.estimatedCostUsd < 0.1 ? 3 : 2)}`);
const endReasonText = computed(() => {
  if (endReason.value === 'idle') return t('conversation.endedIdle', { minutes: IDLE_LIMIT_MS / 60000 });
  if (endReason.value === 'limit') return t('conversation.endedLimit', { minutes: SESSION_LIMIT_MS / 60000 });
  if (endReason.value === 'dropped') return t('conversation.endedDropped');
  return '';
});
/** Whose turn it is, at a glance: green = learner, amber = thinking, indigo = tutor. */
const orb = computed(() => {
  if (micMuted.value) return { color: 'bg-gray-400 dark:bg-slate-600', pulse: false };
  switch (state.status) {
    case 'listening': return { color: 'bg-emerald-500', pulse: true };
    case 'learnerSpeaking': return { color: 'bg-emerald-600', pulse: true };
    case 'thinking': return { color: 'bg-amber-500', pulse: false };
    case 'tutorSpeaking': return { color: 'bg-indigo-500', pulse: true };
    default: return { color: 'bg-gray-400 dark:bg-slate-600', pulse: true };
  }
});

let connection: RealtimeConnection | null = null;
let microphone: MediaStream | null = null;
let audioElement: HTMLAudioElement | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
let startedAt = 0;
let lastLearnerActivityAt = 0;
/** Bumped by every start and end; an await that returns to a different value bows out. */
let runToken = 0;

function releaseMedia() {
  microphone?.getTracks().forEach(track => track.stop());
  microphone = null;
  if (audioElement) {
    audioElement.pause();
    audioElement.srcObject = null;
    audioElement = null;
  }
}

function handleEvent(event: any) {
  applyRealtimeEvent(state, event, REALTIME_PRICING);
  if (event?.type === 'input_audio_buffer.speech_started') lastLearnerActivityAt = Date.now();
}

function tick() {
  const now = Date.now();
  elapsedMs.value = now - startedAt;
  if (elapsedMs.value >= SESSION_LIMIT_MS) end('limit');
  else if (state.status !== 'learnerSpeaking' && now - lastLearnerActivityAt > IDLE_LIMIT_MS) end('idle');
}

async function start() {
  if (!apiKey.value || isActive.value) return;
  const token = ++runToken;

  stopWordAudio();
  Object.assign(state, createConversationState());
  translations.clear();
  startError.value = null;
  endReason.value = null;
  micMuted.value = false;
  elapsedMs.value = 0;
  state.status = 'connecting';
  // Created inside the click, so the browser lets it play the tutor without another gesture.
  audioElement = new Audio();
  audioElement.autoplay = true;

  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no getUserMedia'), { name: 'NotFoundError' });
    const mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (token !== runToken) { mic.getTracks().forEach(track => track.stop()); return; }
    microphone = mic;

    const setup: TutorSetup = {
      targetLanguage: languageName(languages.value.target),
      learnerLanguage: languageName(languages.value.source),
      targetCode: languages.value.target,
      words: words.value,
      topic: CONVERSATION_TOPICS[Math.floor(Math.random() * CONVERSATION_TOPICS.length)],
    };
    const opened = await connectRealtime({
      apiKey: apiKey.value,
      session: buildRealtimeSession(setup),
      microphone: mic,
      audioElement,
      onEvent: handleEvent,
      onDisconnect: () => end('dropped'),
    });
    // Ended, restarted or left the page while connecting.
    if (token !== runToken) { opened.close(); return; }

    connection = opened;
    state.status = 'thinking';
    // The tutor opens; otherwise both sides would wait for the other.
    connection.send({ type: 'response.create', response: { instructions: openingInstructions(setup) } });
    startedAt = lastLearnerActivityAt = Date.now();
    ticker = setInterval(tick, 1000);
  } catch (error: any) {
    if (token !== runToken) return;
    releaseMedia();
    state.status = 'error';
    startError.value = error?.name === 'NotAllowedError' ? t('conversation.micDenied')
      : error?.name === 'NotFoundError' ? t('conversation.noMic')
      : t('conversation.error', { error: error?.message ?? 'unknown error' });
  }
}

function end(reason: EndReason) {
  if (!isActive.value) return;
  runToken++;
  connection?.close();
  connection = null;
  releaseMedia();
  if (ticker) clearInterval(ticker);
  ticker = null;
  if (startedAt) elapsedMs.value = Date.now() - startedAt;
  // Whatever was still arriving is as complete as it will get.
  for (const turn of state.turns) turn.final = true;
  state.status = 'ended';
  endReason.value = reason;
}

function toggleMute() {
  micMuted.value = !micMuted.value;
  microphone?.getAudioTracks().forEach(track => { track.enabled = !micMuted.value; });
}

function translationLabel(turn: ConversationTurn): string {
  const entry = translations.get(turn.id);
  if (entry?.loading) return t('conversation.translating');
  if (entry?.failed) return t('conversation.translateError');
  return entry?.shown ? t('conversation.hideTranslation') : t('conversation.translate');
}

/** On demand: only a line the learner did not catch is worth paying to translate. */
async function toggleTranslation(turn: ConversationTurn) {
  const existing = translations.get(turn.id);
  if (existing?.text) { existing.shown = !existing.shown; return; }
  if (existing?.loading || !apiKey.value) return;

  translations.set(turn.id, { loading: true });
  const entry = translations.get(turn.id)!;
  try {
    entry.text = await translateLine(apiKey.value, turn.text, languageName(languages.value.target), languageName(languages.value.source));
    entry.shown = true;
    entry.failed = false;
  } catch {
    entry.failed = true;
  } finally {
    entry.loading = false;
  }
}

// Keep the newest line in view as the conversation grows.
watch(
  () => [state.turns.length, state.turns[state.turns.length - 1]?.text],
  () => nextTick(() => transcriptEnd.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })),
);

onMounted(async () => {
  try {
    // The words come from the same "struggling" set as the practice queue and the stories.
    await ensureIndexLoaded(props.dictionaryPath);
    const cards = await db.srsData.where('dictionaryPath').equals(props.dictionaryPath).toArray();
    const entriesById = new Map(store.masterList.map(entry => [entry.id, entry]));
    words.value = pickPracticeWords(cards
      .filter(isStrugglingCard)
      .sort(hardestFirst)
      .map(card => entriesById.get(card.wordId))
      .filter((entry): entry is WordEntry => !!entry?.target?.headword)
      .map(entry => ({ headword: entry.target.headword, partOfSpeech: entry.part_of_speech })));
  } finally {
    isPreparing.value = false;
  }
});

// Leaving the page must hang up: an open call keeps the microphone live and keeps billing.
onUnmounted(() => {
  end('user');
  runToken++;
  releaseMedia();
});
</script>
