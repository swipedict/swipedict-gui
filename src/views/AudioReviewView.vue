<template>
  <PageWrapper size="xl">
    <PageHeader
      :title="$t('audioReview.pageTitle')"
      :back-to="{ name: 'topicSelection', params: { dictionaryPath } }"
      :back-label="$t('topicSelection.title')"
    />

    <div
      v-if="queues.hard.length || queues.recent.length"
      class="mb-3 flex flex-wrap justify-center gap-1.5"
      role="group"
      :aria-label="$t('audioReview.wordsLabel')"
      @click="releaseFocusAfterPointer"
    >
      <button
        v-for="option in WORD_OPTIONS"
        :key="option"
        type="button"
        @click="chooseWords(option)"
        :disabled="!queues[option].length"
        :aria-pressed="words === option"
        :class="[PILL, words === option ? PILL_ON : PILL_OFF]"
      >{{ wordsText(option) }}</button>
    </div>

    <div v-if="isLoading" class="text-center text-gray-500 p-10">
      <LoadingSpinner class="h-8 w-8 text-blue-500" />
    </div>

    <p v-else-if="queue.length === 0" class="text-center text-gray-500 dark:text-slate-400 p-10">
      {{ $t('audioReview.empty') }}
    </p>

    <div v-else-if="isFinished" class="text-center space-y-4 p-10">
      <p class="text-lg font-semibold text-green-700 dark:text-green-400">{{ $t('audioReview.done') }}</p>
      <button @click="restart" class="btn-primary">
        {{ $t('audioReview.restart') }} <KeyHint pad="a" keyboard="Enter" class="ml-1" />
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

      <!-- The word. Large enough to check at a glance without being the main channel. What is
           being said stands out from the rest. -->
      <div class="text-center pt-6 pb-4 px-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 flex flex-col">
        <p class="text-4xl font-bold text-indigo-900 dark:text-indigo-100 break-words leading-tight transition-opacity" :class="dimUnlessSaid(0, 'original')" :lang="word?.pairs[0].original?.lang">{{ word?.headword ?? '…' }}</p>
        <p class="mt-2 text-xl text-indigo-700 dark:text-indigo-300 break-words transition-opacity" :class="dimUnlessSaid(0, 'translation')" :lang="word?.pairs[0].translation?.lang">{{ word?.translation }}</p>

        <!-- The space is kept free, so that the word does not jump when an example appears. -->
        <div class="mt-4 pt-3 min-h-[8.25rem] border-t border-indigo-200/70 dark:border-indigo-900/60">
          <template v-if="example && line">
            <p class="text-[11px] font-semibold text-indigo-700/80 dark:text-indigo-300/80">{{ $t('audioReview.exampleOf', { current: line.pair, total: exampleCount }) }}</p>
            <p class="mt-1 text-lg leading-snug font-medium text-indigo-950 dark:text-indigo-50 break-words transition-opacity" :class="dimUnlessSaid(line.pair, 'original')" :lang="example.original?.lang">{{ example.original?.text }}</p>
            <p v-if="isTranslationShown" class="mt-1 text-base leading-snug text-indigo-700 dark:text-indigo-300 break-words transition-opacity" :class="dimUnlessSaid(line.pair, 'translation')" :lang="example.translation?.lang">{{ example.translation?.text }}</p>
          </template>
        </div>
      </div>

      <!-- In the middle and around it a d-pad: the arrow keys and a gamepad's cross map onto it
           without thinking. In its corners what a gamepad has letters for. -->
      <div class="grid grid-cols-3 gap-2.5 max-w-md mx-auto">
        <button
          v-for="control in controls"
          :key="control.pad"
          type="button"
          @click="control.act"
          :disabled="control.disabled"
          class="min-h-[4rem] px-1 py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-sm font-bold leading-tight transition disabled:opacity-40"
          :class="[control.look, { 'ring-4 ring-indigo-300 dark:ring-indigo-400/60': heldControls.has(control.pad) || (control.pad === 'a' && isWaitingForKey) }]"
        >
          <component :is="control.icon" v-if="control.icon" class="h-7 w-7" aria-hidden="true" />
          <span :class="{ 'sr-only': control.icon }">{{ control.label }}</span>
          <KeyHint :pad="control.pad" :keyboard="control.key" />
        </button>
      </div>

      <div class="text-center empty:hidden"><PocketModeButton :without-pad="!stepsByKey" /></div>

      <!-- How it reads by itself. -->
      <div class="max-w-md mx-auto text-center">
        <p id="pause-label" class="text-xs font-semibold text-gray-600 dark:text-slate-300 mb-1.5">{{ $t('audioReview.pauseLabel') }}</p>
        <div class="flex flex-wrap justify-center gap-1.5" role="group" aria-labelledby="pause-label">
          <button
            v-for="option in PAUSE_OPTIONS"
            :key="option"
            type="button"
            @click="reading.pause = option"
            :aria-pressed="reading.pause === option"
            :class="[PILL, reading.pause === option ? PILL_ON : PILL_OFF]"
          >{{ pauseText(option) }}</button>
        </div>
        <p v-if="stepsByKey" class="mt-1.5 text-xs text-gray-500 dark:text-slate-400">{{ $t('audioReview.pauseKeyHint') }}</p>
        <div class="mt-4 flex items-center justify-center gap-2.5">
          <label for="examples-select" class="text-xs font-semibold text-gray-600 dark:text-slate-300">{{ $t('audioReview.examplesLabel') }}</label>
          <select id="examples-select" v-model="reading.examples" @change="releaseSelect" class="setting-select w-auto! py-2!">
            <option v-for="option in EXAMPLE_OPTIONS" :key="option" :value="option">{{ examplesText(option) }}</option>
          </select>
        </div>
      </div>

      <p class="text-xs text-center text-gray-500 dark:text-slate-400 max-w-md mx-auto">{{ $t('audioReview.skipHint') }}</p>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
