<template>
    <SettingsGroup :title="$t('userSettings.tabs.ai')">
        <div class="space-y-6">
            <div class="setting-item">
                <span class="setting-label-main flex items-center">
                    {{ $t('userSettings.aiProviderLabel') }}
                </span>
                <span class="setting-description">{{ $t('userSettings.aiProviderDescription') }}</span>
                <div class="mt-2 space-y-3">
                    <div v-for="provider in availableProviders" :key="provider.providerName">
                        <label :for="`api-key-${provider.providerName}`" class="block text-sm font-medium text-gray-700 mb-1">
                            {{ $t('userSettings.apiKeyLabel', { provider: provider.displayName }) }}
                        </label>
                        <div class="flex items-center gap-2">
                            <input :id="`api-key-${provider.providerName}`" type="password" :placeholder="$t('userSettings.apiKeyPlaceholder', { provider: provider.displayName })" :value="apiKeys[provider.providerName] || ''" @input="newApiKeys[provider.providerName] = ($event.target as HTMLInputElement).value" class="setting-input flex-grow"/>
                            <button @click="saveApiKey(provider.providerName)" :disabled="!!busy[provider.providerName]" class="px-3 py-1.5 text-xs bg-blue-500 text-white rounded shadow hover:bg-blue-600 transition disabled:opacity-50">
                                {{ busy[provider.providerName] === 'save' ? $t('userSettings.apiKeyChecking') : $t('general.save') }}
                            </button>
                            <!-- Probes the key that is already stored, so a failing AI feature can be
                                 told apart from a failing key without re-pasting anything. -->
                            <button v-if="apiKeys[provider.providerName]" @click="testApiKey(provider.providerName)" :disabled="!!busy[provider.providerName]" class="px-3 py-1.5 text-xs bg-gray-200 text-gray-700 rounded shadow hover:bg-gray-300 transition disabled:opacity-50">
                                {{ busy[provider.providerName] === 'test' ? $t('userSettings.apiKeyTesting') : $t('userSettings.apiKeyTest') }}
                            </button>
                            <button v-if="apiKeys[provider.providerName]" @click="clearApiKey(provider.providerName)" class="px-3 py-1.5 text-xs bg-gray-200 text-gray-700 rounded shadow hover:bg-gray-300 transition">{{ $t('general.delete') }}</button>
                        </div>

                        <!-- Outcome of the last probe, save or test. Stays until the next one. -->
                        <p v-if="results[provider.providerName]" class="text-xs mt-1.5" :class="RESULT_CLASS[results[provider.providerName].status]">
                            {{ resultText(results[provider.providerName]) }}
                        </p>

                        <p class="text-xs text-gray-500 mt-1">{{ $t('userSettings.keyStoredLocally') }}</p>
                    </div>
                </div>
            </div>

            <!-- No key involved: the story is written and recorded on the owner's PC. -->
            <div class="setting-item toggle-item">
                <label for="storyByMailToggle" class="toggle-label">
                    <span class="setting-label-main">{{ $t('userSettings.storyByMailLabel') }}</span>
                    <span class="setting-description">{{ $t('userSettings.storyByMailDescription') }}</span>
                </label>
                <button id="storyByMailToggle" @click="toggleStoryByMail" role="switch" :aria-checked="storyByMail" :class="storyByMail ? 'bg-blue-600' : 'bg-gray-300'" class="toggle-switch"><span class="sr-only">{{ $t('userSettings.storyByMailLabel') }}</span><span aria-hidden="true" :class="storyByMail ? 'translate-x-5' : 'translate-x-0'" class="toggle-knob"></span></button>
            </div>
        </div>
    </SettingsGroup>
</template>

<script setup lang="ts">
import { ref, computed, reactive } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import SettingsGroup from './SettingsGroup.vue';
import { getAvailableProviders } from '@/services/ai/AiImageFactory';
import { validateOpenAiKey, type KeyValidation } from '@/services/ai/openAiValidation';

const appStore = useAppStore();
const settingsStore = useSettingsStore();
const { t } = useI18n();

const storyByMail = computed(() => settingsStore.settings?.storyByMail ?? false);
function toggleStoryByMail() { settingsStore.updateSetting('storyByMail', !storyByMail.value); }

