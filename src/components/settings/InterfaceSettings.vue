<template>
    <SettingsGroup :title="$t('userSettings.tabs.interface')" :start-open="true">
      <div class="space-y-6 pt-3">
        <!-- Language Select -->
        <div class="setting-item">
             <label for="language-select" class="setting-label-block">
               <span class="setting-label-main">{{ $t('userSettings.languageSelectLabel') }}</span>
               <span class="setting-description">{{ $t('userSettings.languageSelectDescription') }}</span>
             </label>
             <select id="language-select" v-model="appStore.currentLocale" class="setting-select mt-2">
               <option v-for="locale in SUPPORT_LOCALES" :key="locale" :value="locale">
                 {{ $t(`languages.${locale}`) }}
               </option>
             </select>
         </div>

         <div class="setting-item">
             <label for="theme-select" class="setting-label-block">
               <span class="setting-label-main flex items-center gap-2">
                   <MoonIcon v-if="isDark" class="h-4 w-4" />
                   <SunIcon v-else class="h-4 w-4" />
                   {{ $t('userSettings.themeLabel') }}
               </span>
               <span class="setting-description">{{ $t('userSettings.themeDescription') }}</span>
             </label>
             <select id="theme-select" v-model="theme" class="setting-select mt-2">
               <option value="system">{{ $t('userSettings.themeSystem') }}</option>
               <option value="light">{{ $t('userSettings.themeLight') }}</option>
               <option value="dark">{{ $t('userSettings.themeDark') }}</option>
             </select>
         </div>
      </div>
    </SettingsGroup>
</template>

<script setup lang="ts">
import { useAppStore } from '@/stores/appStore';
import { SUPPORT_LOCALES } from '@/i18n';
import SettingsGroup from './SettingsGroup.vue';
import { SunIcon, MoonIcon } from '@heroicons/vue/24/solid';
import { useTheme } from '@/composables/useTheme';

const appStore = useAppStore();
const { theme, isDark } = useTheme();
</script>