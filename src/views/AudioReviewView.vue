<template>
  <PageWrapper size="xl">
    <PageHeader
      :title="$t('audioReview.pageTitle')"
      :back-to="{ name: 'learningSummary', params: { dictionaryPath } }"
      :back-label="$t('audioReview.back')"
    />

    <div v-if="isLoading" class="text-center text-gray-500 p-10">
      <span class="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500"></span>
    </div>

    <p v-else-if="queue.length === 0" class="text-center text-gray-500 dark:text-slate-400 p-10">
      {{ $t('audioReview.empty') }}
    </p>

    <div v-else-if="isFinished" class="text-center space-y-4 p-10">
      <p class="text-lg font-semibold text-green-700 dark:text-green-400">{{ $t('audioReview.done') }}</p>
      <button @click="restart" class="px-5 py-2.5 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 text-sm font-semibold">
        {{ $t('audioReview.restart') }}
      </button>
    </div>

    <div v-else class="space-y-5" @click="releaseFocusAfterPointer">
      <!-- Progress through the session. -->
      <div>
        <div class="flex justify-between items-baseline text-xs text-gray-500 dark:text-slate-400 mb-1.5">
          <span class="font-mono">{{ $t('audioReview.progress', { current: cursor + 1, total: queue.length }) }}</span>
          <span v-if="skippedCount" class="text-amber-600 dark:text-amber-400">{{ $t('audioReview.skipped', { count: skippedCount }) }}</span>
        </div>
        <div class="h-1.5 rounded-full bg-gray-200 dark:bg-slate-700 overflow-hidden">
          <div class="h-full bg-indigo-500 transition-all duration-300" :style="{ width: `${((cursor + 1) / queue.length) * 100}%` }"></div>
        </div>
      </div>

      <!-- The word. Large enough to check at a glance without being the main channel. -->
      <div class="text-center py-8 px-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 min-h-[15rem] flex flex-col justify-center">
        <p class="text-4xl font-bold text-indigo-900 dark:text-indigo-100 break-words leading-tight">{{ currentItem?.headword ?? '…' }}</p>
        <p class="mt-2 text-xl text-indigo-700 dark:text-indigo-300 break-words">{{ currentItem?.translation }}</p>

        <!-- Which of this word's clips is sounding. -->
        <div v-if="clipCount" class="mt-5 flex justify-center gap-1.5">
          <span
            v-for="n in clipCount"
            :key="n"
            class="h-1.5 rounded-full transition-all"
            :class="n - 1 === clipIndex ? 'w-6 bg-indigo-500' : 'w-1.5 bg-indigo-300/60 dark:bg-indigo-700/60'"
          ></span>
        </div>

        <p v-if="currentClip" class="mt-4 text-sm text-indigo-800/80 dark:text-indigo-200/70 break-words min-h-[3rem]">
          <span class="inline-block px-2 py-0.5 mb-1 rounded-full bg-indigo-200/70 dark:bg-indigo-900/70 uppercase tracking-wide text-[10px] font-semibold">
            {{ $t(`audioReview.role.${currentClip.role}`) }}
          </span><br>
          {{ currentClip.text }}
        </p>
      </div>

      <div class="text-center">
        <button type="button" @click="openDetails" class="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm font-semibold text-gray-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
          {{ $t('general.details') }} <KeyHint pad="r" keyboard="O" class="ml-1" />
        </button>
      </div>

      <!-- Laid out as a d-pad so the arrow keys map onto it without thinking. -->
      <div class="grid grid-cols-3 grid-rows-3 gap-2.5 max-w-md mx-auto">
        <button @click="again" class="col-start-2 row-start-1 py-4 rounded-xl text-white font-bold shadow transition bg-slate-600 hover:bg-slate-700">
          <span class="block text-sm">{{ $t('audioReview.again') }}</span>
          <kbd class="block mt-0.5 text-[10px] font-normal opacity-70">↑</kbd>
        </button>

        <button @click="previous" :disabled="cursor === 0" class="col-start-1 row-start-2 py-4 rounded-xl text-white font-bold shadow transition bg-slate-600 hover:bg-slate-700 disabled:opacity-40">
          <span class="block text-sm">{{ $t('audioReview.previous') }}</span>
          <kbd class="block mt-0.5 text-[10px] font-normal opacity-70">←</kbd>
        </button>

        <!-- While stepping by key this is "next line"; there is nothing to pause. -->
        <button
          @click="primaryAction"
          class="col-start-2 row-start-2 py-4 rounded-xl text-white font-bold shadow transition"
          :class="[
            isRunning && !stepsByKey ? 'bg-rose-600 hover:bg-rose-700' : 'bg-green-600 hover:bg-green-700',
            { 'ring-4 ring-green-300 dark:ring-green-400/60': isWaitingForKey },
          ]"
        >
          <span v-if="isRunning && stepsByKey" class="block text-sm leading-7">{{ $t('audioReview.continue') }}</span>
          <span v-else class="block text-lg">{{ isRunning ? '❚❚' : '▶' }}</span>
          <KeyHint pad="a" keyboard="Space" class="mt-0.5" />
        </button>

        <button @click="next" class="col-start-3 row-start-2 py-4 rounded-xl text-white font-bold shadow transition bg-blue-600 hover:bg-blue-700">
          <span class="block text-sm">{{ $t('audioReview.next') }}</span>
          <kbd class="block mt-0.5 text-[10px] font-normal opacity-70">→</kbd>
        </button>

        <button @click="skip" class="col-start-2 row-start-3 py-4 rounded-xl text-white font-bold shadow transition bg-amber-600 hover:bg-amber-700">
          <span class="block text-sm">{{ $t('audioReview.skip') }}</span>
          <kbd class="block mt-0.5 text-[10px] font-normal opacity-70">↓</kbd>
        </button>
      </div>

      <!-- Buttons, not a select: a focused select would swallow the Space that means "go on". -->
      <div class="max-w-md mx-auto text-center">
        <p id="pause-label" class="text-xs font-semibold text-gray-600 dark:text-slate-300 mb-1.5">{{ $t('audioReview.pauseLabel') }}</p>
        <div class="flex flex-wrap justify-center gap-1.5" role="group" aria-labelledby="pause-label">
          <button
            v-for="option in PAUSE_OPTIONS"
            :key="option"
            type="button"
            @click="setPause(option)"
            :aria-pressed="pause === option"
            class="px-3 py-1.5 rounded-full border text-xs font-semibold transition"
            :class="pause === option
              ? 'bg-indigo-600 border-indigo-600 text-white'
              : 'border-slate-300 dark:border-slate-600 text-gray-700 dark:text-slate-300 hover:border-indigo-400'"
          >{{ pauseText(option) }}</button>
        </div>
        <p v-if="stepsByKey" class="mt-1.5 text-xs text-gray-500 dark:text-slate-400">{{ $t('audioReview.pauseKeyHint') }}</p>
      </div>

      <p class="text-xs text-center text-gray-500 dark:text-slate-400 max-w-md mx-auto">{{ $t('audioReview.skipHint') }}</p>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
