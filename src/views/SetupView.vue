<template>
  <PageWrapper size="md" class="flex flex-col min-h-full">
    <div class="w-full max-w-lg mx-auto space-y-5 py-2">

      <header class="text-center space-y-1">
        <p class="text-xs font-semibold uppercase tracking-wider text-primary-600 dark:text-primary-400">
          {{ $t('setup.stepOf', { current: stepIndex + 1, total: steps.length }) }}
        </p>
        <h1 class="text-xl sm:text-2xl font-heading font-bold text-slate-800 dark:text-white">
          {{ step === 'sync' ? $t('setup.syncTitle') : $t('setup.aiTitle') }}
        </h1>
        <p class="text-xs text-slate-500 dark:text-slate-400">{{ $t('setup.changeLater') }}</p>
      </header>

      <!-- Step 1: Google Drive. Several devices, or a fresh start on a second one. -->
      <section v-if="step === 'sync'" class="space-y-3">
        <p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{{ $t('setup.syncIntro') }}</p>

        <!-- A backup turned up after connecting: offer it before anything gets overwritten. -->
        <div v-if="syncState === 'backupFound'" class="glass-card p-4 space-y-3">
          <p class="text-sm text-slate-700 dark:text-slate-200">{{ $t('setup.backupFound', { date: remoteDate }) }}</p>
          <div class="flex flex-wrap gap-2">
            <button class="btn-primary" :disabled="busy" @click="restoreFromDrive">{{ $t('setup.backupFoundLoad') }}</button>
            <button class="btn-secondary" :disabled="busy" @click="next">{{ $t('setup.backupFoundSkip') }}</button>
          </div>
        </div>

        <div v-else-if="syncState === 'restored' || syncState === 'enabled'" class="glass-card p-4 space-y-3">
          <p class="flex items-start gap-2 text-sm text-green-700 dark:text-green-400">
            <CheckCircleIcon class="h-5 w-5 shrink-0" />
            <span>{{ syncState === 'restored' ? restoredText : $t('setup.syncEnabled') }}</span>
          </p>
          <button class="btn-primary w-full justify-center" @click="next">{{ $t('setup.next') }}</button>
        </div>

        <template v-else>
          <button class="setup-option glass-card" :disabled="busy" @click="restoreFromDrive">
            <CloudArrowDownIcon class="setup-option-icon" />
            <span>
              <span class="setup-option-title">{{ $t('setup.optionRestore') }}</span>
              <span class="setup-option-text">{{ $t('setup.optionRestoreText') }}</span>
            </span>
          </button>
          <button class="setup-option glass-card" :disabled="busy" @click="enableSync">
            <CloudArrowUpIcon class="setup-option-icon" />
            <span>
              <span class="setup-option-title">{{ $t('setup.optionSync') }}</span>
              <span class="setup-option-text">{{ $t('setup.optionSyncText') }}</span>
            </span>
          </button>
          <button class="setup-option glass-card" :disabled="busy" @click="next">
            <DevicePhoneMobileIcon class="setup-option-icon" />
            <span>
              <span class="setup-option-title">{{ $t('setup.optionLocal') }}</span>
              <span class="setup-option-text">{{ $t('setup.optionLocalText') }}</span>
            </span>
          </button>
        </template>

        <div v-if="busy" class="text-xs text-slate-500 dark:text-slate-400 space-y-1.5" aria-live="polite">
          <p>{{ syncStore.importStatus.step || $t('setup.waitingForGoogle') }}</p>
          <div v-if="syncStore.importStatus.progress > 0" class="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-1.5">
            <div class="bg-primary-600 h-1.5 rounded-full" :style="{ width: syncStore.importStatus.progress + '%' }"></div>
          </div>
        </div>
        <p v-if="syncError" class="text-xs text-red-600 dark:text-red-400" role="alert">{{ syncError }}</p>
      </section>

      <!-- Step 2: the user's own OpenAI key for images, AI lookup and the conversation. -->
      <section v-else class="space-y-3">
        <p class="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{{ $t('setup.aiIntro') }}</p>
        <ul class="text-sm text-slate-600 dark:text-slate-300 space-y-1 pl-1">
          <li class="flex gap-2"><SparklesIcon class="h-4 w-4 mt-0.5 shrink-0 text-primary-500" />{{ $t('setup.aiFeatureImages') }}</li>
          <li class="flex gap-2"><SparklesIcon class="h-4 w-4 mt-0.5 shrink-0 text-primary-500" />{{ $t('setup.aiFeatureLookup') }}</li>
          <li class="flex gap-2"><SparklesIcon class="h-4 w-4 mt-0.5 shrink-0 text-primary-500" />{{ $t('setup.aiFeatureConversation') }}</li>
        </ul>
        <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{{ $t('setup.aiCost') }}</p>

        <div class="glass-card p-4 space-y-2">
          <p v-if="hasKey" class="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
            <CheckCircleIcon class="h-5 w-5 shrink-0" />{{ $t('setup.keyStored') }}
          </p>
          <label for="setup-api-key" class="block text-sm font-medium text-slate-700 dark:text-slate-200">
            {{ $t('setup.keyLabel') }}
          </label>
          <form class="flex gap-2" @submit.prevent="saveKey">
            <input
              id="setup-api-key"
              v-model="keyInput"
              type="password"
              autocomplete="off"
              spellcheck="false"
              placeholder="sk-…"
              class="flex-1 min-w-0 px-3 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-sm text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <button type="submit" class="btn-primary shrink-0" :disabled="keyBusy || !keyInput.trim()">
              {{ keyBusy ? $t('userSettings.apiKeyChecking') : $t('setup.keySave') }}
            </button>
          </form>
          <p v-if="keyResult" class="text-xs" :class="keyResult.stored ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'" role="status">
            {{ keyResult.text }}
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            {{ $t('setup.keyLocal') }}
            <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" class="text-primary-600 dark:text-primary-400 hover:underline">{{ $t('setup.keyCreateLink') }}</a>
          </p>
        </div>
      </section>

      <footer class="flex items-center justify-between gap-3 pt-1">
        <button v-if="stepIndex > 0" class="setup-link" :disabled="busy || keyBusy" @click="stepIndex--">{{ $t('setup.back') }}</button>
        <span v-else></span>
        <button
          v-if="step === 'ai'"
          class="btn-primary"
          :disabled="keyBusy"
          @click="finish"
        >{{ hasKey ? $t('setup.done') : $t('setup.skipAndDone') }}</button>
      </footer>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
