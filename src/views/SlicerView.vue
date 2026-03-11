<script setup lang="ts">
import {
  calculateCenterPosition,
  calculatePaperCanvasSize,
  calculateSvgPlotterBoundingBox,
  calculateSvgPlotterPosition,
  calculateXRulerValues,
  calculateYRulerValues,
} from "@/composables/useCoordinateTransforms";
import { useDragHandlers } from "@/composables/useDragHandlers";
import { useFileHandler } from "@/composables/useFileHandler";
import { useGcodeVisualization } from "@/composables/useGcodeVisualization";
import { useGcodeWorker } from "@/composables/useGcodeWorker";
import { usePlotterStore } from "@/composables/usePlotterStore";
import { type RasterProcessingMethod } from "@/composables/useRasterProcessor";
import { computed, onMounted, onUnmounted, ref, toRaw, watch } from "vue";

// Components
import BedCanvas from "@/components/BedCanvas.vue";
import DropZone from "@/components/DropZone.vue";
import LeftSidebar from "@/components/LeftSidebar.vue";

const plotterStore = usePlotterStore();
const plotters = plotterStore.getPlotters();

// Web Worker for G-code generation
const { generateGcodeAsync, generateGcodeFromRasterAsync, terminateWorker } =
  useGcodeWorker();

const selectedPlotterId = ref<string | null>(null);
const selectedPlotter = computed(
  (): import("@/composables/usePlotterStore").Plotter | null => {
    if (!selectedPlotterId.value) return null;
    return plotterStore.getPlotterById(selectedPlotterId.value) ?? null;
  },
);

// Bed canvas reference
const bedCanvas = ref<HTMLDivElement | null>(null);
const svgContainer = ref<HTMLDivElement | null>(null);
const canvasDimensions = ref({ width: 0, height: 0 });

// File handler composable
const {
  svgContent,
  isRasterImage,
  originalRasterFile,
  processedRasterData,
  handleDrop: handleFileDropBase,
  processRasterFile: processRasterFileBase,
  cropViewBoxToContent,
  clearSvg,
} = useFileHandler();

// Raster processing state
const rasterMethod = ref<RasterProcessingMethod>("dithering");
const rasterThreshold = ref(128);
const rasterInvert = ref(false);
const rasterDotSize = ref(0.5);
const rasterMaxResolution = ref(300);
const rasterLineSpacing = ref(1);
const isProcessingRaster = ref(false);
let rasterProcessTimeout: number | null = null;

// Drag handlers composable
const {
  isDragging,
  svgPositionPercent,
  startDrag: startSvgDrag,
  onDrag: onSvgDrag,
  stopDrag: stopSvgDrag,
  paperPositionPercent,
  startPaperDrag,
  onPaperDrag,
  stopPaperDrag,
} = useDragHandlers(canvasDimensions);

// G-code visualization composable
const { gcodePreviewCanvas, visualizeGcode: visualizeGcodeBase } =
  useGcodeVisualization(canvasDimensions);

const svgScale = ref(1);

// Computed: Convert percentage position to actual pixels for UI
const svgPosition = computed(() => ({
  x: svgPositionPercent.value.x * canvasDimensions.value.width,
  y: svgPositionPercent.value.y * canvasDimensions.value.height,
}));

// Computed optimal canvas size
const canvasStyle = computed((): Record<string, string> => {
  if (!selectedPlotter.value) {
    return {
      width: "0px",
      height: "0px",
    };
  }

  const maxWidth = 1200;
  const maxHeight = window.innerHeight - 280;
  const aspectRatio =
    selectedPlotter.value.bedWidth / selectedPlotter.value.bedHeight;

  let width = maxWidth;
  let height = width / aspectRatio;

  if (height > maxHeight) {
    height = maxHeight;
    width = height * aspectRatio;
  }

  return {
    width: `${width}px`,
    height: `${height}px`,
  };
});

// Auto-select first plotter
watch(
  plotters,
  (newPlotters) => {
    if (newPlotters.length > 0 && !selectedPlotterId.value) {
      selectedPlotterId.value = newPlotters[0].id;
    }
  },
  { immediate: true },
);

// Update canvas dimensions
watch(
  [bedCanvas, selectedPlotter],
  () => {
    if (bedCanvas.value) {
      const rect = bedCanvas.value.getBoundingClientRect();
      canvasDimensions.value = { width: rect.width, height: rect.height };
    }
  },
  { flush: "post" },
);

