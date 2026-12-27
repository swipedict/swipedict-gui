<template>
    <GenericWordListView
        ref="genericListRef"
        :list-items="srsWordEntriesForGenericList"
        :load-more-function="() => {}" 
        :is-loading-more="false"
        :is-loading-initial="isLoadingInitialData"
        :all-loaded="true" 
        :face-behavior-config="srsFaceBehaviorConfig"
        :initial-face-type="FaceType.SRS_QUESTION"
        :list-key-prefix="`srsList-${currentDictionaryPath}`"
        :grid-class-name="'srs-card-grid'"
        :item-height="'150px'" 
        :get-srs-data-for-item="getSrsDataForCard"
        :empty-list-message="srsCompletionMessage"
        @card-action="handleCardActionFromManagedCardDirect"
        @request-hint="handleHintRequestFromManagedCard"
    >
        <template #header>
            <div class="w-full px-3 sm:px-4 pt-2 pb-2 sticky top-0 z-20 border-b border-slate-200 dark:border-slate-700
                        bg-white/80 dark:bg-surface-900/80 backdrop-blur-md supports-[backdrop-filter]:bg-white/70">
                <div class="flex items-center gap-2">
                    <BackButton :to="{ name: 'topicSelection', params: { dictionaryPath: currentDictionaryPath } }" class="shrink-0">{{ $t('topicSelection.title') }}</BackButton>
                    <h1 class="text-lg sm:text-xl font-heading font-bold text-slate-800 dark:text-slate-100 truncate min-w-0">
                        {{ $t('srsFastReview.title') }}
                    </h1>
                </div>
                <p class="text-xs text-slate-400 dark:text-slate-500 text-center mt-1">
                {{ $t('srsFastReview.remainingCardsOfInitial', { count: displayedCardsSrs.length, initialCount: initialCardCount }) }}
                <span v-if="newCardsShownInSession > 0"> | {{ $t('srsFastReview.newCardsInSession', { count: newCardsShownInSession }) }}</span>
                </p>
                <div class="mt-1.5 text-center empty:hidden"><PocketModeButton /></div>
            </div>
        </template>
        <template #empty-actions>
             <div class="mt-5 space-y-3" v-if="!isLoadingInitialData && !loadError">
                <template v-if="isFinished">
                    <button @click="listen" class="btn-primary">
                        <SpeakerWaveIcon class="h-5 w-5" /> {{ $t('srsFastReview.listen') }} <KeyHint pad="a" keyboard="Enter" class="ml-1" />
                    </button>
                    <p class="text-xs">{{ $t('srsFastReview.listenHint') }}</p>
                </template>
                <RouterLink :to="{ name: 'topicSelection', params: { dictionaryPath: currentDictionaryPath } }" class="btn-secondary">
                    {{ $t('srsFastReview.moreExercises') }}
                </RouterLink>
             </div>
             <div v-if="loadError" class="mt-2 text-sm text-red-600">
                {{ $t('srsFastReview.errorLoadingSession', { error: loadError }) }}
             </div>
        </template>
    </GenericWordListView>
</template>


<script setup lang="ts">
import { ref, computed, onMounted, nextTick, watch } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { SpeakerWaveIcon } from '@heroicons/vue/24/outline';
import GenericWordListView from '@/components/GenericWordListView.vue';
import { FaceType, SrsActions } from '@/types/cardConstants';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useCustomMediaStore } from '@/stores/customMediaStore';
import { getDueSrsCardsForSession } from '@/services/db';
import { askedSide, isBeingLearned } from '@/services/srsCards';
import { answerCard } from '@/services/srsService';
import { playSoundForItem } from '@/composables/useWordAudio';
import { useHandsFree } from '@/composables/useHandsFree';
import { usePageKeys } from '@/composables/usePageKeys';
import { inputMode } from '@/services/inputMode';
import { isRevealKey, ratingForKey } from '@/services/padRatings';
import { gamepadHasNintendoLetters } from '@/services/gamepadService';
import { handOverToListening } from '@/services/listeningSettings';
import { moveOn } from '@/services/pocketMode';
import BackButton from '@/components/BackButton.vue';
import KeyHint from '@/components/KeyHint.vue';
import PocketModeButton from '@/components/PocketModeButton.vue';
import type { WordEntry, SrsRating, SrsData } from '@/types';
import type { FaceInteractionConfig, CardActionEventPayload, CardHintRequestPayload } from '@/types/interactiveCard';
import emitter from '@/services/emitter';

