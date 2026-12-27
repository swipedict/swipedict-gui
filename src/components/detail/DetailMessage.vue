<template>
    <!-- Instead of the word, when there is none to show. -->
    <div class="p-4 md:p-6 text-center">
        <p class="font-semibold">{{ title }}</p>
        <p class="text-sm mb-4">{{ message }}</p>
        <button type="button" class="btn-primary" @click="$emit('back')">{{ $t('detailView.backButton') }}</button>
    </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; message: string }>();
defineEmits<{ (e: 'back'): void }>();
</script>
