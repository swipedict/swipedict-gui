<template>
  <div class="flex items-center justify-center min-h-[calc(100vh-150px)] px-4">
    <div class="w-full max-w-md bg-white dark:bg-slate-900 dark:border dark:border-slate-700/60 p-8 rounded-xl shadow-lg text-center">
      <h1 class="text-3xl font-bold mb-6 text-gray-800 dark:text-slate-100">{{ $t('register.title') }}</h1>
      <p class="text-gray-600 dark:text-slate-400 mb-4">
        {{ $t('register.prompt') }}
      </p>
      <p class="text-xs text-gray-400 dark:text-slate-500 mb-8">
        🔒 {{ $t('register.localOnlyNotice') }}
      </p>

      <form @submit.prevent="handleRegistration">
        <!-- Username Input -->
        <div class="mb-4">
          <label for="username" class="sr-only">{{ $t('register.usernameLabel') }}</label>
          <input
            type="text"
            id="username"
            v-model.trim="inputName"
            required
            minlength="2"
            :placeholder="$t('register.usernamePlaceholder')"
            class="w-full px-4 py-3 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition duration-150 ease-in-out"
            :aria-invalid="showError"
            aria-describedby="username-error"
          />
          <p v-if="showError" id="username-error" class="text-red-500 text-xs mt-1 text-left">
            {{ $t('register.errorMinLength') }}
          </p>
        </div>

         <!-- Language Selection -->
         <div class="mb-6">
           <label for="language-select" class="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1 text-left">{{ $t('register.languageLabel') }}</label>
           <select
             id="language-select"
             v-model="appStore.currentLocale"
             required
             class="w-full px-4 py-3 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition duration-150 ease-in-out"
           >
             <option v-for="locale in SUPPORT_LOCALES" :key="locale" :value="locale">
               {{ $t(`languages.${locale}`) }}
             </option>
           </select>
         </div>

         <!-- EULA Checkbox -->
         <div class="mb-6 text-left">
            <div class="flex items-start">
                <div class="flex items-center h-5">
                    <input
                        id="eula-checkbox"
                        v-model="eulaAccepted"
                        type="checkbox"
                        class="focus:ring-blue-500 h-4 w-4 text-blue-600 border-gray-300 rounded"
                    />
                </div>
                <div class="ml-3 text-xs">
                    <label for="eula-checkbox" class="text-gray-600 dark:text-slate-400">
                        <i18n-t keypath="register.eulaLabel" tag="span">
                            <template #link>
                                <RouterLink :to="{ name: 'about' }" class="font-medium text-blue-600 hover:underline" target="_blank">
                                    {{ $t('register.eulaLinkText') }}
                                </RouterLink>
                            </template>
                        </i18n-t>
                    </label>
                </div>
            </div>
         </div>

        <!-- Submit Button -->
        <button
          type="submit"
          :disabled="isSaving || !eulaAccepted || !inputName || inputName.length < 2"
          class="btn-primary w-full text-lg"
        >
          <LoadingSpinner v-if="isSaving" class="h-5 w-5" />
          {{ isSaving ? $t('general.saving') : $t('register.buttonText') }}
        </button>
      </form>
       <p v-if="saveError" class="text-red-600 text-sm mt-4">
         {{ $t('register.errorSaving') }} {{ saveError }}
       </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import { useI18n } from 'vue-i18n';
import { useRouter, useRoute, RouterLink } from 'vue-router';
import { useAppStore } from '@/stores/appStore';
import { SUPPORT_LOCALES } from '@/i18n';

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const appStore = useAppStore();

const inputName = ref('');
const eulaAccepted = ref(false);
const isSaving = ref(false);
const showError = ref(false);
const saveError = ref<string | null>(null);

async function handleRegistration() {
  saveError.value = null;
  if (!inputName.value || inputName.value.length < 2) {
    showError.value = true; return;
  }
  if (!eulaAccepted.value) {
    saveError.value = t('register.errorTerms');
    return;
  }
  const localeToRegister = appStore.currentLocale;
  if (!localeToRegister || !SUPPORT_LOCALES.includes(localeToRegister)) {
      saveError.value = t('register.errorLanguage');
      return;
  }
  showError.value = false;
  isSaving.value = true;

  try {
    await appStore.registerUser(inputName.value, localeToRegister, false);

    // The setup asks about Google Drive and the AI key, then continues to the redirect.
    const redirectPath = route.query.redirect as string | undefined;
    router.replace({ name: 'setup', query: redirectPath ? { redirect: redirectPath } : {} });
  } catch (error: any) {
    saveError.value = error.message || t('register.errorUnknown');
  } finally {
    isSaving.value = false;
  }
}
</script>