defineOptions({
  name: 'SRSFastReviewView'
});

interface SrsCardDisplayItem { srsInfo: SrsData; wordEntry: WordEntry; }

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const dictionaryStore = useDictionaryStore();
const appStore = useAppStore();
const settingsStore = useSettingsStore();
const customMediaStore = useCustomMediaStore();

const isLoadingInitialData = ref(true);
const loadError = ref<string | null>(null);
const currentDictionaryPath = ref(route.params.dictionaryPath as string || appStore.selectedDictionaryPath || '');

const allDueSrsItems = ref<SrsCardDisplayItem[]>([]);
const displayedCardsSrs = ref<SrsCardDisplayItem[]>([]);
const srsWordEntriesForGenericList = computed(() => displayedCardsSrs.value.map(item => item.wordEntry));

const initialCardCount = ref(0);
const newCardsShownInSession = ref(0);

const genericListRef = ref<any>(null) // generic component: InstanceType<> cannot express it;

const isFinished = computed(() => initialCardCount.value > 0 && displayedCardsSrs.value.length === 0);

const srsCompletionMessage = computed(() => {
    if (isLoadingInitialData.value || loadError.value) return '';
    if (isFinished.value) return t('srsFastReview.allSessionCardsDone');
    if (initialCardCount.value === 0 && displayedCardsSrs.value.length === 0) {
        return t('srsFastReview.noCardsDueOrNew');
    }
    return '';
});

const srsFaceBehaviorConfig = computed(() => {
  return {
    [FaceType.SRS_QUESTION]: {
      interactions: {
        tap: SrsActions.SHOW_ANSWER,
        swipeLeft: SrsActions.SHOW_HINT_DRAWING, 
        swipeRight: SrsActions.PLAY_SOUND_QUESTION_TARGET, 
      } as FaceInteractionConfig,
    },
    [FaceType.HINT_DRAWING]: {
      interactions: {
        tap: SrsActions.SHOW_ANSWER,
        swipeLeft: SrsActions.GOTO_QUESTION_INITIAL, 
        swipeRight: SrsActions.SHOW_HINT_IMAGE, 
      } as FaceInteractionConfig,
    },
    [FaceType.HINT_IMAGE]: {
      interactions: {
        tap: SrsActions.SHOW_ANSWER,
        swipeLeft: SrsActions.GOTO_QUESTION_INITIAL, 
        swipeRight: SrsActions.SHOW_HINT_DRAWING, 
      } as FaceInteractionConfig,
    },
    [FaceType.SRS_ANSWER]: {
      interactions: {
        tap: SrsActions.PLAY_SOUND_ANSWER_TARGET, 
        swipeLeft: SrsActions.GOTO_DETAILS_SRS, 
        swipeRight: SrsActions.FLIP_TO_QUESTION_INITIAL,
      } as FaceInteractionConfig,
    },
  };
});

function getSrsDataForCard(wordId: string): SrsData | undefined {
    return allDueSrsItems.value.find(item => item.wordEntry.id === wordId)?.srsInfo;
}

async function handleCardActionFromManagedCardDirect(payload: CardActionEventPayload) {
  const { action, wordId, details, interactionType } = payload;
  const cardRef = genericListRef.value?.getManagedCardRef(wordId);
  
  const cardItemContext = allDueSrsItems.value.find(item => item.srsInfo.wordId === wordId);
  if (!cardItemContext) {
    console.error(`SRSFastReviewView: Could not find card context for wordId ${wordId}`);
    return;
  }
  const srsInfo = cardItemContext.srsInfo;
  const wordEntry = cardItemContext.wordEntry;

  switch (action) {
    case SrsActions.RATE_CARD:
      if (srsInfo && details) {
        await handleRateSrsCard(srsInfo, details as SrsRating);
      }
      break;
    case SrsActions.PLAY_SOUND_QUESTION_TARGET:
      playSoundForItem(wordEntry, 'target', 'srs-question');
      break;
    case SrsActions.PLAY_SOUND_QUESTION_SOURCE:
      playSoundForItem(wordEntry, 'source', 'srs-question');
      break;
    case SrsActions.PLAY_SOUND_ANSWER_TARGET:
      playSoundForItem(wordEntry, 'target', 'srs-answer');
      break;
    case SrsActions.PLAY_SOUND_ANSWER_SOURCE:
      playSoundForItem(wordEntry, 'source', 'srs-answer');
      break;
    case SrsActions.GOTO_DETAILS_SRS: 
      if (document.activeElement instanceof HTMLElement && interactionType === 'tap') {
        document.activeElement.blur();
      }
      router.push({ name: 'detail', params: { dictionaryPath: srsInfo.dictionaryPath, wordId: srsInfo.wordId }});
      break;
  }
  if (cardRef && interactionType?.startsWith('swipe') && action !== SrsActions.RATE_CARD) {
      cardRef.resetSwipeState(true);
  }
}

