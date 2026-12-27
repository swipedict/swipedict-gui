<template>
    <AppDialog :show="show" :title="$t('proposeWordModal.title', { dict: dictionaryTitle })" @close="closeModal">
        <div class="space-y-4 text-sm">
            <div class="form-section space-y-3">
                <div>
                    <label for="propose-source" class="section-title mb-1 block">{{ $t('proposeWordModal.sourceWord') }}</label>
                    <input id="propose-source" v-model.trim="sourceText" :placeholder="$t('proposeWordModal.sourcePlaceholder')" class="form-input" />
                </div>
                <div>
                    <label for="propose-target" class="section-title mb-1 block">{{ $t('proposeWordModal.targetWord') }}</label>
                    <input id="propose-target" v-model.trim="targetText" :placeholder="$t('proposeWordModal.targetPlaceholder')" class="form-input" />
                </div>
                <div>
                    <label for="propose-notes" class="section-title mb-1 block">{{ $t('feedbackEditor.notesLabel') }}</label>
                    <textarea id="propose-notes" v-model.trim="notes" :placeholder="$t('feedbackEditor.notesPlaceholder')" class="form-textarea" rows="3"></textarea>
                </div>
            </div>

            <!-- Contribution Checkbox -->
            <div class="form-section">
                <div class="flex items-start">
                    <div class="flex items-center h-5">
                        <input id="propose-contribution-checkbox" v-model="contributionAccepted" type="checkbox" class="focus:ring-blue-500 h-4 w-4 text-blue-600 border-gray-300 rounded"/>
                    </div>
                    <div class="ml-3 text-xs">
                        <label for="propose-contribution-checkbox" class="text-gray-600 dark:text-slate-400">
                            {{ $t('feedbackEditor.contributionCheckbox') }}</label>
                    </div>
                </div>
            </div>
        </div>

        <template #footer>
            <button @click="closeModal" class="btn-secondary">
                {{ $t('general.cancel') }}
            </button>
            <button
              @click="handleSubmit"
              :disabled="isSubmitting || !contributionAccepted || !sourceText || !targetText"
              class="btn-primary"
            >
                <LoadingSpinner v-if="isSubmitting" class="h-4 w-4" />
                {{ isSubmitting ? $t('general.submitting') : $t('general.submit') }}
            </button>
        </template>
    </AppDialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import AppDialog from '@/components/AppDialog.vue';
import LoadingSpinner from '@/components/LoadingSpinner.vue';

const props = defineProps<{
    show: boolean;
    isSubmitting: boolean;
    dictionaryTitle: string | undefined;
}>();

const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'submit', payload: { sourceText: string; targetText: string; notes: string }): void;
}>();


const sourceText = ref('');
const targetText = ref('');
const notes = ref('');
const contributionAccepted = ref(false);

watch(() => props.show, (newVal) => {
    if (newVal) {
        // Reset form when modal opens
        sourceText.value = '';
        targetText.value = '';
        notes.value = '';
        contributionAccepted.value = false;
    }
});

function closeModal() {
    emit('close');
}

function handleSubmit() {
    // --- FIX: Access isSubmitting via the props object ---
    if (props.isSubmitting || !contributionAccepted.value || !sourceText.value || !targetText.value) {
        return;
    }
    emit('submit', {
        sourceText: sourceText.value,
        targetText: targetText.value,
        notes: notes.value
    });
}
</script>

<style scoped>
@reference "../assets/main.css";
.form-section { @apply bg-gray-50 dark:bg-slate-800/50 p-3 rounded-md border border-gray-200 dark:border-slate-700; }
.section-title { @apply text-xs font-bold uppercase text-gray-500 dark:text-slate-400; }
.form-input, .form-textarea { @apply w-full p-1.5 border border-gray-300 dark:border-slate-600 rounded-md text-sm shadow-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder:text-gray-400 dark:placeholder:text-slate-500; }
</style>