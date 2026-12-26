<template>
    <div class="border border-gray-300 rounded bg-gray-50 shadow-inner relative overflow-hidden">
       <div class="relative">
           <canvas
             ref="canvasEl"
             class="w-full h-48 md:h-64 block transition-opacity duration-150"             :class="{
                'touch-not-allowed': isTouchDisabled && isTouchDeviceActive && isEditingEnabled,
                'cursor-crosshair': isEditingEnabled,
                'cursor-default opacity-60': !isEditingEnabled
             }"
             @pointerdown="handlePointerDown"
             @pointermove="handlePointerMove"
             @pointerup="handlePointerUp"
             @pointercancel="handlePointerUp"
             @lostpointercapture="handlePointerUp"
             :style="{ 'touch-action': isEditingEnabled ? 'none' : 'auto' }"
           >
           </canvas>
       </div>
      <div class="p-2 border-t bg-gray-100 flex flex-wrap gap-x-4 gap-y-2 items-center justify-between text-sm min-h-[44px]">
         <div class="flex gap-2 items-center">
             <button
                v-if="!isEditingEnabled"
                @click="enableEditing"
                class="px-3 py-1 bg-blue-500 text-white rounded shadow hover:bg-blue-600 transition text-xs font-semibold flex items-center gap-1"
             >
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" />
                  <path fill-rule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clip-rule="evenodd" />
                </svg>
                {{ $t('handwritingCanvas.activate') }}
             </button>
             <button @click="toggleTouchDisabled"
                     :class="[
                        'px-3 py-1 rounded transition-colors duration-150 flex items-center gap-1',
                        isTouchDisabled ? 'bg-blue-200 text-blue-800 ring-1 ring-blue-400' : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                     ]"
                     :aria-label="$t('handwritingCanvas.toggleTouch')"
                     :title="isTouchDisabled ? $t('handwritingCanvas.touchEnabledTooltip') : $t('handwritingCanvas.touchDisabledTooltip')">
                 <PencilIcon v-if="isTouchDisabled" class="h-5 w-5" />
                 <svg v-else xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"> <path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" /><path fill-rule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clip-rule="evenodd" /> </svg>
                <span class="sr-only">{{ isTouchDisabled ? 'Touch Disabled' : 'Touch Enabled' }}</span>
            </button>
             <span
               v-if="isEditingEnabled && isTouchDisabled && isTouchDeviceActive"
               class="text-gray-600 text-xs italic font-medium flex items-center"
             >
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                {{ $t('handwritingCanvas.stylusMouseOnly') }}
             </span>
         </div>
         <div v-if="isEditingEnabled" class="flex flex-wrap gap-x-4 gap-y-2 items-center">
             <div class="flex gap-1 items-center">
                 <span class="mr-1 font-medium text-xs">{{ $t('handwritingCanvas.color') }}</span>
                 <button
                    v-for="c in availableColors"
                    :key="c"
                    class="w-5 h-5 rounded-full border-2 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-blue-400 transition-all"
                    :style="{ backgroundColor: c, borderColor: selectedTool === 'pencil' && color === c ? '#3B82F6' : '#D1D5DB' }"
                    :aria-label="`Select ${c} color`"
                    @click="setColor(c)"
                    >
                 </button>
             </div>
             <div class="flex gap-2">
                  <button @click="toggleEraser"
                          :class="[
                              'px-3 py-1 rounded transition-colors duration-150 flex items-center gap-1',
                              selectedTool === 'eraser' ? 'bg-red-500 text-white ring-2 ring-red-300' : 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                          ]"
                          :aria-label="$t('handwritingCanvas.toggleEraser')"
                          :title="$t('handwritingCanvas.eraser')"
                          >
                     <BackspaceIcon class="h-5 w-5" />
                     <span class="sr-only">{{ $t('handwritingCanvas.eraser') }}</span>
                  </button>
                  <button @click="clearCanvas" :title="$t('handwritingCanvas.clearCanvas')" class="px-3 py-1 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded transition-colors duration-150" :aria-label="$t('handwritingCanvas.clearCanvas')" >
                       <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 inline-block" viewBox="0 0 20 20" fill="currentColor"> <path fill-rule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd" /> </svg>
                      <span class="sr-only">Clear</span>
                  </button>
             </div>
        </div>
         <div v-if="!isEditingEnabled" class="flex-grow"></div>
      </div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick, computed, watch } from 'vue';
import { BackspaceIcon, PencilIcon } from '@heroicons/vue/20/solid';
import type { HandwritingCanvasInstance } from '@/types';

const { initialDrawingDataUrl = null } = defineProps<{
    initialDrawingDataUrl?: string | null;
}>();


const isEditingEnabled = ref(false); 
const isTouchDisabled = ref(false);
const canvasEl = ref<HTMLCanvasElement | null>(null);
const ctx = ref<CanvasRenderingContext2D | null>(null);
const isDrawing = ref(false);
const allowedPointerType = ref<'pen' | 'mouse' | 'touch' | null>(null);
const color = ref('#000000');
const lineWidth = ref(3);
const eraserWidth = ref(20);
const selectedTool = ref<'pencil' | 'eraser'>('pencil');
const capturedPointerId = ref<number | null>(null);

