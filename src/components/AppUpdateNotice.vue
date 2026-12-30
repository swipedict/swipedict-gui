<template>
  <UpdateNotice v-if="serverBuild && isAppOutdated" :title="$t('appUpdate.title')" :button="$t('versionInfo.updateNow')" :busy="isReloading" @update="update">
    <p>{{ $t('appUpdate.version', { version: serverBuild.appVersion }) }}</p>
  </UpdateNotice>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import UpdateNotice from '@/components/UpdateNotice.vue';
import { isAppOutdated, reloadFreshApp, serverBuild } from '@/services/appUpdate';

const isReloading = ref(false);
async function update() {
  isReloading.value = true;
  await reloadFreshApp();
  isReloading.value = false;
}
</script>