async function handleHintRequestFromManagedCard(payload: CardHintRequestPayload) {
  const cardRef = genericListRef.value?.getManagedCardRef(payload.wordId);
  if (!cardRef) return;

  const wordEntry = allDueSrsItems.value.find(item => item.wordEntry.id === payload.wordId)?.wordEntry;
   if (!wordEntry || !wordEntry.metadata.dictionaryPath) {
    console.error(`SRSFastReviewView: Could not find dictionaryPath for wordId ${payload.wordId} for hint.`);
    cardRef.setHintData(payload.hintType, null);
    return;
  }

  try {
    const media = await customMediaStore.getOrFetchMedia(wordEntry.metadata.dictionaryPath, payload.wordId);
    let hintToShow: 'drawing' | 'image' | null = null;
    let urlToUse: string | null = null;
    
    const preferredHintType = payload.hintType;

    if (preferredHintType === 'drawing') {
        if (media?.drawingDataUrl) {
            hintToShow = 'drawing'; urlToUse = media.drawingDataUrl;
        } else if (media?.imageDataUrl) {
            hintToShow = 'image'; urlToUse = media.imageDataUrl;
            cardRef.commandFaceChange(FaceType.HINT_IMAGE, 'face-slide-horizontal');
        }
    } else if (preferredHintType === 'image') {
        if (media?.imageDataUrl) {
            hintToShow = 'image'; urlToUse = media.imageDataUrl;
        } else if (media?.drawingDataUrl) {
            hintToShow = 'drawing'; urlToUse = media.drawingDataUrl;
            cardRef.commandFaceChange(FaceType.HINT_DRAWING, 'face-slide-horizontal');
        }
    }

    if (hintToShow && urlToUse) {
        cardRef.setHintData(hintToShow, urlToUse);
    } else { 
        cardRef.setHintData(payload.hintType, null); 
        const cardItemForAnswer = allDueSrsItems.value.find(c => c.srsInfo.wordId === payload.wordId);
        if (cardItemForAnswer) {
             cardRef.commandFaceChange(FaceType.SRS_ANSWER, 'face-flip-3d');
             playSoundForItem(cardItemForAnswer.wordEntry, questionSide(cardItemForAnswer) === 'source' ? 'target' : 'source', 'srs-answer');
        }
    }
  } catch (error) {
    console.error(`Error fetching ${payload.hintType} hint for ManagedWordCard in SRSView:`, error);
    cardRef.setHintData(payload.hintType, null);
  }
}

