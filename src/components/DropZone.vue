<script setup lang="ts">
import type { Plotter } from "@/composables/usePlotterStore";

interface Props {
  selectedPlotter: Plotter | null;
}

interface Emits {
  (e: "drop", event: DragEvent): void;
  (e: "dragover", event: DragEvent): void;
}

defineProps<Props>();
const emit = defineEmits<Emits>();
</script>

<template>
  <div
    class="h-full flex items-center justify-center p-12"
    @drop="emit('drop', $event)"
    @dragover="emit('dragover', $event)"
  >
    <div class="text-center max-w-md">
      <div class="mb-6">
        <svg class="mx-auto h-24 w-24 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
      </div>
      <h2 class="text-2xl font-bold text-gray-800 mb-2">
        Drop file here
      </h2>
      <p class="text-gray-600 mb-4">
        Supported formats:
      </p>
      <div class="flex justify-center gap-3 text-sm">
        <span class="px-3 py-1 bg-blue-100 text-blue-800 rounded-full font-semibold">SVG</span>
        <span class="px-3 py-1 bg-green-100 text-green-800 rounded-full font-semibold">PDF</span>
        <span class="px-3 py-1 bg-purple-100 text-purple-800 rounded-full font-semibold">PNG/JPG</span>
      </div>

      <!-- No plotter warning -->
      <div v-if="!selectedPlotter" class="mt-8 p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-left">
        <p class="text-sm text-yellow-800">
          <strong>⚠ No plotter selected</strong><br />
          Please configure a plotter first in the settings.
        </p>
      </div>
      
      <!-- Plotter info -->
      <div v-else class="mt-8 p-4 bg-gray-50 border border-gray-200 rounded-lg text-left">
        <p class="text-xs text-gray-600">
          <strong>Selected plotter:</strong> {{ selectedPlotter.name }}<br />
          <strong>Bed size:</strong> {{ selectedPlotter.bedWidth }} × {{ selectedPlotter.bedHeight }} mm
        </p>
      </div>
    </div>
  </div>
</template>
