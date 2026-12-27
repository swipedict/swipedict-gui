<template>
  <div class="app-container font-sans">
    <!-- TopBar is now the header of our grid -->
    <TopBar
      :selected-dictionary="appStore.selectedDictionary"
     />

    <!-- Main Content Area is the main part of our grid, and it is the only part that scrolls -->
    <main class="app-main-content">
      <RouterView v-slot="{ Component, route }">
         <div v-if="!initialLoadComplete && route.name !== 'register' && !appStore.isUserRegistered" class="w-full h-full flex items-center justify-center text-gray-500">
                <LoadingSpinner class="h-10 w-10 text-blue-500 mr-2" />
                {{ $t('app.loadingApp') }}
           </div>
        <template v-else>
          <keep-alive :include="keptPages">
            <component :is="Component" />
          </keep-alive>
        </template>
      </RouterView>
    </main>

     <!-- Notifications and banners remain outside the grid flow, fixed to the viewport -->
     <!-- Notification now driven by NotificationStore -->
     <transition name="notif-from-top">
       <div
            v-if="notificationStore.isVisible"
            :class="notificationStore.classes"
            class="fixed top-4 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-xl shadow-lg z-50 max-w-md text-center text-white text-sm font-medium"
            role="alert"
        >
         {{ notificationStore.activeNotification.message }}
       </div>
     </transition>

      <ControllerHelp />
      <PocketMode />

      <transition name="slide-up">
         <div
            v-if="showConsentBanner"
            class="fixed bottom-0 left-0 right-0 bg-slate-900/95 dark:bg-slate-950/95 backdrop-blur-md text-white p-4 shadow-up z-[1000] flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-700/50"
            >
            <p class="text-sm text-slate-300 flex-grow">
                 {{ $t('app.cookieConsentText') }}
                <router-link :to="{ name: 'about' }" class="underline hover:text-primary-300 transition-colors">{{ $t('app.cookieConsentLink') }}</router-link>
            </p>
            <div class="flex-shrink-0 flex gap-3">
                 <button @click="acceptConsent" class="px-4 py-1.5 text-sm bg-primary-600 hover:bg-primary-500 rounded-xl transition-colors font-medium">
                    {{ $t('app.cookieConsentAccept') }}
                 </button>
            </div>
         </div>
      </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch } from 'vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import { RouterView, useRoute, useRouter, RouterLink } from 'vue-router';
import { hasCookie, setCookie } from '@/utils/cookieUtils';
import { goBack } from '@/utils/goBack';
import { useI18n } from 'vue-i18n';
import TopBar from '@/components/TopBar.vue';
import ControllerHelp from '@/components/ControllerHelp.vue';
import PocketMode from '@/components/PocketMode.vue';
import emitter from '@/services/emitter';
import { startGamepadSupport, gamepadName } from '@/services/gamepadService';
import { followInputMode } from '@/services/inputMode';
import type { NotificationPayload } from '@/types';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useDictionaryStore } from '@/stores/dictionaryStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { cleanupOldIntroducedCards } from '@/services/db'; 
import { COOKIE_NAME } from '@/config'; 

const { t } = useI18n();
const appStore = useAppStore();
const settingsStore = useSettingsStore();
const dictionaryStore = useDictionaryStore();
const notificationStore = useNotificationStore();
const route = useRoute();
const router = useRouter();
const initialLoadComplete = ref(false);

const showConsentBanner = ref(false);

// Bridge emitter to store for backwards compatibility
const showNotificationBridge = (payload: NotificationPayload) => {
  notificationStore.show(payload);
};

/** The gamepad's back button: one page out, but never out of the app. */
function leavePage() {
  if (['root', 'welcome', 'register', 'setup'].includes(String(route.name))) return;
  goBack(router);
}