async function handleRateSrsCard(srsInfoToRate: SrsData, rating: SrsRating) {
    const cardWordId = srsInfoToRate.wordId;
    const list = genericListRef.value;
    const cardRef = list?.getManagedCardRef(srsInfoToRate.wordId);
    // Also after a tap on a rating, or the keys would go on acting on a card that is gone.
    if (list?.focusedId === cardWordId) list.focusSuccessorOf(cardWordId);

    if (cardRef) {
      cardRef.commandFaceChange(FaceType.SRS_QUESTION, 'list'); 
      await nextTick();
    }

    try {
        const updatedSrsData = await answerCard(srsInfoToRate.dictionaryPath, srsInfoToRate.wordId, rating);

        // Tell the user once, on the review that tips the card over the leech threshold.
        if (!srsInfoToRate.isLeech && updatedSrsData.isLeech) {
            const headword = allDueSrsItems.value.find(i => i.srsInfo.wordId === cardWordId)
                ?.wordEntry?.target?.headword ?? srsInfoToRate.wordId;
            emitter.emit('show-notification', {
                message: t('srsFastReview.leechDetected', { word: headword }),
                type: 'info',
                duration: 4000
            });
        }

        const itemIndexAll = allDueSrsItems.value.findIndex(c => c.srsInfo.wordId === cardWordId);
        if (itemIndexAll > -1) {
            allDueSrsItems.value[itemIndexAll].srsInfo = updatedSrsData;
        }

        const currentDisplayIndex = displayedCardsSrs.value.findIndex(c => c.srsInfo.wordId === cardWordId);

        // Until it is recalled, twice for a new word, it goes to the back of the session.
        if (isBeingLearned(updatedSrsData)) {
            emitter.emit('show-notification', { message: t('srsFastReview.repeatSoon', { word: srsInfoToRate.wordId.split(/[-_]/).pop() }), type: 'success', duration: 1500 });
            if (currentDisplayIndex > -1) {
                const cardToMove = displayedCardsSrs.value.splice(currentDisplayIndex, 1)[0];
                cardToMove.srsInfo = updatedSrsData; 
                displayedCardsSrs.value.push(cardToMove);
                
                await nextTick();
                const movedCardRef = genericListRef.value?.getManagedCardRef(srsInfoToRate.wordId);
                if (movedCardRef) {
                    movedCardRef.commandFaceChange(FaceType.SRS_QUESTION, 'none');
                }
            }
        } else {
            if (currentDisplayIndex > -1) {
                displayedCardsSrs.value.splice(currentDisplayIndex, 1);
            }
        }
    } catch (e: any) {
        emitter.emit('show-notification', { message: t('srsFastReview.rateError', { error: e.message }), type: 'error' });
        if (cardRef) cardRef.commandFaceChange(FaceType.SRS_ANSWER, 'face-flip-3d');
    }
    // The only card left, asked once more, is its own successor.
    if (inputMode.value !== 'touch' && displayedCardsSrs.value.length) genericListRef.value?.ensureKeyboardFocus();
}

async function loadSessionData() {
    isLoadingInitialData.value = true; loadError.value = null; allDueSrsItems.value = []; displayedCardsSrs.value = [];
    initialCardCount.value = 0; newCardsShownInSession.value = 0;

    const dictPath = currentDictionaryPath.value;
    if (!dictPath) { loadError.value = t("userProfile.noDictionarySelected"); isLoadingInitialData.value = false; return; }

    try {
        if (dictionaryStore.currentDictionaryPath !== dictPath || dictionaryStore.masterList.length === 0) {
            await dictionaryStore.loadDictionaryIndex(dictPath);
            if (dictionaryStore.dictionaryError) throw new Error(t('general.indexLoadError', { error: dictionaryStore.dictionaryError }));
        }
        const now = Date.now();
        const newCardsTodaySetting = settingsStore.settings.newCardsPerDay;
        const dueSrsDataFromDb = await getDueSrsCardsForSession(dictPath, now, newCardsTodaySetting);

        const srsItems: SrsCardDisplayItem[] = [];
        let tempNewCardsCount = 0;
        for (const srsInfo of dueSrsDataFromDb) {
            const wordEntry = dictionaryStore.masterList.find(w => w.id === srsInfo.wordId);
            if (wordEntry) {
                srsItems.push({ srsInfo, wordEntry });
                if (srsInfo.state === 'new') {
                    tempNewCardsCount++;
                }
            } else {
                console.warn(`SRSFastReviewView: WordEntry not found for wordId ${srsInfo.wordId}. Skipping.`);
            }
        }
        allDueSrsItems.value = srsItems;
        displayedCardsSrs.value = [...allDueSrsItems.value];
        initialCardCount.value = displayedCardsSrs.value.length;
        newCardsShownInSession.value = tempNewCardsCount;

    } catch (error: any) { loadError.value = error.message || t("general.error");
    } finally { isLoadingInitialData.value = false; }
}