const availableProviders = ref(getAvailableProviders());
const apiKeys = computed(() => appStore.apiKeys);
const newApiKeys = reactive<Record<string, string>>({});
/** Which probe is in flight, so only that button shows its pending label. */
const busy = reactive<Record<string, 'save' | 'test' | undefined>>({});
/** The probe result plus the message chosen for it — the wording depends on what was asked. */
const results = reactive<Record<string, KeyValidation & { messageKey: string }>>({});

/** Only OpenAI can be probed today; a provider without one is stored unchecked. */
const VALIDATORS: Record<string, (key: string) => Promise<KeyValidation>> = {
    openai: validateOpenAiKey,
};

const RESULT_CLASS: Record<KeyValidation['status'], string> = {
    ok: 'text-green-600 dark:text-green-400',
    noCredit: 'text-amber-600 dark:text-amber-400',
    invalid: 'text-red-600 dark:text-red-400',
    unknown: 'text-amber-600 dark:text-amber-400',
};

/** Testing an already-stored key says nothing about saving, so those two cases read differently. */
const TEST_MESSAGE: Record<KeyValidation['status'], string> = {
    ok: 'userSettings.apiKeyValid',
    noCredit: 'userSettings.apiKeyNoCredit',
    invalid: 'userSettings.apiKeyTestInvalid',
    unknown: 'userSettings.apiKeyTestUnknown',
};

function saveMessage(result: KeyValidation, stored: boolean): string {
    if (result.status === 'ok') return 'userSettings.apiKeyValid';
    if (result.status === 'noCredit') return 'userSettings.apiKeyNoCredit';
    if (result.status === 'invalid') return 'userSettings.apiKeyInvalid';
    // 'unknown' reads very differently depending on whether it cost you the old key.
    return stored ? 'userSettings.apiKeyUnknownStored' : 'userSettings.apiKeyUnknownKept';
}

function resultText(result: KeyValidation & { messageKey: string }): string {
    // Only the failure messages carry OpenAI's own wording; {error} is unused in the ok case.
    return t(result.messageKey, { error: 'message' in result ? result.message : '' });
}

/**
 * Decides whether a probe result is good enough to write to the store.
 *
 * 'invalid' never is: a 401 key can only fail again later, inside a feature where the cause is
 * much harder to see. 'noCredit' is, because the key itself is fine and only billing is not.
 *
 * 'unknown' is the subtle one. The probe says nothing about the key — the network was down, a
 * proxy ate the request, OpenAI rate-limited us — so writing it would overwrite a key that is
 * very possibly working with one nobody has verified, and the old value is unrecoverable: it
 * lives only in localStorage and is deliberately stripped from backups. So an unverified key
 * is only accepted when there is nothing to lose.
 */
function shouldStore(result: KeyValidation, hasExistingKey: boolean): boolean {
    if (result.status === 'invalid') return false;
    if (result.status === 'unknown') return !hasExistingKey;
    return true;
}

/** Runs the provider's probe under the busy flag. Null means there was nothing to run. */
async function probe(providerName: string, key: string, mode: 'save' | 'test'): Promise<KeyValidation | null> {
    const validate = VALIDATORS[providerName];
    if (!validate || busy[providerName]) return null;

    busy[providerName] = mode;
    delete results[providerName];
    try {
        return await validate(key);
    } finally {
        busy[providerName] = undefined;
    }
}

async function saveApiKey(providerName: string) {
    const keyToSave = newApiKeys[providerName]?.trim();
    if (!keyToSave || busy[providerName]) return;

    if (!VALIDATORS[providerName]) {
        appStore.setApiKey(providerName, keyToSave);
        newApiKeys[providerName] = '';
        return;
    }

    const hadKey = !!appStore.apiKeys[providerName];
    const result = await probe(providerName, keyToSave, 'save');
    if (!result) return;

    const stored = shouldStore(result, hadKey);
    results[providerName] = { ...result, messageKey: saveMessage(result, stored) };
    if (stored) {
        appStore.setApiKey(providerName, keyToSave);
        newApiKeys[providerName] = '';
    }
}

/** Checks the stored key on demand — nothing is written either way. */
async function testApiKey(providerName: string) {
    const storedKey = appStore.apiKeys[providerName];
    if (!storedKey) return;

    const result = await probe(providerName, storedKey, 'test');
    if (!result) return;
    results[providerName] = { ...result, messageKey: TEST_MESSAGE[result.status] };
}

function clearApiKey(providerName: string) {
    appStore.clearApiKey(providerName);
    delete results[providerName];
}
</script>

<style scoped>
</style>