/**
 * First-start setup, shown once right after registration (and from Settings on demand).
 * Both extras are invisible otherwise: Google Drive sync lives in Settings, and the AI features
 * simply do not appear without a key. Every step can be skipped.
 */
import { ref, computed, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter, useRoute } from 'vue-router';
import { CloudArrowDownIcon, CloudArrowUpIcon, DevicePhoneMobileIcon, SparklesIcon, CheckCircleIcon } from '@heroicons/vue/24/outline';
import PageWrapper from '@/components/layout/PageWrapper.vue';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSyncStore } from '@/stores/syncStore';
import { isGoogleDriveEnabled, prepareGoogleSignIn } from '@/services/googleDriveService';
import { validateOpenAiKey } from '@/services/ai/openAiValidation';

type Step = 'sync' | 'ai';

const { t, locale } = useI18n();
const router = useRouter();
const route = useRoute();
const appStore = useAppStore();
const settingsStore = useSettingsStore();
const syncStore = useSyncStore();

const steps: Step[] = isGoogleDriveEnabled ? ['sync', 'ai'] : ['ai'];
const stepIndex = ref(0);
const step = computed(() => steps[stepIndex.value]);

function next() {
    if (stepIndex.value < steps.length - 1) stepIndex.value++;
    else finish();
}

function finish() {
    const redirect = route.query.redirect;
    // Only app-internal paths: the query is user-editable.
    if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')) router.replace(redirect);
    else router.replace({ name: 'welcome' });
}

