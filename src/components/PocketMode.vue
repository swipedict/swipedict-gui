<template>
    <!-- Deliberately no dialog: those take the gamepad's buttons away from the page underneath. For
         the same reason a touch leaves the focus where it is (mousedown). -->
    <transition name="fade">
        <div
            v-if="isPocketModeOn"
            class="fixed inset-0 z-[5000] bg-black text-slate-400 touch-none select-none"
            role="region"
            :aria-label="$t('pocketMode.title')"
            @pointerdown="showControls"
            @pointerup="enterFullscreen"
            @mousedown.prevent
            @contextmenu.prevent
        >
            <!-- Black saves the battery and does not glow through the fabric, so this goes away again. -->
            <div
                class="h-full flex flex-col items-center justify-center gap-10 p-6 text-center transition-opacity duration-500"
                :class="{ 'opacity-0 pointer-events-none': !areControlsShown }"
            >
                <div class="space-y-1">
                    <DevicePhoneMobileIcon class="h-8 w-8 mx-auto" />
                    <p class="text-lg font-semibold">{{ $t('pocketMode.title') }}</p>
                    <p class="text-sm">{{ gamepadName ? $t('pocketMode.onlyPad') : $t('pocketMode.noTouch') }}</p>
                </div>

                <div ref="track" class="relative w-full max-w-xs h-14 rounded-full border border-slate-700 bg-slate-900 flex items-center justify-center">
                    <span class="pl-14 pr-4 text-sm">{{ $t('pocketMode.slide') }}</span>
                    <button
                        type="button"
                        class="absolute left-1 h-12 w-12 rounded-full bg-slate-600 text-white flex items-center justify-center touch-none"
                        :class="{ 'transition-transform': !pull }"
                        :style="{ transform: `translateX(${pull?.by ?? 0}px)` }"
                        :aria-label="$t('pocketMode.end')"
                        @pointerdown="grab"
                        @pointermove="move"
                        @pointerup="letGo"
                        @pointercancel="pull = null"
                        @click="event => { if (event.detail === 0) togglePocketMode(); }"
                    >
                        <ChevronRightIcon class="h-6 w-6" />
                    </button>
                </div>

                <p v-if="gamepadName" class="text-sm">
                    <i18n-t keypath="pocketMode.orHold"><template #button><PadIcon control="start" /></template></i18n-t>
                </p>
            </div>
        </div>
    </transition>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronRightIcon, DevicePhoneMobileIcon } from '@heroicons/vue/24/outline';
import PadIcon from '@/components/PadIcon.vue';
import { gamepadName } from '@/services/gamepadService';
import { isPocketModeOn, togglePocketMode } from '@/services/pocketMode';

const SHOWN_MS = 5000;

const areControlsShown = ref(true);
let hideTimer = 0;
function showControls() {
    areControlsShown.value = true;
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => { areControlsShown.value = false; }, SHOWN_MS);
}

// --- Ending it takes a pull over the whole width: fabric taps and rubs, but does not do that. ---
const track = useTemplateRef<HTMLElement>('track');
const pull = ref<{ from: number; room: number; by: number } | null>(null);

function grab(event: PointerEvent) {
    const knob = event.currentTarget as HTMLElement;
    knob.setPointerCapture(event.pointerId);
    pull.value = { from: event.clientX, room: track.value!.clientWidth - knob.offsetWidth - 2 * knob.offsetLeft, by: 0 };
}

function move(event: PointerEvent) {
    if (!pull.value) return;
    pull.value.by = Math.min(pull.value.room, Math.max(0, event.clientX - pull.value.from));
    showControls();
}

function letGo() {
    const isThrough = !!pull.value && pull.value.by > pull.value.room * 0.95;
    pull.value = null;
    if (isThrough) togglePocketMode();
}

// --- Full screen: hides the system's own bars, which could be touched, too. ---
function enterFullscreen() {
    if (!isPocketModeOn.value || document.fullscreenElement) return;
    // Refused without a touch or on an iPhone. The next touch tries again.
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}

watch(isPocketModeOn, isOn => {
    if (isOn) {
        showControls();
        enterFullscreen();
    } else {
        clearTimeout(hideTimer);
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
});

// The system's back gesture must not end the exercise.
onUnmounted(useRouter().beforeEach(() => !isPocketModeOn.value));

function onKeydown(event: KeyboardEvent) {
    if (!isPocketModeOn.value || !event.isTrusted || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    togglePocketMode();
}
onMounted(() => window.addEventListener('keydown', onKeydown, { capture: true }));
onUnmounted(() => window.removeEventListener('keydown', onKeydown, { capture: true }));
</script>