import { ref, computed, reactive, onActivated, onDeactivated, onMounted, onUnmounted, watch, type Component } from 'vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { PauseIcon, PlayIcon } from '@heroicons/vue/24/solid';
import { useSettingsStore } from '@/stores/settingsStore';
import { db } from '@/services/db';
import { hardestFirst, isStrugglingCard, lastLearned } from '@/services/srsCards';
import { useDictionaryIndexReady } from '@/composables/useDictionaryIndexReady';
import { stopAudio as stopWordAudio } from '@/composables/useAudioPlayer';
import { usePageKeys } from '@/composables/usePageKeys';
import { usePocketExercise } from '@/composables/usePocketExercise';
import { createClipPlayer, spokenWord, withExamples, type WordAudioItem } from '@/services/audioReviewService';
import { lineAfter, linesToRead, type Clip, type Line } from '@/services/spokenLines';
import { EXAMPLE_OPTIONS, PAUSE_OPTIONS, WORD_OPTIONS, loadListeningSettings, saveListeningSettings, takeHandOver, type ListeningSettings } from '@/services/listeningSettings';
import { announce } from '@/services/announce';
import { heldControls } from '@/services/gamepadService';
import { isPocketModeOn } from '@/services/pocketMode';
import type { PadControl } from '@/services/controllerLayout';
import type { SrsData } from '@/types';
import KeyHint from '@/components/KeyHint.vue';
import PocketModeButton from '@/components/PocketModeButton.vue';
import PageWrapper from '@/components/layout/PageWrapper.vue';
import PageHeader from '@/components/layout/PageHeader.vue';

const props = defineProps<{ dictionaryPath: string }>();

const PILL = 'px-3 py-1.5 rounded-full border text-xs font-semibold transition disabled:opacity-40';
const PILL_ON = 'bg-indigo-600 border-indigo-600 text-white';
const PILL_OFF = 'border-slate-300 dark:border-slate-600 text-gray-700 dark:text-slate-300 hover:border-indigo-400';

const router = useRouter();
const { ensureIndexLoaded } = useDictionaryIndexReady();

const { t } = useI18n();

/** How it reads by itself: the silence after each line and the examples per word. */
const reading = reactive(loadListeningSettings(useSettingsStore().settings.audioReviewPause));
watch(reading, saveListeningSettings);
const stepsByKey = computed(() => reading.pause === 'key');

function pauseText(option: ListeningSettings['pause']): string {
    if (option === 'key') return t('audioReview.pauseKey');
    return option < 1 ? t('audioReview.pauseShort') : t('audioReview.pauseSeconds', { seconds: option });
}

function examplesText(option: ListeningSettings['examples']): string {
    return option === 0 ? t('audioReview.examplesNone') : option === 'all' ? t('audioReview.examplesAll') : String(option);
}

type Words = ListeningSettings['words'];
/** What there is to read, as of opening the page. */
const queues = ref<Record<Words, string[]>>({ hard: [], recent: [] });
const isRecentToday = ref(false);
const words = ref<Words>(reading.words);