const availableColors: string[] = ['#000000', '#FF0000', '#0000FF', '#008000', '#FFA500'];

let resizeObserver: ResizeObserver | null = null;
let hasUnsavedChanges = ref(false); // Track if drawing has occurred since last load/clear

const isTouchDeviceActive = computed(() => {
    if (typeof window !== 'undefined') {
        return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    }
    return false;
});

function enableEditing() {
    isEditingEnabled.value = true;
    if (canvasEl.value) {
        canvasEl.value.style.touchAction = 'none';
    }
}

function initializeCanvasContext(): CanvasRenderingContext2D | null {
    if (!canvasEl.value) return null;
    const context = canvasEl.value.getContext('2d', { willReadFrequently: true });
    if (!context) { console.error("Could not get 2D Context"); return null; }
    ctx.value = context;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    updateContextStyle(context);
    return context;
}

function updateContextStyle(context: CanvasRenderingContext2D) {
    context.lineWidth = selectedTool.value === 'eraser' ? eraserWidth.value : lineWidth.value;
    context.strokeStyle = color.value;
    context.globalCompositeOperation = selectedTool.value === 'eraser' ? 'destination-out' : 'source-over';
}

function resizeCanvas() {
    const context = ctx.value;
    if (!context || !canvasEl.value) return;
    
    // *** MODIFICATION START: Check canvas dimensions before getImageData ***
    if (canvasEl.value.width === 0 || canvasEl.value.height === 0) {
        // Canvas has no dimensions, likely not visible or styled to be 0x0.
        // Attempting getImageData would error. We can set dimensions here if needed.
        // For now, we'll just prevent the error.
        // console.warn("HandwritingCanvas: resizeCanvas called on a 0x0 canvas. Skipping getImageData.");
    }
    // *** MODIFICATION END ***

    let imageData: ImageData | null = null;
    // *** MODIFICATION START: Only try getImageData if dimensions are valid ***
    if (canvasEl.value.width > 0 && canvasEl.value.height > 0) {
        try { 
            imageData = context.getImageData(0, 0, canvasEl.value.width, canvasEl.value.height); 
        }
        catch (e) { 
            console.warn("HandwritingCanvas: Still could not get ImageData before resize, even with size check:", e); 
            imageData = null; 
        }
    }
    // *** MODIFICATION END ***


    const dpr = window.devicePixelRatio || 1;
    const displayWidth = canvasEl.value.offsetWidth;
    const displayHeight = canvasEl.value.offsetHeight;

    if (canvasEl.value.width !== displayWidth * dpr || canvasEl.value.height !== displayHeight * dpr) {
        canvasEl.value.width = displayWidth * dpr;
        canvasEl.value.height = displayHeight * dpr;
        context.scale(dpr, dpr); 
        updateContextStyle(context); 
        if (imageData && hasUnsavedChanges.value) { 
             context.putImageData(imageData, 0, 0); 
        } else if (initialDrawingDataUrl && !hasUnsavedChanges.value) {
            _loadDataUrlOntoCanvas(initialDrawingDataUrl, context, canvasEl.value);
        } else {
            // Canvas remains clear if no initial data or it was cleared and no new changes
        }
    }
}


