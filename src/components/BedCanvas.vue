<script setup lang="ts">
import type { Plotter } from "@/composables/usePlotterStore";
import { getOriginPosition } from "@/composables/useCoordinateTransforms";

interface Props {
  selectedPlotter: Plotter;
  canvasStyle: Record<string, string>;
  canvasDimensions: { width: number; height: number };
  svgContent: string | null;
  svgPosition: { x: number; y: number };
  svgScale: number;
  svgPlotterBoundingBox: any;
  xRulerValues: { start: number; center: number; end: number };
  yRulerValues: { start: number; center: number; end: number };
  selectedPaper: string | null;
  paperPosition: { x: number; y: number };
  paperCanvasSize: { width: number; height: number };
  showGcodePreview: boolean;
}

interface Emits {
  (e: "drop", event: DragEvent): void;
  (e: "dragover", event: DragEvent): void;
  (e: "svgMousedown", event: MouseEvent): void;
  (e: "paperMousedown", event: MouseEvent): void;
  (e: "mousemove", event: MouseEvent): void;
  (e: "mouseup"): void;
  (e: "mouseleave"): void;
}

defineProps<Props>();
const emit = defineEmits<Emits>();

const bedCanvas = defineModel<HTMLDivElement | null>("bedCanvas");
const svgContainer = defineModel<HTMLDivElement | null>("svgContainer");
const gcodePreviewCanvas = defineModel<HTMLCanvasElement | null>("gcodePreviewCanvas");
</script>

<template>
  <div class="p-6">
    <!-- Bed Canvas -->
    <div
      ref="bedCanvas"
      class="relative bg-gray-50 border-2 border-gray-300 rounded-lg mx-auto"
      :style="canvasStyle"
      @drop="emit('drop', $event)"
      @dragover="emit('dragover', $event)"
      @mousemove="emit('mousemove', $event)"
      @mouseup="emit('mouseup')"
      @mouseleave="emit('mouseleave')"
    >
      <!-- Grid pattern -->
      <div
        class="absolute inset-0 opacity-20 pointer-events-none"
        :style="{
          backgroundImage:
            'repeating-linear-gradient(0deg, #ccc 0, #ccc 1px, transparent 1px, transparent 50px), repeating-linear-gradient(90deg, #ccc 0, #ccc 1px, transparent 1px, transparent 50px)',
          backgroundSize: '50px 50px',
        }"
      />

      <!-- Origin marker -->
      <div
        v-if="canvasDimensions.width > 0"
        class="absolute w-4 h-4 bg-red-500 rounded-full border-2 border-white shadow-lg z-10"
        :style="{
          left:
            getOriginPosition(
              selectedPlotter.originCorner,
              canvasDimensions.width,
              canvasDimensions.height,
            ).x + 'px',
          top:
            getOriginPosition(
              selectedPlotter.originCorner,
              canvasDimensions.width,
              canvasDimensions.height,
            ).y + 'px',
          transform: 'translate(-50%, -50%)',
        }"
      />

      <!-- Axis labels -->
      <div
        v-if="selectedPlotter"
        class="absolute -bottom-6 left-1/2 transform -translate-x-1/2 text-xs font-semibold text-gray-600"
      >
        X Axis ({{ selectedPlotter.invertX ? "inverted" : "normal" }})
      </div>
      <div
        v-if="selectedPlotter"
        class="absolute -left-12 top-1/2 transform -translate-y-1/2 -rotate-90 text-xs font-semibold text-gray-600"
      >
        Y Axis ({{ selectedPlotter.invertY ? "inverted" : "normal" }})
      </div>

      <!-- Rulers -->
      <div
        class="absolute -top-6 left-0 right-0 flex justify-between px-2 text-xs text-gray-500"
      >
        <span>{{ xRulerValues.start }} mm</span>
        <span>{{ xRulerValues.center }} mm</span>
        <span>{{ xRulerValues.end }} mm</span>
      </div>
      <div
        class="absolute -left-12 top-0 bottom-0 flex flex-col justify-between py-2 text-xs text-gray-500"
      >
        <span>{{ yRulerValues.start }} mm</span>
        <span>{{ yRulerValues.center }} mm</span>
        <span>{{ yRulerValues.end }} mm</span>
      </div>

      <!-- Paper Sheet -->
      <div
        v-if="selectedPaper"
        class="absolute bg-white border-2 border-blue-400 shadow-md cursor-move z-0"
        :style="{
          left: paperPosition.x + 'px',
          top: paperPosition.y + 'px',
          width: paperCanvasSize.width + 'px',
          height: paperCanvasSize.height + 'px',
        }"
        @mousedown="emit('paperMousedown', $event)"
      >
        <div
          class="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <span class="text-blue-400 text-xl font-bold opacity-50">{{
            selectedPaper
          }}</span>
        </div>
      </div>

      <!-- SVG Content -->
      <div
        v-if="svgContent"
        ref="svgContainer"
        class="absolute cursor-move z-10"
        :style="{
          left: svgPosition.x + 'px',
          top: svgPosition.y + 'px',
          transform: `scale(${svgScale})`,
          transformOrigin: 'top left',
        }"
        @mousedown="emit('svgMousedown', $event)"
        v-html="svgContent"
      />

      <!-- SVG Bounding Box Overlay (shows full viewBox area, not just paths) -->
      <div
        v-if="svgContent && svgPlotterBoundingBox"
        class="absolute border-2 border-red-500 pointer-events-none z-20 bg-red-500 bg-opacity-5"
        :style="{
          left: svgPlotterBoundingBox.canvasBounds.left + 'px',
          top: svgPlotterBoundingBox.canvasBounds.top + 'px',
          width: svgPlotterBoundingBox.canvasBounds.width + 'px',
          height: svgPlotterBoundingBox.canvasBounds.height + 'px',
        }"
      >
        <div class="absolute -top-6 left-0 text-xs font-bold text-red-600 bg-white px-1 rounded shadow">
          {{ svgPlotterBoundingBox?.width.toFixed(1) }} × {{ svgPlotterBoundingBox?.height.toFixed(1) }} mm
        </div>
        <div class="absolute -bottom-6 right-0 text-xs font-bold text-red-600 bg-white px-1 rounded shadow">
          Position: {{ svgPlotterBoundingBox?.minX.toFixed(1) }}, {{ svgPlotterBoundingBox?.minY.toFixed(1) }} mm
        </div>
      </div>

      <!-- G-code Preview Canvas -->
      <canvas
        v-if="showGcodePreview"
        ref="gcodePreviewCanvas"
        class="absolute inset-0 pointer-events-none z-30"
        :style="{
          width: '100%',
          height: '100%',
        }"
      />
    </div>
    <!-- End of Bed Canvas -->
  </div>
</template>
