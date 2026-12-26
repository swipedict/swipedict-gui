<template>
    <div class="flex flex-col h-full bg-gray-100">
        <!-- Header -->
        <header class="flex-shrink-0 bg-white shadow-sm z-10">
            <div class="w-full max-w-5xl mx-auto p-3 flex items-center justify-between gap-2">
                <button @click="goBack(router)" class="text-blue-600 hover:underline flex items-center text-sm p-2 -ml-2 rounded-full hover:bg-blue-50 transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
                    </svg>
                    {{ $t('general.back') }} <KeyHint pad="l" class="ml-1" />
                </button>
                
                <!-- Title is now just a title, not a link -->
                <div class="flex-grow min-w-0 text-center group">
                    <h1 class="text-base font-semibold text-gray-700 truncate">
                        Suche: <span class="text-blue-700">{{ searchTerm }}</span>
                    </h1>
                </div>

                <!-- Open in new tab icon, now as a separate button -->
                <a :href="searchUrl" target="_blank" rel="noopener noreferrer" class="p-2 text-gray-500 hover:text-blue-600 rounded-full hover:bg-gray-100 transition-colors" title="In neuem Tab öffnen">
                    <ArrowTopRightOnSquareIcon class="w-5 h-5" />
                </a>
            </div>
        </header>

        <!-- IFrame Content Wrapper -->
        <main class="flex-grow w-full iframe-container">
            <!-- The iframe itself -->
            <iframe
                :src="searchUrl"
                class="w-full h-full border-none"
                title="Externe Suche"
                sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-top-navigation-by-user-activation"
            >
            </iframe>
            
            <!-- Fallback content for browsers that do not support iframes -->
            <p class="iframe-fallback p-4 text-center">
                {{ $t('externalSearch.iframeFallback') }}
                <a :href="searchUrl" target="_blank" rel="noopener noreferrer" class="font-bold underline">
                    {{ $t('externalSearch.iframeFallbackLink') }}
                </a>
            </p>
        </main>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowTopRightOnSquareIcon } from '@heroicons/vue/24/outline';
import KeyHint from '@/components/KeyHint.vue';
import { goBack } from '@/utils/goBack';

const props = defineProps<{
    searchTerm: string;
}>();

const router = useRouter();

const searchUrl = computed(() => {
    // Using Google with the igu=1 parameter to help with iframe embedding.
    return `https://www.google.com/search?igu=1&q=${encodeURIComponent(props.searchTerm)}`;
});
</script>

<style scoped>
/* Ensure the view takes full height if the parent container is set up correctly */
.h-full {
    height: 100%;
}

.iframe-container {
    display: block;
}

.iframe-container > iframe {
    display: block;
}

.iframe-fallback {
    display: none;
}
</style>