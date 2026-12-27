<template>
    <AppDialog :show="isOpen" :title="$t('filterDrawer.title')" width="max-w-sm" drawer @close="closeDrawer">
        <div class="space-y-5">
            <!-- Status Filter -->
            <div class="filter-group-drawer">
                <label class="filter-label-drawer">{{ $t('filterDrawer.status') }}</label>
                <div class="filter-pill-group-drawer">
                    <button
                        v-for="option in localStatusOptions" :key="option.value"
                        @click="tempFilters.status = option.value"
                        :class="['filter-pill-drawer', tempFilters.status === option.value ? 'filter-pill-active-drawer' : 'filter-pill-inactive-drawer']">
                        {{ option.label }}
                    </button>
                </div>
            </div>

            <!-- SRS Lernstatus Filter -->
            <div class="filter-group-drawer">
                <label class="filter-label-drawer">{{ $t('filterDrawer.srsStatus') }}</label>
                <div class="filter-pill-group-drawer">
                    <button
                        v-for="option in localSrsOptions" :key="option.value"
                        @click="tempFilters.srsMode = option.value"
                        :class="['filter-pill-drawer', tempFilters.srsMode === option.value ? 'filter-pill-active-drawer' : 'filter-pill-inactive-drawer']">
                        {{ option.label }}
                    </button>
                </div>
            </div>
            
            <!-- Categorized Tag Filters (Now includes Part of Speech) -->
            <div v-for="[category, values] in Array.from(availableCategorizedTags.categories.entries()).sort((a, b) => a[0].localeCompare(b[0]))" :key="category" class="filter-group-drawer">
                <label :for="`drawer-category-${category}`" class="filter-label-drawer capitalize">{{ category.replace(/_/g, ' ') }}</label>
                <select :id="`drawer-category-${category}`" v-model="tempFilters.categorized[category]" class="filter-select-drawer">
                    <option :value="undefined">{{ $t('general.all') }}</option>
                    <option v-for="value in Array.from(values as Set<string>).sort()" :key="value" :value="value">{{ value }}</option>
                </select>
            </div>
            
            <!-- Simple Tag Filter -->
            <div v-if="availableCategorizedTags.simpleTags.size > 0" class="filter-group-drawer">
                <label for="drawer-simple-tag-filter" class="filter-label-drawer">{{ $t('filterDrawer.otherTags') }}</label>
                <select id="drawer-simple-tag-filter" v-model="tempFilters.simpleTag" class="filter-select-drawer">
                    <option :value="null">{{ $t('general.all') }}</option>
                    <option v-for="tagItem in Array.from(availableCategorizedTags.simpleTags).sort()" :key="tagItem" :value="tagItem">{{ tagItem }}</option>
                </select>
            </div>
        </div>

        <template #footer>
            <button @click="clearAndClose" type="button" class="btn-secondary">{{ $t('filterDrawer.reset') }}</button>
            <button @click="applyAndClose" type="button" class="btn-primary">{{ $t('general.apply') }}</button>
        </template>
    </AppDialog>
</template>

<script setup lang="ts">
import { watch, reactive, computed } from 'vue';
import AppDialog from '@/components/AppDialog.vue';
import { useI18n } from 'vue-i18n';
import type { UserState, SrsFilterMode, CategorizedTags } from '@/types';

type FilterValues = {
    status: UserState | 'ALL';
    srsMode: SrsFilterMode;
    simpleTag: string | null;
    categorized: Record<string, string>;
};

const { isOpen, currentFilters, availableCategorizedTags = { categories: new Map(), simpleTags: new Set() } } = defineProps<{
    isOpen: boolean;
    currentFilters: FilterValues;
    availableCategorizedTags?: CategorizedTags;
}>();

const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'apply-filters', filters: FilterValues): void;
    (e: 'clear-filters'): void;
}>();

const { t } = useI18n();

// Temporary filters within the drawer
const tempFilters = reactive<FilterValues>({
    status: currentFilters.status,
    srsMode: currentFilters.srsMode,
    simpleTag: currentFilters.simpleTag,
    categorized: { ...currentFilters.categorized },
});

const localStatusOptions = computed(() => [
    { value: 'ALL' as const, label: t('general.all') },
    { value: 'NONE' as const, label: t('dictionaryList.status.NONE') },
    { value: 'KEEP' as const, label: t('dictionaryList.status.KEEP') },
    { value: 'IGNORED' as const, label: t('dictionaryList.status.IGNORED') }
 ]);

 const localSrsOptions = computed(() => [
    { value: 'all' as const, label: t('dictionaryList.srsStatus.all') },
    { value: 'in_srs' as const, label: t('dictionaryList.srsStatus.in_srs') },
    { value: 'not_in_srs' as const, label: t('dictionaryList.srsStatus.not_in_srs') }
 ]);

// Update temporary filters when props change (e.g., if parent clears filters)
watch(() => currentFilters, (newFilters) => {
    tempFilters.status = newFilters.status;
    tempFilters.srsMode = newFilters.srsMode;
    tempFilters.simpleTag = newFilters.simpleTag;
    tempFilters.categorized = { ...newFilters.categorized };
}, { deep: true });


function closeDrawer() {
    emit('close');
}

function applyAndClose() {
    const cleanCategorized: Record<string, string> = {};
    for (const [key, value] of Object.entries(tempFilters.categorized)) {
        if (value) {
            cleanCategorized[key] = value;
        }
    }
    emit('apply-filters', { ...tempFilters, categorized: cleanCategorized });
    closeDrawer();
}

function clearAndClose() {
    emit('clear-filters');
    closeDrawer();
}

</script>

