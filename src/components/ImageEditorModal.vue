<template>
  <AppDialog :show="show" :title="$t('imageEditor.title')" width="max-w-2xl" flush data-no-swipe="true" @close="cancel">
    <div class="h-[calc(95dvh-9rem)] max-h-[70dvh] bg-gray-200 dark:bg-slate-900">
      <cropper
        v-if="imageUrl"
        ref="cropperRef"
        class="transparent-background-cropper h-full"
        :src="imageUrl"
        :stencil-props="{ aspectRatio: 16 / 9 }"
        :canvas="{ maxWidth: 512 }"
        :default-size="wholePicture"
        image-restriction="none"
      />
    </div>

    <template #footer>
      <button @click="rotateImage" class="btn-secondary mr-auto">
        <ArrowUturnRightIcon class="h-5 w-5" /> {{ $t('imageEditor.rotate') }}
      </button>
      <button @click="cancel" class="btn-secondary">{{ $t('general.cancel') }}</button>
      <button @click="confirm" class="btn-primary">{{ $t('general.confirm') }}</button>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { Cropper } from 'vue-advanced-cropper';
import { ArrowUturnRightIcon } from '@heroicons/vue/24/outline';
import AppDialog from '@/components/AppDialog.vue';
import 'vue-advanced-cropper/dist/style.css';

const props = defineProps<{
  show: boolean;
  imageUrl: string | null;
}>();

const emit = defineEmits<{
  (e: 'confirm', dataUrl: string): void;
  (e: 'cancel'): void;
}>();

const cropperRef = ref<InstanceType<typeof Cropper> | null>(null);
const rotation = ref(0);

/** Starts with as much of the picture as fits; the cropper's own default cuts off its edges. */
function wholePicture({ imageSize }: { imageSize: { width: number; height: number } }) {
  return { width: imageSize.width, height: imageSize.height };
}

function cancel() {
  emit('cancel');
}

function confirm() {
  if (cropperRef.value) {
    const { canvas } = cropperRef.value.getResult();
    if (canvas) {
      const resultDataUrl = canvas.toDataURL('image/webp', 0.75);
      emit('confirm', resultDataUrl);
    }
  }
}

function rotateImage() {
  if (cropperRef.value) {
    rotation.value = (rotation.value + 90) % 360;
    cropperRef.value.rotate(rotation.value);
  }
}
</script>

<style>
/* This style must be global (not scoped) to override the library's default styles */
.transparent-background-cropper .vue-advanced-cropper__background {
  background: transparent;
}
</style>