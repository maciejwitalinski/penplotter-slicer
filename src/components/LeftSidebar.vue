<script setup lang="ts">
import type { Plotter } from "@/composables/usePlotterStore";
import type { RasterProcessingMethod } from "@/composables/useRasterProcessor";
import { el } from "element-plus/es/locales.mjs";

interface Props {
  plotters: Plotter[];
  selectedPlotterId: string | null;
  selectedPlotter: Plotter | null;
  svgScale: number;
  svgPlotterPosition: { x: number; y: number };
  svgPlotterBoundingBox: any;
  selectedPaper: string | null;
  showGcodePreview: boolean;
  generatedGcode: string;
  isRasterImage: boolean;
  rasterMethod: RasterProcessingMethod;
  rasterThreshold: number;
  rasterDotSize: number;
  rasterMaxResolution: number;
  rasterLineSpacing: number;
  rasterInvert: boolean;
  isProcessingRaster: boolean;
  isSlicing: boolean;
}

interface Emits {
  (e: "update:selectedPlotterId", value: string | null): void;
  (e: "update:svgScale", value: number): void;
  (e: "update:selectedPaper", value: string | null): void;
  (e: "update:showGcodePreview", value: boolean): void;
  (e: "update:rasterMethod", value: RasterProcessingMethod): void;
  (e: "update:rasterThreshold", value: number): void;
  (e: "update:rasterDotSize", value: number): void;
  (e: "update:rasterMaxResolution", value: number): void;
  (e: "update:rasterLineSpacing", value: number): void;
  (e: "update:rasterInvert", value: boolean): void;
  (e: "generateGcode"): void;
  (e: "downloadGcode"): void;
  (e: "centerOnBed"): void;
  (e: "moveToOrigin"): void;
  (e: "cropViewBox"): void;
  (e: "clearSvg"): void;
  (e: "selectPaper", size: string | null): void;
}

defineProps<Props>();
const emit = defineEmits<Emits>();
</script>

