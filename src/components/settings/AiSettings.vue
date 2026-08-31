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
                            <button @click="saveApiKey(provider.providerName)" class="px-3 py-1.5 text-xs bg-blue-500 text-white rounded shadow hover:bg-blue-600 transition">{{ $t('general.save') }}</button>
                            <button v-if="apiKeys[provider.providerName]" @click="appStore.clearApiKey(provider.providerName)" class="px-3 py-1.5 text-xs bg-gray-200 text-gray-700 rounded shadow hover:bg-gray-300 transition">{{ $t('general.delete') }}</button>
                        </div>
                        <p class="text-xs text-gray-500 mt-1">{{ $t('userSettings.keyStoredLocally') }}</p>
                    </div>
                </div>
            </div>
        </div>
    </SettingsGroup>
</template>

<script setup lang="ts">
import { ref, computed, reactive } from 'vue';
import { useAppStore } from '@/stores/appStore';
import SettingsGroup from './SettingsGroup.vue';
import { getAvailableProviders } from '@/services/ai/AiImageFactory';

const appStore = useAppStore();

const availableProviders = ref(getAvailableProviders());
const apiKeys = computed(() => appStore.apiKeys);
const newApiKeys = reactive<Record<string, string>>({});

function saveApiKey(providerName: string) {
    const keyToSave = newApiKeys[providerName];
    if (keyToSave && keyToSave.trim()) {
        appStore.setApiKey(providerName, keyToSave.trim());
        newApiKeys[providerName] = '';
    }
}
</script>

<style scoped>
</style>