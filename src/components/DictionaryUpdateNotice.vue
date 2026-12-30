<template>
  <UpdateNotice v-if="appStore.dictionariesWithUpdates.length > 0" :title="$t('dictionaryUpdate.title')" :busy="downloader.isDownloading.value" @update="update"
                :button="downloader.isDownloading.value ? $t('dictionaryUpdate.running', { percent: downloader.progressPercentage.value }) : $t('dictionaryUpdate.button')">
    <p v-for="dict in appStore.dictionariesWithUpdates" :key="dict.path">
      {{ $t('dictionaryUpdate.version', { name: dict.message, date: new Date(dict.lastUpdate).toLocaleDateString(appStore.currentLocale) }) }}
    </p>
  </UpdateNotice>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import UpdateNotice from '@/components/UpdateNotice.vue';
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
