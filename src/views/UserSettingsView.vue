<template>
  <PageWrapper size="xl">
    <PageHeader :title="$t('userSettings.title')" :back-to="{ name: 'profile' }" :back-label="$t('userSettings.profileLink')" />

     <div v-if="settingsStore.isLoading && !areSettingsLoadedOnce" class="text-center text-gray-500 dark:text-slate-400 p-10">
        <LoadingSpinner class="h-8 w-8 text-blue-500 mr-2" />
        {{ $t('userSettings.loading') }}
     </div>

    <!-- Groups are flat and always visible: 13 settings do not need five drawers, and the
         accordion was actively hiding things. Order runs most- to least-frequently changed. -->
    <div v-else>
        <div class="space-y-4">
            <SyncSettings v-if="isGoogleDriveEnabled" />
            <SrsSettings />
            <DisplaySettings />
            <AudioSettings />
            <InterfaceSettings />
            <AiSettings />
            <ControllerSettings />
        </div>

        <div class="mt-8 pt-4 border-t border-gray-200 dark:border-slate-700">
            <RouterLink :to="{ name: 'setup' }" class="inline-block mb-3 text-sm font-medium text-primary-600 dark:text-primary-400 hover:underline">
                {{ $t('setup.rerunLink') }}
            </RouterLink>
            <VersionInfo />
        </div>
    </div>
  </PageWrapper>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import { RouterLink } from 'vue-router';
import { useAppStore } from '@/stores/appStore';
import { useSettingsStore } from '@/stores/settingsStore';
import VersionInfo from '@/components/VersionInfo.vue';
import PageWrapper from '@/components/layout/PageWrapper.vue';
import PageHeader from '@/components/layout/PageHeader.vue';

// Import the new modular components
import SyncSettings from '@/components/settings/SyncSettings.vue';
import InterfaceSettings from '@/components/settings/InterfaceSettings.vue';
import AiSettings from '@/components/settings/AiSettings.vue';
import ControllerSettings from '@/components/settings/ControllerSettings.vue';
import DisplaySettings from '@/components/settings/DisplaySettings.vue';
import AudioSettings from '@/components/settings/AudioSettings.vue';
import SrsSettings from '@/components/settings/SrsSettings.vue';
import { isGoogleDriveEnabled } from '@/services/googleDriveService';

const appStore = useAppStore();
const settingsStore = useSettingsStore();
const areSettingsLoadedOnce = ref(false);

onMounted(async () => {
    if (settingsStore.isLoading) await settingsStore.loadSettings();
    if (!appStore.checkedInitialUserStatus) await appStore.checkUserRegistration();
    areSettingsLoadedOnce.value = true;
});
</script>