import { ref, computed, onActivated, onDeactivated, onMounted, onUnmounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useSettingsStore } from '@/stores/settingsStore';
import type { AudioReviewPause } from '@/types';
import { db } from '@/services/db';
import { isStrugglingCard } from '@/services/srsService';
import { useDictionaryIndexReady } from '@/composables/useDictionaryIndexReady';
import { stopAudio as stopWordAudio } from '@/composables/useAudioPlayer';
import { usePageKeys } from '@/composables/usePageKeys';
import { buildWordAudio, createClipPlayer, type Clip, type WordAudioItem } from '@/services/audioReviewService';
import KeyHint from '@/components/KeyHint.vue';
import PageWrapper from '@/components/layout/PageWrapper.vue';
import PageHeader from '@/components/layout/PageHeader.vue';

const props = defineProps<{ dictionaryPath: string }>();

const router = useRouter();
const { ensureIndexLoaded } = useDictionaryIndexReady();

const { t } = useI18n();
const settingsStore = useSettingsStore();

/** Silence after each line. Even the shortest keeps a word from running into its translation. */
const PAUSE_OPTIONS: AudioReviewPause[] = [0.5, 2, 4, 8, 'key'];
const pause = computed(() => settingsStore.settings.audioReviewPause);
const stepsByKey = computed(() => pause.value === 'key');

