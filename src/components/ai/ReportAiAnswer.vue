<template>
    <button
        type="button"
        class="text-xs text-gray-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:underline disabled:no-underline disabled:opacity-70"
        :disabled="isSent"
        @click="isOpen = true"
    >{{ isSent ? $t('aiReport.done') : $t('aiReport.button') }}</button>

    <!-- Google Play asks for this wherever an AI answers. The mail goes to the owner of the app. -->
    <AppDialog :show="isOpen" :title="$t('aiReport.title')" @close="isOpen = false">
        <div class="space-y-3 text-sm text-gray-700 dark:text-slate-300">
            <p>{{ $t('aiReport.explain') }}</p>
            <blockquote class="max-h-40 overflow-y-auto border-l-2 border-gray-300 dark:border-slate-600 pl-3 whitespace-pre-line break-words text-gray-900 dark:text-slate-100">{{ content }}</blockquote>
            <textarea
                v-model="notes"
                rows="2"
                maxlength="1000"
                :placeholder="$t('aiReport.notes')"
                :aria-label="$t('aiReport.notes')"
                class="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100"
            ></textarea>
        </div>
        <template #footer>
            <button type="button" class="btn-secondary" @click="isOpen = false">{{ $t('general.cancel') }}</button>
            <button type="button" class="btn-primary" :disabled="isSending" @click="send">
                {{ isSending ? $t('general.submitting') : $t('aiReport.send') }}
            </button>
        </template>
    </AppDialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import AppDialog from '@/components/AppDialog.vue';
import { submitFeedback } from '@/services/feedbackService';
import type { AiReportPayload } from '@/services/feedbackText';

const { source, content, dictionaryPath } = defineProps<{
    source: AiReportPayload['source'];
    /** What the AI said, as it goes into the mail. */
    content: string;
    dictionaryPath: string;
}>();

const isOpen = ref(false);
const isSending = ref(false);
const isSent = ref(false);
const notes = ref('');

watch(() => content, () => { isSent.value = false; notes.value = ''; });

async function send() {
    isSending.value = true;
    const { success } = await submitFeedback({ type: 'aiReport', source, content, dictionaryPath, notes: notes.value });
    isSending.value = false;
    if (!success) return;
    isSent.value = true;
    isOpen.value = false;
}
</script>