// An exercise waits while the learner looks at a word's details and is found as it was left.
// Any other page ends it: the next visit starts with the cards due by then.
const EXERCISES: Record<string, string> = { srsReview: 'SRSFastReviewView', audioReview: 'AudioReviewView', listeningQuiz: 'ListeningQuizView' };
const DETAIL_PAGES = new Set(['detail', 'srsProgress', 'externalSearch']);
const waitingExercise = ref<string | null>(null);
watch(() => String(route.name), name => {
  if (EXERCISES[name]) waitingExercise.value = EXERCISES[name];
  else if (!DETAIL_PAGES.has(name)) waitingExercise.value = null;
}, { immediate: true, flush: 'sync' }); // before the page is swapped
const keptPages = computed(() => ['WordListView', ...(waitingExercise.value ? [waitingExercise.value] : [])]);

watch(gamepadName, (name, before) => {
  if (name && !before) notificationStore.show({ message: t('controller.connectedToast', { name }), type: 'success', duration: 2500 });
});

async function performInitialSetup() {
    try {
        if (!appStore.checkedInitialUserStatus) {
            await appStore.checkUserRegistration();
        }
        // Load settings if not yet loaded
        if (appStore.isUserRegistered && (Object.keys(settingsStore.settings).length === 0 || settingsStore.settings.initialListDisplay === undefined)) {
             await settingsStore.loadSettings();
        }

        if (appStore.isUserRegistered) {
            if(!appStore.globalIndexLoaded) await appStore.loadGlobalIndex();
            if(!appStore.selectedDictionaryPath) appStore.loadLastSelection();
            await cleanupOldIntroducedCards();
            // Two-device check: has the other device pushed since we last synced?
            // Dynamically imported and gated on the setting so googleDriveService stays out of
            // the startup bundle — statically importing syncStore here pulled ~20KB of Drive
            // code into index.js for every user, including those with sync switched off.
            // Not awaited: it hits the network and startup must not block on Drive.
            if (settingsStore.settings.enableCloudSync) {
                void import('@/stores/syncStore').then(({ useSyncStore }) => useSyncStore().checkRemoteForNewerData());
            }
        }
    } catch (error) {
         console.error("App: Critical error during initial setup:", error);
         notificationStore.show({ message: t('app.notificationGenericError', { error: (error as Error).message || 'Unknown init error' }), type: 'error' });
    } finally {
        initialLoadComplete.value = true;
    }
}

function checkConsent() { showConsentBanner.value = !hasCookie(COOKIE_NAME); }
function acceptConsent() { setCookie(COOKIE_NAME, 'true', 365); showConsentBanner.value = false; }

onMounted(async () => {
  checkConsent();
  // Listen to legacy emitter events and pipe them to the store
  emitter.on('show-notification', showNotificationBridge);
  followInputMode();
  startGamepadSupport(leavePage);
  
  if (route.name !== 'register' || appStore.isUserRegistered) {
    await performInitialSetup();
  } else {
    initialLoadComplete.value = true;
  }
});

watch(route, async (to, from) => {
    if (from.name === 'register' && to.name !== 'register' && appStore.isUserRegistered && !initialLoadComplete.value) {
        await performInitialSetup();
    }
});


onUnmounted(() => {
  emitter.off('show-notification', showNotificationBridge);
  if (window.speechSynthesis?.speaking) { window.speechSynthesis.cancel(); }
});

watch(() => appStore.selectedDictionaryPath, (newPath, oldPath) => {
    if (newPath !== oldPath && dictionaryStore.currentDictionaryPath !== newPath) {
         dictionaryStore.$reset();
    }
});

 watch(
     () => [appStore.checkedInitialUserStatus, appStore.globalIndexLoaded, appStore.isUserRegistered, appStore.isLoadingGlobalIndex],
     ([checkedUser, globalIndexLoaded, isRegistered, isLoadingIndex]) => {
         if (checkedUser) {
             if (isRegistered) {
                 if (globalIndexLoaded && !isLoadingIndex) {
                     initialLoadComplete.value = true;
                 }
             } else {
                 initialLoadComplete.value = true;
             }
         }
     },
     { immediate: true }
 );

</script>