function setPause(option: AudioReviewPause) {
    // Not updateSetting: its "settings saved" toast would pop up mid-session.
    settingsStore.updateSettings({ audioReviewPause: option });
}

function pauseText(option: AudioReviewPause): string {
    if (option === 'key') return t('audioReview.pauseKey');
    return option < 1 ? t('audioReview.pauseShort') : t('audioReview.pauseSeconds', { seconds: option });
}

const isLoading = ref(true);
const queue = ref<string[]>([]);
const cursor = ref(0);
const currentItem = ref<WordAudioItem | null>(null);
const currentClip = ref<Clip | null>(null);
const clipIndex = ref(0);
const isRunning = ref(false);
const isFinished = ref(false);
const skippedCount = ref(0);

const clipCount = computed(() => currentItem.value?.clips.length ?? 0);

const player = createClipPlayer();
/** Every control press invalidates the run in flight; the loop checks this and bows out. */
let runToken = 0;

function halt() {
    runToken++;
    clearTimeout(gapTimer);
    armGap = null;
    goOn = null;
    isWaitingForKey.value = false;
    player.stop();
    isRunning.value = false;
}

/** Ends the line or the gap in progress. Null when there is nothing to end. */
let goOn: (() => void) | null = null;
/** (Re)starts the gap in progress with the current setting; null outside a gap. */
let armGap: (() => void) | null = null;
let gapTimer = 0;
const isWaitingForKey = ref(false);

/** Plays one line. Resolves true if the learner went on before it was over. */
function playLine(clip: Clip): Promise<boolean> {
    return new Promise(resolve => {
        goOn = () => { player.stop(); resolve(true); };
        player.play(clip).then(() => resolve(false));
    });
}

/** The silence after a line: a timer, or open-ended until a key press calls goOn. */
function gap(): Promise<void> {
    return new Promise(resolve => {
        const finish = () => {
            clearTimeout(gapTimer);
            armGap = null;
            goOn = null;
            isWaitingForKey.value = false;
            resolve();
        };
        goOn = finish;
        armGap = () => {
            clearTimeout(gapTimer);
            isWaitingForKey.value = pause.value === 'key';
            if (pause.value !== 'key') gapTimer = window.setTimeout(finish, pause.value * 1000);
        };
        armGap();
    });
}

// Changing the pause during one applies to it, so leaving "wait for a key" does not leave it stuck.
watch(pause, () => armGap?.());

/**
 * Reads the queue aloud from `index` onwards until it runs out or a control interrupts.
 *
 * One loop rather than a chain of callbacks: the sequence is genuinely linear, and the token
 * check after every await is what makes the buttons feel instant — a press abandons the run
 * at the next boundary instead of waiting for the current word to finish.
 */
async function runFrom(index: number) {
    halt();
    const token = ++runToken;

    if (index >= queue.value.length) {
        isFinished.value = true;
        return;
    }

    isRunning.value = true;
    cursor.value = index;
    currentClip.value = null;

    while (index < queue.value.length) {
        if (token !== runToken) return;
        cursor.value = index;
        currentClip.value = null;
        clipIndex.value = 0;

        const item = await buildWordAudio(props.dictionaryPath, queue.value[index]);
        if (token !== runToken) return;
        currentItem.value = item;

        const clips = item?.clips ?? [];
        for (let i = 0; i < clips.length; i++) {
            if (token !== runToken) return;
            clipIndex.value = i;
            currentClip.value = clips[i];
            const wentOn = await playLine(clips[i]);
            if (token !== runToken) return;
            goOn = null;
            const isLastLine = i === clips.length - 1 && index === queue.value.length - 1;
            // Going on early already says "ready for the next line", so no gap on top.
            if (!wentOn && !isLastLine) await gap();
        }
        index++;
    }

    if (token !== runToken) return;
    isRunning.value = false;
    isFinished.value = true;
}