function getCoordinates(event: PointerEvent): { x: number, y: number } {
    if (!canvasEl.value) return { x: 0, y: 0 };
    const rect = canvasEl.value.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function handlePointerDown(event: PointerEvent) {
  if (!isEditingEnabled.value) return;
  event.stopPropagation(); 

  if (!event.isPrimary || event.button !== 0 || !canvasEl.value) return;
  if (isTouchDisabled.value && event.pointerType === 'touch') return;
  const context = ctx.value; if (!context) return;

  allowedPointerType.value = event.pointerType as ('pen' | 'mouse' | 'touch');
  canvasEl.value.setPointerCapture(event.pointerId);
  capturedPointerId.value = event.pointerId;
  isDrawing.value = true;
  const { x, y } = getCoordinates(event);
  context.beginPath(); 
  context.arc(x, y, context.lineWidth / 2, 0, Math.PI * 2); 
  if (selectedTool.value === 'pencil') {
    context.fillStyle = context.strokeStyle; 
    context.fill();
  }
  context.beginPath(); 
  context.moveTo(x,y); 
  hasUnsavedChanges.value = true; // Mark changes
}

function handlePointerMove(event: PointerEvent) {
  if (!isEditingEnabled.value || !isDrawing.value || event.pointerId !== capturedPointerId.value || !canvasEl.value ) return;
  event.stopPropagation(); 

  if (isTouchDisabled.value && event.pointerType === 'touch') return;
  const context = ctx.value; if (!context) return;
  updateContextStyle(context); 
  const { x, y } = getCoordinates(event);
  context.lineTo(x, y);
  context.stroke();
  hasUnsavedChanges.value = true; // Mark changes
}

function handlePointerUp(event: PointerEvent) {
   if (event.pointerId !== capturedPointerId.value || !canvasEl.value) return;

   if (isDrawing.value) { 
       event.stopPropagation();
   }

   if (canvasEl.value.hasPointerCapture(event.pointerId)) {
       try { canvasEl.value.releasePointerCapture(event.pointerId); } catch(e) { /* ignore error */ }
   }
   capturedPointerId.value = null;

   if (!isDrawing.value) return; 
   isDrawing.value = false;
   allowedPointerType.value = null;
}

function setColor(newColor: string) { setColorInternal(newColor); }
function clearCanvas() { clearCanvasInternal(); }
function toggleEraser() {
    selectedTool.value = selectedTool.value === 'eraser' ? 'pencil' : 'eraser';
    if (ctx.value) updateContextStyle(ctx.value);
}
function toggleTouchDisabled() { isTouchDisabled.value = !isTouchDisabled.value; }


function setColorInternal(newColor: string) {
    color.value = newColor;
    selectedTool.value = 'pencil';
    if (ctx.value) updateContextStyle(ctx.value);
}

function _clearCanvasContext(context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
    const currentTransform = context.getTransform();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(currentTransform);
}

function clearCanvasInternal() {
    const context = ctx.value;
    if (!context || !canvasEl.value) return;
    _clearCanvasContext(context, canvasEl.value);
    hasUnsavedChanges.value = false; // Reset unsaved changes flag
    isEditingEnabled.value = false; 
    if (canvasEl.value) { canvasEl.value.style.touchAction = 'auto'; } 
}

function _loadDataUrlOntoCanvas(dataUrl: string, context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
    const img = new Image();
    img.onload = () => {
        _clearCanvasContext(context, canvas); 
        const dpr = window.devicePixelRatio || 1;
        context.drawImage(img, 0, 0, canvas.width / dpr, canvas.height / dpr);
        hasUnsavedChanges.value = false; 
    };
    img.onerror = (err) => {
        console.error("HandwritingCanvas: Failed to load drawing image for canvas:", err);
        _clearCanvasContext(context, canvas); 
        hasUnsavedChanges.value = false;
    };
    img.src = dataUrl;
}

function loadInitialDrawing() {
     nextTick(() => {
         isEditingEnabled.value = false;
         if (canvasEl.value) { canvasEl.value.style.touchAction = 'auto'; }

         const context = ctx.value;
         const canvas = canvasEl.value;

         if (initialDrawingDataUrl && canvas && context) {
            _loadDataUrlOntoCanvas(initialDrawingDataUrl, context, canvas);
        } else if (context && canvas) { 
             _clearCanvasContext(context, canvas);
             hasUnsavedChanges.value = false;
        }
     });
}

function exportDrawing(): string {
    if (canvasEl.value && ctx.value) {
        if (!hasUnsavedChanges.value && !initialDrawingDataUrl) {
            if (canvasEl.value.width > 0 && canvasEl.value.height > 0) { // Check dimensions before getImageData
                try {
                     const pixelBuffer = new Uint32Array(ctx.value.getImageData(0, 0, canvasEl.value.width, canvasEl.value.height).data.buffer);
                     if (!pixelBuffer.some(pixel => pixel !== 0)) {
                         return ""; 
                     }
                } catch (e) {
                    console.warn("HandwritingCanvas: Could not check if canvas is blank for export:", e);
                }
            } else { // Canvas is 0x0, so it's blank
                return "";
            }
        }
        return canvasEl.value.toDataURL('image/png', 0.9);
    }
    return '';
}

onMounted(() => {
    nextTick(() => {
        if (canvasEl.value) {
            const context = initializeCanvasContext();
            if(context) {
                resizeCanvas(); 
                resizeObserver = new ResizeObserver(resizeCanvas);
                resizeObserver.observe(canvasEl.value);
                loadInitialDrawing(); 
                canvasEl.value.style.touchAction = 'auto'; 
            } else { console.error("HandwritingCanvas: Failed to get canvas context on mount."); }
        } else { console.error("HandwritingCanvas: Canvas element not found on mount."); }
    });
});

onUnmounted(() => {
    if (resizeObserver && canvasEl.value) { resizeObserver.unobserve(canvasEl.value); }
    if (resizeObserver) { resizeObserver.disconnect(); }
     if (capturedPointerId.value !== null && canvasEl.value?.hasPointerCapture(capturedPointerId.value)) {
         try { canvasEl.value.releasePointerCapture(capturedPointerId.value); } catch(e){}
     }
});

watch(() => initialDrawingDataUrl, (newDataUrl, oldDataUrl) => {
    if (newDataUrl !== oldDataUrl) {
        loadInitialDrawing();
    }
});


defineExpose<HandwritingCanvasInstance>({
  exportDrawing,
  clearCanvas: clearCanvasInternal
});
</script>

<style scoped>
.touch-not-allowed {
    cursor: not-allowed;
}
button {
    transition: background-color 0.2s ease;
}
</style>