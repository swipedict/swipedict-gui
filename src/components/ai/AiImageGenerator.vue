<template>
  <div class="mt-4 pt-4 border-t border-gray-200 dark:border-slate-700">
    <button type="button" @click="isOpen = !isOpen" :aria-expanded="isOpen" class="text-sm font-medium text-primary-600 dark:text-primary-400 hover:underline flex items-center gap-2">
      <SparklesIcon class="w-5 h-5" />
      {{ $t('ai.generateWithAi') }}
    </button>
    <transition name="collapse">
      <div v-if="isOpen" class="mt-3 space-y-3">
        <div>
          <label for="ai-prompt" class="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">{{ $t('ai.prompt') }}</label>
          <textarea id="ai-prompt" v-model="prompt" rows="4" class="w-full p-2 border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 text-sm shadow-sm"></textarea>
        </div>
        <button type="button" @click="generate" :disabled="isGenerating || !prompt.trim()" class="btn-primary w-full disabled:opacity-50">
          <LoadingSpinner v-if="isGenerating" class="-ml-1 mr-2 h-4 w-4" />
          {{ isGenerating ? $t('ai.generating') : $t('ai.generateImage') }}
        </button>
        <p class="text-xs text-gray-500 dark:text-slate-400">{{ $t('ai.cost') }}</p>
        <ReportAiAnswer v-if="reportable" source="image" :content="reportable" :dictionary-path="dictionaryPath" />
      </div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { SparklesIcon } from '@heroicons/vue/24/outline';
import LoadingSpinner from '@/components/LoadingSpinner.vue';
import ReportAiAnswer from '@/components/ai/ReportAiAnswer.vue';
import { useAppStore } from '@/stores/appStore';
import { getAvailableProviders } from '@/services/ai/AiImageFactory';

const { initialPrompt, dictionaryPath } = defineProps<{
  initialPrompt: string;
  dictionaryPath: string;
}>();

const emit = defineEmits<{
  (e: 'image-generated', dataUrl: string): void;
  (e: 'generation-error', message: string): void;
}>();

const { t } = useI18n();
const appStore = useAppStore();
const isOpen = ref(false);
const isGenerating = ref(false);
/** What the last picture was made from; the picture itself does not fit into a report. */
const reportable = ref('');
const prompt = ref(initialPrompt);

watch(() => initialPrompt, text => { prompt.value = text; });

async function generate() {
  const service = getAvailableProviders().find(({ providerName }) => appStore.apiKeys[providerName]);
  if (!service || isGenerating.value) return;
  isGenerating.value = true;
  emit('generation-error', '');
  const text = prompt.value.trim();
  try {
    const picture = await service.generateImage(appStore.apiKeys[service.providerName], text);
    reportable.value = `${service.imageModel}: ${text}`;
    emit('image-generated', picture);
  } catch (error) {
    emit('generation-error', t('ai.error', { error: error instanceof Error ? error.message : String(error) }));
  } finally {
    isGenerating.value = false;
  }
}
</script>