// Wrapper for file drop that resets position/scale and calls composable
const handleDrop = async (e: DragEvent) => {
  await handleFileDropBase(
    e,
    rasterMethod.value,
    rasterThreshold.value,
    rasterInvert.value,
    rasterMaxResolution.value,
    rasterDotSize.value,
    rasterLineSpacing.value,
  );

  // Reset position and scale after loading file
  svgPositionPercent.value = { x: 0, y: 0 };
  svgScale.value = 1;
};

// Wrapper for raster processing that sets loading state
const processRasterFile = async () => {
  if (!originalRasterFile.value) return;

  try {
    isProcessingRaster.value = true;

    await processRasterFileBase(
      rasterMethod.value,
      rasterThreshold.value,
      rasterInvert.value,
      rasterMaxResolution.value,
      rasterDotSize.value,
      rasterLineSpacing.value,
    );

    // Reset position and scale after processing
    svgPositionPercent.value = { x: 0, y: 0 };
    svgScale.value = 1;
  } catch (error) {
    alert(`Failed to process image: ${(error as Error).message}`);
  } finally {
    isProcessingRaster.value = false;
  }
};

const handleDragOver = (e: DragEvent) => {
  e.preventDefault();
};

const xRulerValues = computed(() => {
  const values = calculateXRulerValues(selectedPlotter.value);
  return {
    start: parseFloat(values.start as string),
    center: parseFloat(values.center as string),
    end: parseFloat(values.end as string),
  };
});

const yRulerValues = computed(() => {
  const values = calculateYRulerValues(selectedPlotter.value);
  return {
    start: parseFloat(values.start as string),
    center: parseFloat(values.center as string),
    end: parseFloat(values.end as string),
  };
});

const svgPlotterPosition = computed(() => {
  return calculateSvgPlotterPosition(
    svgPosition.value,
    selectedPlotter.value,
    canvasDimensions.value,
  );
});

const svgPlotterBoundingBox = computed(() => {
  if (!svgContent.value) return null;

  if (isRasterImage.value && isDragging.value) {
    return null;
  }

  return calculateSvgPlotterBoundingBox(
    svgContent.value,
    svgPosition.value,
    svgScale.value,
    selectedPlotter.value,
    canvasDimensions.value,
  );
});

// SVG drag handler wrappers
const startDrag = (e: MouseEvent) => {
  if (!svgContent.value || !canvasDimensions.value.width) return;
  startSvgDrag(e, svgPosition.value);
};

const onDrag = (e: MouseEvent) => {
  onSvgDrag(e);
};

const stopDrag = () => {
  stopSvgDrag();
};

// Clear SVG wrapper that also resets scale
const handleClearSvg = () => {
  clearSvg();
  svgPositionPercent.value = { x: 0, y: 0 };
  svgScale.value = 1;
};

watch(
  [
    rasterMethod,
    rasterThreshold,
    rasterInvert,
    rasterDotSize,
    rasterMaxResolution,
    rasterLineSpacing,
  ],
  () => {
    if (isRasterImage.value && originalRasterFile.value) {
      if (rasterProcessTimeout !== null) {
        clearTimeout(rasterProcessTimeout);
      }

      rasterProcessTimeout = window.setTimeout(() => {
        processRasterFile();
        rasterProcessTimeout = null;
      }, 300);
    }
  },
);

const moveToOrigin = () => {
  svgPositionPercent.value = { x: 0, y: 0 };
};

const centerOnBed = () => {
  if (!svgContent.value || !canvasDimensions.value.width) return;

  const centerPos = calculateCenterPosition(
    svgContent.value,
    svgScale.value,
    canvasDimensions.value,
  );

  if (centerPos) {
    // Convert pixel position to percentage
    svgPositionPercent.value = {
      x: centerPos.x / canvasDimensions.value.width,
      y: centerPos.y / canvasDimensions.value.height,
    };
  }
};

const paperSizes: Record<string, { width: number; height: number }> = {
  A2: { width: 420, height: 594 },
  A3: { width: 297, height: 420 },
  A4: { width: 210, height: 297 },
  A5: { width: 148, height: 210 },
};

const selectedPaper = ref<string | null>("A4");

