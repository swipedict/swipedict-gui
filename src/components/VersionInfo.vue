<template>
  <div class="text-xs text-gray-600 dark:text-slate-400 space-y-2">
    <!-- App version: the code running here, not cicd.json on the server, which may be newer. -->
    <div>
      <h3 class="font-semibold text-gray-700 dark:text-slate-200">{{ $t('versionInfo.appVersion') }}</h3>
      <p class="font-mono">{{ RUNNING_VERSION }}</p>
      <p v-if="serverVersion && serverVersion !== RUNNING_VERSION" class="mt-1 text-amber-700 dark:text-amber-300">
        {{ $t('versionInfo.serverNewer', { version: serverVersion }) }}
        <button @click="reload" :disabled="isReloading" class="ml-1 px-2 py-0.5 rounded bg-amber-500 text-white font-semibold hover:bg-amber-600 disabled:opacity-50">{{ $t('versionInfo.updateNow') }}</button>
      </p>
      <p class="mt-1.5">
        <button @click="reload" :disabled="isReloading" class="underline hover:text-gray-800 dark:hover:text-slate-200 disabled:opacity-50">{{ $t('versionInfo.reloadApp') }}</button>
        <span class="text-gray-500 dark:text-slate-500"> – {{ $t('versionInfo.reloadAppHint') }}</span>
      </p>
    </div>
    
    <!-- Dictionary Versions -->
    <div>
      <div class="flex justify-between items-baseline">
        <h3 class="font-semibold text-gray-700 dark:text-slate-200">{{ $t('versionInfo.installedDicts') }}</h3>
        <span v-if="appStore.globalIndexGeneratedAt" class="font-mono text-gray-500 dark:text-slate-400" :title="new Date(appStore.globalIndexGeneratedAt).toString()">
            {{ $t('versionInfo.dataAsOf') }} {{ formatUnixTimestamp(appStore.globalIndexGeneratedAt) }}
        </span>
      </div>
      <ul v-if="appStore.availableDictionaries.length > 0" class="list-none mt-1 space-y-0.5">
        <li v-for="dict in appStore.availableDictionaries" :key="dict.path" class="flex justify-between items-baseline">
          <span class="text-gray-800 dark:text-slate-200 truncate pr-2">{{ dict.message }}</span>
          <span class="font-mono text-gray-500 dark:text-slate-400 whitespace-nowrap">{{ dict.buildVersion || `v.${dict.version}` }}</span>
        </li>
      </ul>
      <p v-else class="italic mt-1">{{ $t('versionInfo.noDictsLoaded') }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useAppStore } from '@/stores/appStore';
import { formatUnixTimestamp } from '@/utils/dateUtils';
import { RUNNING_VERSION, fetchServerVersion, reloadFreshApp } from '@/services/appUpdate';

const appStore = useAppStore();
const serverVersion = ref<string | null>(null);
const isReloading = ref(false);

function reload() {
    isReloading.value = true;
    void reloadFreshApp();
}

onMounted(async () => {
    serverVersion.value = await fetchServerVersion();
    if (!appStore.globalIndexLoaded) {
        appStore.loadGlobalIndex();
    }
});
</script>