<template>
  <aside class="w-80 bg-white shadow-lg overflow-y-auto flex-shrink-0">
    <div class="p-6 space-y-6">
      <!-- Header -->
      <div>
        <h1 class="text-2xl font-bold text-gray-800 mb-1">Pen Plotter</h1>
        <p class="text-sm text-gray-500">Slicer Settings</p>
      </div>

      <div class="border-t border-gray-200"></div>

      <!-- Plotter Selection -->
      <div class="space-y-2">
        <label class="text-sm font-semibold text-gray-700">Plotter:</label>
        <el-select
          :model-value="selectedPlotterId"
          @update:model-value="emit('update:selectedPlotterId', $event)"
          placeholder="Select plotter"
          size="default"
          class="w-full"
        >
          <el-option
            v-for="plotter in plotters"
            :key="plotter.id"
            :label="plotter.name"
            :value="plotter.id"
          />
        </el-select>
        <div v-if="selectedPlotter" class="text-xs text-gray-600">
          Bed: {{ selectedPlotter.bedWidth }} ×
          {{ selectedPlotter.bedHeight }} mm
          <br />
          Origin: {{ selectedPlotter.originCorner }}
          <br />
          Marker: {{ selectedPlotter.markerLineWidth }} mm
        </div>
      </div>

      <div class="border-t border-gray-200"></div>

      <!-- Control Buttons -->
      <div class="space-y-2">
        <el-button
          @click="emit('generateGcode')"
          :disabled="!selectedPlotter || isSlicing"
          type="primary"
          size="default"
          class="w-full"
          :loading="isSlicing"
        >
          {{ isSlicing ? "Slicing..." : "Generate G-code" }}
        </el-button>
        <el-button
          @click="emit('downloadGcode')"
          :disabled="!generatedGcode"
          size="default"
          class="w-full disabled:bg-gray-300 text-white bg-green-700 m-0"
        >
          Download G-code
        </el-button>
        <br />
      </div>
      
      <div class="grid grid-cols-2 gap-2 mt-2">
        <el-button @click="emit('centerOnBed')" size="small">
          Center
        </el-button>
        <el-button @click="emit('moveToOrigin')" size="small">
          To Origin
        </el-button>
        <el-button @click="emit('cropViewBox')" class="ml-0" size="small">
          Crop ViewBox
        </el-button>
        <el-button @click="emit('clearSvg')" size="small" type="danger">
          Clear
        </el-button>
      </div>

      <div class="border-t border-gray-200"></div>

      <!-- SVG Scale -->
      <div class="space-y-2">
        <label class="text-sm font-semibold text-gray-700">Scale:</label>
        <el-slider
          :model-value="svgScale"
          @update:model-value="emit('update:svgScale', $event)"
          :min="0.01"
          :max="3"
          :step="0.01"
        />
        <div class="text-xs text-gray-600 text-center">
          {{ svgScale.toFixed(2) }}x
        </div>
      </div>

      <div class="border-t border-gray-200"></div>

      <!-- SVG Position Info -->
      <div class="text-xs text-gray-600">
        <div class="font-semibold mb-1">Position on Bed:</div>
        <div>X: {{ svgPlotterPosition.x.toFixed(1) }} mm</div>
        <div>Y: {{ svgPlotterPosition.y.toFixed(1) }} mm</div>
      </div>

      <div class="border-t border-gray-200"></div>

      <!-- Paper Size Selection -->
      <div class="space-y-2">
        <label class="text-sm font-semibold text-gray-700">Paper Sheet:</label>
        <div class="grid grid-cols-2 gap-2">
          <el-button
            @click="emit('selectPaper', null)"
            :type="selectedPaper === null ? 'primary' : 'default'"
            size="small"
          >
            None
          </el-button>
          <el-button
            @click="emit('selectPaper', 'A2')"
            :type="selectedPaper === 'A2' ? 'primary' : 'default'"
            size="small"
          >
            A2
          </el-button>
          <el-button
            @click="emit('selectPaper', 'A3')"
            :type="selectedPaper === 'A3' ? 'primary' : 'default'"
            size="small"
          >
            A3
          </el-button>
          <el-button
            @click="emit('selectPaper', 'A4')"
            :type="selectedPaper === 'A4' ? 'primary' : 'default'"
            size="small"
          >
            A4
          </el-button>
          <el-button
            @click="emit('selectPaper', 'A5')"
            :type="selectedPaper === 'A5' ? 'primary' : 'default'"
            size="small"
          >
            A5
          </el-button>
        </div>
        <div class="text-xs text-gray-500">
          A2: 420×594mm, A3: 297×420mm,<br />
          A4: 210×297mm, A5: 148×210mm
        </div>
      </div>

      <div class="border-t border-gray-200"></div>

      <!-- G-code Preview Toggle -->
      <div class="space-y-2">
        <el-checkbox
          :model-value="showGcodePreview"
          @update:model-value="emit('update:showGcodePreview', $event)"
          :disabled="!generatedGcode"
        >
          Show G-code Preview
        </el-checkbox>
      </div>

      <div class="border-t border-gray-200"></div>

      <!-- Raster Processing Options -->
      <div v-if="isRasterImage" class="space-y-4">
        <h3 class="text-sm font-semibold text-gray-700">
          🖼️ Raster Processing
        </h3>

        <!-- Method Selection -->
        <div>
          <label class="text-xs font-semibold text-gray-600 mb-1 block">
            Method
          </label>
          <el-select
            :model-value="rasterMethod"
            @update:model-value="emit('update:rasterMethod', $event)"
            size="small"
            class="w-full"
            :disabled="isProcessingRaster"
          >
            <el-option label="Threshold" value="threshold" />
            <el-option label="Dithering" value="dithering" />
          </el-select>
        </div>

        <!-- Threshold slider (only for threshold method) -->
        <div v-if="rasterMethod === 'threshold'">
          <label class="text-xs font-semibold text-gray-600 mb-1 block">
            Threshold: {{ rasterThreshold }}
          </label>
          <el-slider
            :model-value="rasterThreshold"
            @update:model-value="emit('update:rasterThreshold', $event)"
            :min="0"
            :max="255"
            :disabled="isProcessingRaster"
          />
        </div>

        <!-- Dot size -->
        <div>
          <label class="text-xs font-semibold text-gray-600 mb-1 block">
            Dot Size: {{ rasterDotSize }} mm/px
          </label>
          <el-slider
            :model-value="rasterDotSize"
            @update:model-value="emit('update:rasterDotSize', $event)"
            :min="0.1"
            :max="2"
            :step="0.1"
            :disabled="isProcessingRaster"
          />
        </div>

        <!-- Max Resolution -->
        <div>
          <label class="text-xs font-semibold text-gray-600 mb-1 block">
            Max Resolution: {{ rasterMaxResolution }}px
          </label>
          <el-slider
            :model-value="rasterMaxResolution"
            @update:model-value="emit('update:rasterMaxResolution', $event)"
            :min="100"
            :max="1000"
            :step="50"
            :disabled="isProcessingRaster"
          />
        </div>

        <!-- Line Spacing -->
        <div>
          <label class="text-xs font-semibold text-gray-600 mb-1 block">
            Line Spacing: {{ rasterLineSpacing }}x
          </label>
          <el-slider
            :model-value="rasterLineSpacing"
            @update:model-value="emit('update:rasterLineSpacing', $event)"
            :min="1"
            :max="10"
            :step="1"
            :disabled="isProcessingRaster"
          />
        </div>

        <!-- Invert -->
        <div>
          <el-checkbox
            :model-value="rasterInvert"
            @update:model-value="emit('update:rasterInvert', $event)"
            :disabled="isProcessingRaster"
          >
            Invert colors
          </el-checkbox>
        </div>

        <div
          v-if="isProcessingRaster"
          class="text-center text-xs text-blue-600"
        >
          Processing image...
        </div>

        <div class="p-2 bg-yellow-50 border border-yellow-200 rounded text-xs">
          <strong>💡 Tips:</strong>
          <ul class="list-disc ml-4 mt-1 space-y-1">
            <li>Lower resolution = faster</li>
            <li>Higher line spacing = faster</li>
          </ul>
        </div>
      </div>

      <!-- SVG Bounding Box Info -->
      <div
        v-if="svgPlotterBoundingBox && selectedPlotter"
        class="text-xs space-y-1"
      >
        <div class="font-semibold text-gray-700">SVG ViewBox:</div>
        <div class="text-gray-600">
          {{ svgPlotterBoundingBox.width.toFixed(1) }} ×
          {{ svgPlotterBoundingBox.height.toFixed(1) }} mm
        </div>
        <div
          class="font-semibold"
          :class="
            svgPlotterBoundingBox.minX < 0 ||
            svgPlotterBoundingBox.minY < 0 ||
            svgPlotterBoundingBox.maxX > selectedPlotter.bedWidth ||
            svgPlotterBoundingBox.maxY > selectedPlotter.bedHeight
              ? 'text-red-600'
              : 'text-green-600'
          "
        >
          {{
            svgPlotterBoundingBox.minX < 0 ||
            svgPlotterBoundingBox.minY < 0 ||
            svgPlotterBoundingBox.maxX > selectedPlotter.bedWidth ||
            svgPlotterBoundingBox.maxY > selectedPlotter.bedHeight
              ? "⚠ Outside bed!"
              : "✓ Fits on bed"
          }}
        </div>
      </div>
    </div>
  </aside>
</template>