// --- Keyboard and controllers ---
// Before the card is revealed, Enter/Space and Delete both reveal it; after, Enter/Space rates
// "good" and Delete "again". 1–4 give the full scale. So do a controller's four letters: each
// reveals, then they rate by where they lie (padRatings.ts); Select says the card again.
// Arrows, Home/End and Escape stay with the list (choose a card, clear).
const REVEAL_FACES = new Set<string>([FaceType.SRS_QUESTION, FaceType.HINT_DRAWING, FaceType.HINT_IMAGE]);
const OTHER_KEYS = new Set(['p', 'PadSelect', 'o']);

function isRevealed(wordId: string): boolean {
    return !REVEAL_FACES.has(genericListRef.value?.getManagedCardRef(wordId)?.getCurrentFaceType());
}

function questionSide(item: SrsCardDisplayItem) {
    return askedSide(item.srsInfo, settingsStore.settings.srsQuestionSide);
}

/** Its question; once revealed, its answer. */
function sayCard(item: SrsCardDisplayItem) {
    const asked = questionSide(item);
    if (isRevealed(item.srsInfo.wordId)) playSoundForItem(item.wordEntry, asked === 'source' ? 'target' : 'source', 'srs-answer');
    else playSoundForItem(item.wordEntry, asked, 'srs-question');
}

function handleSrsKeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (isFinished.value) {
        // Enter on a chosen link or button presses that.
        const chosen = target?.closest<HTMLElement>('a, button');
        if (key !== 'Enter' || (chosen && (e.isTrusted || chosen.dataset.padFocus !== undefined))) return;
        e.preventDefault();
        listen();
        return;
    }
    const rating = ratingForKey(key);
    if (!rating && !OTHER_KEYS.has(key)) return;

    const list = genericListRef.value;
    const wordId: string | null = list?.ensureKeyboardFocus() ?? null;
    const item = wordId ? allDueSrsItems.value.find(i => i.srsInfo.wordId === wordId) : undefined;
    const cardRef = wordId ? list.getManagedCardRef(wordId) : null;
    if (!wordId || !item || !cardRef) return;
    // Captured ahead of the list, which would otherwise run its own swipe mapping on these keys.
    e.preventDefault();

    const revealed = isRevealed(wordId);
    if (key === 'p') {
        playSoundForItem(item.wordEntry, 'target', revealed ? 'srs-answer' : 'srs-question');
    } else if (key === 'PadSelect') {
        sayCard(item);
    } else if (key === 'o') {
        router.push({ name: 'detail', params: { dictionaryPath: item.srsInfo.dictionaryPath, wordId } });
    } else if (!revealed) {
        if (!isRevealKey(key)) return;
        cardRef.commandFaceChange(FaceType.SRS_ANSWER, 'face-flip-3d');
        // Like a tap on the question it says the Romanian word. By ear, where that may have been
        // the question, it says the answer.
        if (inputMode.value === 'gamepad') sayCard(item);
        else playSoundForItem(item.wordEntry, 'target', 'srs-answer');
    } else if (rating) {
        void handleRateSrsCard(item.srsInfo, rating);
    }
}

usePageKeys(handleSrsKeydown, { capture: true });

useHandsFree({
    cardOnTurn: () => genericListRef.value?.focusedId,
    sayCard: () => {
        const item = displayedCardsSrs.value.find(({ srsInfo }) => srsInfo.wordId === genericListRef.value?.focusedId);
        if (item) sayCard(item);
    },
    isFinished: () => isFinished.value,
    doneText: () => `${srsCompletionMessage.value} ${t(gamepadHasNintendoLetters.value ? 'srsFastReview.listenWithA' : 'srsFastReview.listenWithBottomButton')}`,
    leadsOn: () => isFinished.value,
});

// The highlighted card shows which key does what, so there is one from the start.
watch([inputMode, isLoadingInitialData], async ([mode, isLoading]) => {
    if (mode === 'touch' || isLoading || !displayedCardsSrs.value.length) return;
    await nextTick();
    genericListRef.value?.ensureKeyboardFocus();
});

/** On to hearing the words of this session. In its place, so that back leads out and not to a review
 *  with nothing left in it. */
function listen() {
    handOverToListening();
    void moveOn(() => router.replace({ name: 'audioReview', params: { dictionaryPath: currentDictionaryPath.value } }));
}

onMounted(loadSessionData);

watch(() => currentDictionaryPath.value, (newPath, oldPath) => {
    if (newPath && newPath !== oldPath) loadSessionData();
});
</script>