// Computed paper position from composable
const paperPosition = computed(() => ({
  x: paperPositionPercent.value.x * canvasDimensions.value.width,
  y: paperPositionPercent.value.y * canvasDimensions.value.height,
}));

const paperCanvasSize = computed(() => {
  if (!selectedPaper.value) {
    return { width: 0, height: 0 };
  }

  const paper = paperSizes[selectedPaper.value];
  return calculatePaperCanvasSize(
    paper,
    selectedPlotter.value,
    canvasDimensions.value,
  );
});

// Paper drag handler wrappers that call composable functions
const handleStartPaperDrag = (e: MouseEvent) => {
  startPaperDrag(e, paperPosition.value);
  e.stopPropagation();
};

const handleOnPaperDrag = (e: MouseEvent) => {
  onPaperDrag(e);
};

const handleStopPaperDrag = () => {
  stopPaperDrag();
};

const selectPaper = (size: string | null) => {
  selectedPaper.value = size;
  if (size && canvasDimensions.value.width > 0) {
    const paperSize = paperCanvasSize.value;
    const centerPixelX = (canvasDimensions.value.width - paperSize.width) / 2;
    const centerPixelY = (canvasDimensions.value.height - paperSize.height) / 2;
    paperPositionPercent.value = {
      x: centerPixelX / canvasDimensions.value.width,
      y: centerPixelY / canvasDimensions.value.height,
    };
  }
};

// Center paper when canvas dimensions change
watch(
  [canvasDimensions, selectedPlotter],
  () => {
    if (selectedPaper.value && canvasDimensions.value.width > 0) {
      const paperSize = paperCanvasSize.value;
      const centerPixelX = (canvasDimensions.value.width - paperSize.width) / 2;
      const centerPixelY =
        (canvasDimensions.value.height - paperSize.height) / 2;

      paperPositionPercent.value = {
        x: centerPixelX / canvasDimensions.value.width,
        y: centerPixelY / canvasDimensions.value.height,
      };
    }

    if (
      generatedGcode.value &&
      showGcodePreview.value &&
      selectedPlotter.value
    ) {
      visualizeGcodeBase(generatedGcode.value, selectedPlotter.value);
    }
  },
  { flush: "post" },
);

let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  if (bedCanvas.value) {
    resizeObserver = new ResizeObserver(() => {
      if (bedCanvas.value) {
        const rect = bedCanvas.value.getBoundingClientRect();
        canvasDimensions.value = { width: rect.width, height: rect.height };
      }
    });
    resizeObserver.observe(bedCanvas.value);
  }

  window.addEventListener("resize", updateCanvasDimensions);
});

onUnmounted(() => {
  if (resizeObserver) {
    resizeObserver.disconnect();
  }
  window.removeEventListener("resize", updateCanvasDimensions);

  terminateWorker();
});

const updateCanvasDimensions = () => {
  if (bedCanvas.value) {
    const rect = bedCanvas.value.getBoundingClientRect();
    canvasDimensions.value = { width: rect.width, height: rect.height };
  }
};

const generatedGcode = ref<string>("");
const isSlicing = ref(false);
const showGcodePreview = ref(false);

watch(showGcodePreview, (newVal) => {
  if (newVal && generatedGcode.value && selectedPlotter.value) {
    setTimeout(
      () => visualizeGcodeBase(generatedGcode.value, selectedPlotter.value!),
      100,
    );
  }
});

const generateGcode = async () => {
  if (!selectedPlotter.value || !svgContent.value) return;

  isSlicing.value = true;
  generatedGcode.value = "";

  try {
    if (isRasterImage.value && processedRasterData.value) {
      generatedGcode.value = await generateGcodeFromRasterAsync({
        rasterData: {
          width: processedRasterData.value.width,
          height: processedRasterData.value.height,
          pixels: processedRasterData.value.pixels,
        },
        dotSize: rasterDotSize.value,
        lineSpacing: rasterLineSpacing.value,
        svgPosition: { ...svgPosition.value },
        svgScale: svgScale.value,
        canvasDimensions: { ...canvasDimensions.value },
        plotter: toRaw(selectedPlotter.value),
      });
    } else {
      generatedGcode.value = await generateGcodeAsync({
        svgContent: svgContent.value,
        svgPosition: { ...svgPosition.value },
        svgScale: svgScale.value,
        canvasDimensions: { ...canvasDimensions.value },
        plotter: toRaw(selectedPlotter.value),
      });
    }

    showGcodePreview.value = true;
    if (selectedPlotter.value) {
      setTimeout(
        () => visualizeGcodeBase(generatedGcode.value, selectedPlotter.value!),
        100,
      );
    }
  } catch (error) {
    generatedGcode.value =
      "; Error generating G-code\n; " + (error as Error).message;
  } finally {
    isSlicing.value = false;
  }
};