function next() {
    runFrom(cursor.value + 1);
}

function previous() {
    runFrom(Math.max(0, cursor.value - 1));
}

function again() {
    runFrom(cursor.value);
}

/** Drops the word from this session entirely — unlike Next, it will not come round again. */
function skip() {
    if (queue.value.length === 0) return;
    queue.value.splice(cursor.value, 1);
    skippedCount.value++;
    // The removal shifted the next word into this slot, so the cursor stays where it is.
    runFrom(cursor.value);
}

function togglePlay() {
    if (isRunning.value) halt();
    else runFrom(cursor.value);
}

/** A button clicked with the mouse keeps the focus, and Enter would then press it again instead
 *  of going on. Clicks made from the keyboard have detail 0 and keep their focus. */
function releaseFocusAfterPointer(event: MouseEvent) {
    if (event.detail > 0) (document.activeElement as HTMLElement | null)?.blur();
}

/** The big middle button, Space, Enter and a controller's A: next line when stepping by key,
 *  otherwise play/pause. */
function primaryAction() {
    if (isRunning.value && stepsByKey.value) goOn?.();
    else togglePlay();
}

function restart() {
    isFinished.value = false;
    runFrom(0);
}

/** The session waits meanwhile (App.vue keeps this page) and goes on with the same word. */
function openDetails() {
    router.push({ name: 'detail', params: { dictionaryPath: props.dictionaryPath, wordId: queue.value[cursor.value] } });
}

let resumeOnReturn = false;
onDeactivated(() => {
    resumeOnReturn = isRunning.value;
    halt();
    stopWordAudio();
});
onActivated(() => {
    if (resumeOnReturn) runFrom(cursor.value);
    resumeOnReturn = false;
});

/**
 * Keyboard control, mapped onto the d-pad above.
 *
 * The real reason this matters beyond convenience: a key press counts as a user gesture, so
 * driving the session from the keyboard satisfies the autoplay and speech-synthesis policies
 * that would otherwise silence a run started any other way.
 */
function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    // Never swallow typing, even though this page has no fields today.
    const target = event.target as HTMLElement | null;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (isLoading.value || isFinished.value || queue.value.length === 0) return;
    // A real Enter on a focused button or link presses that. A controller's Enter cannot (it is
    // synthetic), so there it always means the main action.
    if (event.key === 'Enter' && event.isTrusted && target?.closest('a, button')) return;

    const action: Record<string, () => void> = {
        ' ': primaryAction,
        Spacebar: primaryAction,
        Enter: primaryAction,
        ArrowLeft: previous,
        ArrowRight: next,
        ArrowUp: again,
        ArrowDown: skip,
        r: again,
        R: again,
        s: skip,
        S: skip,
        // p plays in the word lists too, so a controller's play button works on both pages.
        p: primaryAction,
        P: primaryAction,
        o: openDetails,
        O: openDetails,
    };

    const handler = action[event.key];
    if (!handler) return;
    // Space scrolls the page and the arrows move focus; both would fight the session.
    event.preventDefault();
    // Holding the key down must not race through the lines or flicker between play and pause.
    if (event.repeat && handler === primaryAction) return;
    handler();
}

usePageKeys(onKeydown);

onMounted(async () => {
    try {
        // Nothing else on this route loads the index, and the queue needs headwords, not wordIds.
        await ensureIndexLoaded(props.dictionaryPath);
        const cards = await db.srsData.where('dictionaryPath').equals(props.dictionaryPath).toArray();
        queue.value = cards
            .filter(isStrugglingCard)
            // Hardest first: most lapses, then lowest ease as the tiebreak — the same order the
            // practice queue uses, so both modes agree on what "worst" means.
            .sort((a, b) => (b.lapses - a.lapses) || (a.easeFactor - b.easeFactor))
            .map(card => card.wordId);
    } finally {
        isLoading.value = false;
    }
});

// Leaving the page must not leave a voice talking in the background.
onUnmounted(() => {
    halt();
    stopWordAudio();
});
</script>
