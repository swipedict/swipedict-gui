<template>
  <section v-if="appStore.dictionariesWithUpdates.length > 0" role="status"
           class="flex flex-wrap items-center justify-between gap-3 p-3 bg-yellow-100 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-700 rounded-xl text-sm text-yellow-900 dark:text-yellow-100 shadow-sm">
    <div class="min-w-0">
      <p class="font-semibold">{{ $t('dictionaryUpdate.title') }}</p>
      <p v-for="dict in appStore.dictionariesWithUpdates" :key="dict.path" class="text-xs mt-0.5">
        {{ $t('dictionaryUpdate.version', { name: dict.message, date: new Date(dict.lastUpdate).toLocaleDateString(appStore.currentLocale) }) }}
      </p>
    </div>
    <button type="button" :disabled="downloader.isDownloading.value" @click="update"
            class="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 disabled:opacity-70 disabled:cursor-wait text-white text-sm font-semibold rounded-lg transition-colors">
      {{ downloader.isDownloading.value ? $t('dictionaryUpdate.running', { percent: downloader.progressPercentage.value }) : $t('dictionaryUpdate.button') }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '@/stores/appStore';
import { useDataDownloader } from '@/composables/useDataDownloader';
import { updateDictionaries } from '@/services/dictionaryUpdate';
import emitter from '@/services/emitter';

const CHECK_AGAIN_AFTER_MS = 5 * 60 * 1000;

const { t } = useI18n();
const appStore = useAppStore();
const downloader = useDataDownloader();

/** An installed app stays open for days, so it also looks whenever it comes back to the foreground. */
function look() {
  if (document.visibilityState !== 'visible' || !navigator.onLine) return;
  if (Date.now() - appStore.lastUpdateCheck > CHECK_AGAIN_AFTER_MS) appStore.checkForUpdates();
}
onMounted(() => { look(); document.addEventListener('visibilitychange', look); });
onUnmounted(() => document.removeEventListener('visibilitychange', look));

async function update() {
  const signal = downloader.startDownload(t('dictionaryUpdate.title'), 100);
  if (!signal) {
    emitter.emit('show-notification', { message: t('dictionaryUpdate.busy'), type: 'info' });
    return;
  }
  try {
    await updateDictionaries(downloader.updateProgress, signal);
  } catch (error: any) {
    if (!signal.aborted) emitter.emit('show-notification', { message: t('dictionaryUpdate.failed', { error: error.message }), type: 'error' });
  } finally {
    if (!signal.aborted) downloader.finishDownload();
  }
}
</script>