// --- Google Drive ---

const syncState = ref<null | 'backupFound' | 'restored' | 'enabled'>(null);
const busy = ref(false);
const syncError = ref<string | null>(null);

onMounted(() => { if (isGoogleDriveEnabled) void prepareGoogleSignIn(); });

const remoteDate = computed(() => syncStore.remoteModifiedTime
    ? new Date(syncStore.remoteModifiedTime).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' })
    : '');

const restoredText = computed(() => syncStore.remoteDeviceName
    ? t('setup.restoredFrom', { device: syncStore.remoteDeviceName })
    : t('setup.restored'));

/** Signs in and takes over the backup in Drive: progress, settings and name from the other device. */
async function restoreFromDrive() {
    if (busy.value) return;
    busy.value = true;
    syncError.value = null;
    try {
        await syncStore.pullChangesFromCloud();
        const status = syncStore.importStatus;
        if (status.completed && !status.error) {
            // After the import: settings were just reloaded from the backup, so this cannot
            // write stale ones over them.
            await settingsStore.updateSetting('enableCloudSync', true);
            syncState.value = 'restored';
        } else {
            syncError.value = status.message || t('setup.restoreFailed');
            if (syncState.value === 'backupFound') syncState.value = null;
        }
    } finally {
        syncStore.resetImportState();
        busy.value = false;
    }
}

/**
 * Connects Google right away, while the user is here to answer the sign-in popup, and looks
 * for an existing backup first: starting fresh on top of one would later overwrite it.
 * Nothing is uploaded here.
 */
async function enableSync() {
    if (busy.value) return;
    busy.value = true;
    syncError.value = null;
    try {
        // Newer than this device's last sync; on a new device (no stamp yet) any backup is.
        const remote = await syncStore.compareWithRemote();
        await settingsStore.updateSetting('enableCloudSync', true);
        syncState.value = remote === 'newer' ? 'backupFound' : 'enabled';
    } catch (error: any) {
        syncError.value = t('setup.connectFailed', { error: error?.message ?? String(error) });
    } finally {
        busy.value = false;
    }
}

// --- OpenAI key ---

const keyInput = ref('');
const keyBusy = ref(false);
const keyResult = ref<{ stored: boolean; text: string } | null>(null);
const hasKey = computed(() => !!appStore.apiKeys.openai);

/** Same rules as in Settings: a rejected key is never stored, an unverifiable one only if none is set. */
async function saveKey() {
    const key = keyInput.value.trim();
    if (!key || keyBusy.value) return;
    keyBusy.value = true;
    keyResult.value = null;
    try {
        const result = await validateOpenAiKey(key);
        const error = 'message' in result ? result.message : '';
        const stored = result.status === 'ok' || result.status === 'noCredit' || (result.status === 'unknown' && !hasKey.value);
        if (stored) {
            appStore.setApiKey('openai', key);
            keyInput.value = '';
        }
        const messageKey = {
            ok: 'userSettings.apiKeyValid',
            noCredit: 'userSettings.apiKeyNoCredit',
            invalid: 'userSettings.apiKeyInvalid',
            unknown: stored ? 'userSettings.apiKeyUnknownStored' : 'userSettings.apiKeyUnknownKept',
        }[result.status];
        keyResult.value = { stored, text: t(messageKey, { error }) };
    } finally {
        keyBusy.value = false;
    }
}
</script>

<style scoped>
@reference "../assets/main.css";
.setup-option {
    @apply w-full flex items-start gap-3 text-left p-4 hover:shadow-card-hover transition-all active:scale-[0.99] disabled:opacity-50 disabled:cursor-wait;
}
.setup-option-icon {
    @apply h-6 w-6 shrink-0 text-primary-600 dark:text-primary-400 mt-0.5;
}
.setup-option-title {
    @apply block text-sm font-semibold text-slate-800 dark:text-slate-100;
}
.setup-option-text {
    @apply block text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed;
}
.setup-link {
    @apply text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:underline disabled:opacity-50;
}
</style>