const downloadGcode = () => {
  if (!generatedGcode.value) return;

  const blob = new Blob([generatedGcode.value], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `plotter_${selectedPlotter.value?.name || "output"}_${Date.now()}.gcode`;
  a.click();
  URL.revokeObjectURL(url);
};
</script>

<template>
  <!-- Layout flex: Sidebar left + main area right -->
  <div class="min-h-screen bg-gray-100 flex">
    <!-- Left Sidebar - hidden when no file -->
    <LeftSidebar
      v-if="svgContent"
      :plotters="plotters"
      v-model:selected-plotter-id="selectedPlotterId"
      :selected-plotter="selectedPlotter"
      v-model:svg-scale="svgScale"
      :svg-plotter-position="svgPlotterPosition"
      :svg-plotter-bounding-box="svgPlotterBoundingBox"
      v-model:selected-paper="selectedPaper"
      v-model:show-gcode-preview="showGcodePreview"
      :generated-gcode="generatedGcode"
      :is-raster-image="isRasterImage"
      v-model:raster-method="rasterMethod"
      v-model:raster-threshold="rasterThreshold"
      v-model:raster-dot-size="rasterDotSize"
      v-model:raster-max-resolution="rasterMaxResolution"
      v-model:raster-line-spacing="rasterLineSpacing"
      v-model:raster-invert="rasterInvert"
      :is-processing-raster="isProcessingRaster"
      :is-slicing="isSlicing"
      @generate-gcode="generateGcode"
      @center-on-bed="centerOnBed"
      @move-to-origin="moveToOrigin"
      @crop-view-box="cropViewBoxToContent"
      @clear-svg="handleClearSvg"
      @select-paper="selectPaper"
      @download-gcode="downloadGcode"
    />

    <!-- Main Canvas Area -->
    <main class="flex-1 flex flex-col">
      <!-- Header when file is loaded -->
      <div
        v-if="svgContent"
        class="bg-white border-b border-gray-200 px-6 py-4"
      >
        <h1 class="text-2xl font-bold text-gray-800">Slicer</h1>
      </div>

      <!-- Main space: fullscreen drop zone OR canvas with controls -->
      <div class="flex-1 overflow-auto">
        <!-- VARIANT 1: Fullscreen drop zone - when NO file -->
        <DropZone
          v-if="!svgContent"
          :selected-plotter="selectedPlotter"
          @drop="handleDrop"
          @dragover="handleDragOver"
        />

        <!-- VARIANT 2: Bed Canvas - when file EXISTS -->
        <BedCanvas
          v-else
          v-model:bed-canvas="bedCanvas"
          v-model:svg-container="svgContainer"
          v-model:gcode-preview-canvas="gcodePreviewCanvas"
          :selected-plotter="selectedPlotter!"
          :canvas-style="canvasStyle"
          :canvas-dimensions="canvasDimensions"
          :svg-content="svgContent"
          :svg-position="svgPosition"
          :svg-scale="svgScale"
          :svg-plotter-bounding-box="svgPlotterBoundingBox"
          :x-ruler-values="xRulerValues"
          :y-ruler-values="yRulerValues"
          :selected-paper="selectedPaper"
          :paper-position="paperPosition"
          :paper-canvas-size="paperCanvasSize"
          :show-gcode-preview="showGcodePreview"
          @drop="handleDrop"
          @dragover="handleDragOver"
          @svg-mousedown="startDrag"
          @paper-mousedown="handleStartPaperDrag"
          @mousemove="
            (e) => {
              onDrag(e);
              handleOnPaperDrag(e);
            }
          "
          @mouseup="
            () => {
              stopDrag();
              handleStopPaperDrag();
            }
          "
          @mouseleave="
            () => {
              stopDrag();
              handleStopPaperDrag();
            }
          "
        />
      </div>
    </main>
  </div>
</template>