function wordsText(option: Words): string {
    const name = option === 'hard' ? 'wordsHard' : isRecentToday.value ? 'wordsToday' : 'wordsRecent';
    return t(`audioReview.${name}`, { count: queues.value[option].length });
}

const isLoading = ref(true);
const queue = ref<string[]>([]);
const cursor = ref(0);
const word = ref<WordAudioItem | null>(null);
/** What is read of it by itself. More or fewer examples count at once: lines come or go at the end. */
const lines = computed(() => linesToRead(word.value?.pairs ?? [], reading.examples));
/** The line being said, or the last one that was. */
const line = ref<Line | null>(null);
const isSpeaking = ref(false);
/** An example's translation stays hidden until it is said: first try to understand the sentence. */
const isTranslationShown = ref(false);
/** Where reading goes on within the word: the line it was stopped in, or the one after a line asked for. */
let nextLine = 0;
const isRunning = ref(false);
const isFinished = ref(false);
const skippedCount = ref(0);

const exampleCount = computed(() => Math.max(0, (word.value?.pairs.length ?? 0) - 1));
const example = computed(() => (line.value?.pair ? word.value?.pairs[line.value.pair] : undefined));

function dimUnlessSaid(pair: number, side: Line['side']): string {
    const said = line.value;
    return isSpeaking.value && said && (said.pair !== pair || said.side !== side) ? 'opacity-50' : '';
}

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
    isSpeaking.value = false;
    isRunning.value = false;
}

/** Ends the line or the gap in progress. Null when there is nothing to end. */
let goOn: (() => void) | null = null;
/** (Re)starts the gap in progress with the current setting; null outside a gap. */
let armGap: (() => void) | null = null;
let gapTimer = 0;
const isWaitingForKey = ref(false);

/** Says one line. Resolves true if the learner went on before it was over. */
async function say(what: Line): Promise<boolean> {
    const clip: Clip | undefined = word.value?.pairs[what.pair]?.[what.side];
    if (!clip) return true;
    const token = runToken;
    if (what.pair !== line.value?.pair) isTranslationShown.value = false;
    if (what.side === 'translation') isTranslationShown.value = true;
    line.value = what;
    isSpeaking.value = true;
    const wentOn = await new Promise<boolean>(resolve => {
        goOn = () => { player.stop(); resolve(true); };
        player.play(clip).then(() => resolve(false));
    });
    if (token === runToken) {
        goOn = null;
        isSpeaking.value = false;
    }
    return wentOn;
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
            isWaitingForKey.value = reading.pause === 'key';
            if (reading.pause !== 'key') gapTimer = window.setTimeout(finish, reading.pause * 1000);
        };
        armGap();
    });
}

// Changing the pause during one applies to it, so leaving "wait for a key" does not leave it stuck.
watch(() => reading.pause, () => armGap?.());

let examplesLoaded: Promise<void> = Promise.resolve();

/** Puts a word on the page without reading it. Resolves once its examples are there, too: false if
 *  a button was pressed meanwhile. */
async function showWord(index: number): Promise<boolean> {
    const token = runToken;
    cursor.value = index;
    if (word.value?.wordId !== queue.value[index]) {
        const shown = spokenWord(queue.value[index]);
        word.value = shown;
        line.value = null;
        nextLine = 0;
        examplesLoaded = !shown ? Promise.resolve() : withExamples(shown, props.dictionaryPath).then(complete => {
            if (word.value?.wordId === complete.wordId) word.value = complete;
        });
    }
    await examplesLoaded;
    return token === runToken;
}

/**
 * Reads the queue aloud from a word (and one of its lines) onwards until it runs out or a control
 * interrupts.
 *
 * One loop rather than a chain of callbacks: the sequence is genuinely linear, and the token
 * check after every await is what makes the buttons feel instant — a press abandons the run
 * at the next boundary instead of waiting for the current word to finish.
 */
async function runFrom(index: number, fromLine = 0) {
    halt();
    const token = runToken;
    isRunning.value = true;

    for (; index < queue.value.length; index++, fromLine = 0) {
        if (!await showWord(index)) return;
        for (nextLine = fromLine; nextLine < lines.value.length;) {
            const wentOn = await say(lines.value[nextLine]);
            if (token !== runToken) return;
            nextLine++;
            const isLastLine = nextLine >= lines.value.length && index === queue.value.length - 1;
            // Going on early already says "ready for the next line", so no gap on top.
            if (wentOn || isLastLine) continue;
            await gap();
            if (token !== runToken) return;
        }
    }

    isRunning.value = false;
    isFinished.value = true;
    if (isPocketModeOn.value) announce(t('audioReview.done'));
}

/** Says one line because it was asked for. Reading stops there and goes on with the line after it. */
function sayOnRequest(what: Line) {
    if (!word.value?.pairs[what.pair]?.[what.side]) return;
    halt();
    nextLine = lineAfter(lines.value, what);
    say(what);
}

/** The last line once more. While the queue is being read it carries on from there. */
function hearAgain() {
    const last = line.value ?? { pair: 0, side: 'original' };
    const index = lines.value.findIndex(({ pair, side }) => pair === last.pair && side === last.side);
    if (isRunning.value && index >= 0) runFrom(cursor.value, index);
    else sayOnRequest(last);
}

/** The first example, then one after the other, and round again. */
function nextExample() {
    if (exampleCount.value) sayOnRequest({ pair: (line.value?.pair ?? 0) % exampleCount.value + 1, side: 'original' });
}

const otherSide = computed<Line['side']>(() => (line.value?.side === 'translation' ? 'original' : 'translation'));
/** The same in the other language: the word or the example said last. */
function otherLanguage() {
    sayOnRequest({ pair: line.value?.pair ?? 0, side: otherSide.value });
}

function next() {
    runFrom(cursor.value + 1);
}

function previous() {
    runFrom(Math.max(0, cursor.value - 1));
}

function fromTheTop() {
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
    else runFrom(cursor.value, nextLine);
}

/** A button clicked with the mouse keeps the focus, and Enter would then press it again instead
 *  of going on. Clicks made from the keyboard have detail 0 and keep their focus. */
function releaseFocusAfterPointer(event: MouseEvent) {
    // Not the dropdown: that would close it again.
    if (event.detail > 0 && !(event.target instanceof HTMLSelectElement)) (document.activeElement as HTMLElement | null)?.blur();
}

/** The dropdown gives the keys back once something is chosen, unless it was reached with Tab. */
function releaseSelect(event: Event) {
    const select = event.target as HTMLSelectElement;
    if (!select.matches(':focus-visible')) select.blur();
}

/** The big middle button, Space, Enter and a controller's A: next line when stepping by key,
 *  otherwise play/pause. */
function primaryAction() {
    if (isRunning.value && stepsByKey.value) goOn?.();
    else togglePlay();
}

/** The other words, read from the start if the first ones were being read. */
function chooseWords(option: Words) {
    reading.words = option;
    if (option === words.value) return;
    const wasRunning = isRunning.value;
    showWords(option);
    if (wasRunning) runFrom(0);
}

function showWords(option: Words) {
    halt();
    words.value = option;
    queue.value = [...queues.value[option]];
    skippedCount.value = 0;
    isFinished.value = false;
    if (queue.value.length) void showWord(0);
}

function restart() {
    isFinished.value = false;
    runFrom(0);
}

/** The session waits meanwhile (App.vue keeps this page) and goes on with the same word. */
function openDetails() {
    router.push({ name: 'detail', params: { dictionaryPath: props.dictionaryPath, wordId: queue.value[cursor.value] } });
}

interface Control {
    pad: PadControl;
    key: string;
    label: string;
    act: () => void;
    look: string;
    icon?: Component;
    disabled?: boolean;
}

/** Row by row. */
const controls = computed<Control[]>(() => {
    const corner = 'bg-indigo-100 text-indigo-900 hover:bg-indigo-200 dark:bg-indigo-900/50 dark:text-indigo-100 dark:hover:bg-indigo-900/80';
    const arm = 'text-white shadow bg-slate-600 hover:bg-slate-700';
    const steps = isRunning.value && stepsByKey.value;
    const pauses = isRunning.value && !stepsByKey.value;
    return [
        { pad: 'x', key: 'P', label: t('audioReview.hearAgain'), act: hearAgain, look: corner },
        { pad: 'up', key: '↑', label: t('audioReview.fromTheTop'), act: fromTheTop, look: arm },
        { pad: 'y', key: 'E', label: t('audioReview.example'), act: nextExample, look: corner, disabled: !exampleCount.value },

        { pad: 'left', key: '←', label: t('audioReview.previous'), act: previous, look: arm, disabled: cursor.value === 0 },
        // While stepping by key this is "next line"; there is nothing to pause.
        {
            pad: 'a', key: 'Enter', act: primaryAction,
            label: steps ? t('audioReview.continue') : pauses ? t('audioReview.pause') : t('audioReview.play'),
            icon: steps ? undefined : pauses ? PauseIcon : PlayIcon,
            look: `text-white shadow ${pauses ? 'bg-rose-600 hover:bg-rose-700' : 'bg-green-600 hover:bg-green-700'}`,
        },
        { pad: 'right', key: '→', label: t('audioReview.next'), act: next, look: arm },

        { pad: 'b', key: 'T', label: otherSide.value === 'translation' ? t('audioReview.translation') : t('audioReview.original'), act: otherLanguage, look: corner },
        { pad: 'down', key: '↓', label: t('audioReview.skip'), act: skip, look: arm },
        { pad: 'r', key: 'O', label: t('general.details'), act: openDetails, look: corner },
    ];
});

let resumeOnReturn = false;
onDeactivated(() => {
    resumeOnReturn = isRunning.value;
    halt();
    stopWordAudio();
});
onActivated(() => {
    if (resumeOnReturn) runFrom(cursor.value, nextLine);
    resumeOnReturn = false;
});

/**
 * Keyboard and gamepad control; `controls` shows which is which.
 *
 * The real reason this matters beyond convenience: a key press counts as a user gesture, so
 * driving the session from the keyboard satisfies the autoplay and speech-synthesis policies
 * that would otherwise silence a run started any other way.
 */
const KEYS: Record<string, () => void> = {
    enter: primaryAction, ' ': primaryAction, spacebar: primaryAction,
    arrowleft: previous, arrowright: next, arrowup: fromTheTop, arrowdown: skip,
    p: hearAgain, padx: hearAgain, padselect: hearAgain,
    e: nextExample, pady: nextExample,
    t: otherLanguage, padb: otherLanguage,
    r: fromTheTop, s: skip, o: openDetails,
};

function onKeydown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    // The dropdown has its own use for keys. A gamepad cannot operate it, so its buttons still count.
    if (target?.tagName === 'SELECT' && event.isTrusted) return;
    if (isLoading.value || queue.value.length === 0) return;

    const handler = isFinished.value ? { enter: restart, ' ': restart }[event.key.toLowerCase()] : KEYS[event.key.toLowerCase()];
    if (!handler) return;
    // A real Enter on a focused button or link presses that, and so does a gamepad's on the one it
    // has highlighted. Any other Enter means the main action.
    const chosen = target?.closest<HTMLElement>('a, button');
    if (event.key === 'Enter' && chosen && (event.isTrusted || chosen.dataset.padFocus !== undefined)) return;
    // Space scrolls the page and the arrows move focus; both would fight the session.
    event.preventDefault();
    // Only stepping through the words may be held down; anything else would race or flicker.
    if (event.repeat && handler !== previous && handler !== next) return;
    handler();
}

usePageKeys(onKeydown);
usePocketExercise({
    isActive: () => queue.value.length > 0 && !isFinished.value,
    runsByItself: () => isRunning.value && !stepsByKey.value,
    onPocketed: () => { if (!isRunning.value) runFrom(cursor.value, nextLine); },
});

onMounted(async () => {
    try {
        // Nothing else on this route loads the index, and the queue needs headwords, not wordIds.
        await ensureIndexLoaded(props.dictionaryPath);
        const cards = await db.srsData.where('dictionaryPath').equals(props.dictionaryPath).toArray();
        const inOrder = (some: SrsData[]) => [...some].sort(hardestFirst).map(card => card.wordId);
        const recent = lastLearned(cards);
        queues.value = { hard: inOrder(cards.filter(isStrugglingCard)), recent: inOrder(recent) };
        isRecentToday.value = recent.some(card => new Date(card.lastReviewDate!).toDateString() === new Date().toDateString());
    } finally {
        isLoading.value = false;
    }
    const isHandedOver = takeHandOver();
    const other: Words = reading.words === 'hard' ? 'recent' : 'hard';
    showWords(isHandedOver ? 'recent' : queues.value[reading.words].length ? reading.words : other);
    if (isHandedOver && queue.value.length) {
        stopWordAudio(); // the review saying that it is over
        runFrom(0);
    }
});

// Leaving the page must not leave a voice talking in the background.
onUnmounted(() => {
    halt();
    stopWordAudio();
});
</script>
