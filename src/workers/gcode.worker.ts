/// <reference lib="webworker" />

import { generateGcodeFromParsed, generateGcodeFromRaster } from '@/composables/useGcodeGenerator';
import type { GcodeGeneratorWorkerOptions, GcodeGeneratorRasterOptions } from '@/composables/useGcodeGenerator';

export interface WorkerMessage {
  type: 'generate' | 'generate-raster';
  options?: GcodeGeneratorWorkerOptions;
  rasterOptions?: GcodeGeneratorRasterOptions;
}

export interface WorkerResponse {
  type: 'success' | 'error' | 'progress';
  gcode?: string;
  error?: string;
  progress?: number;
}

// Obsługa komunikatów z głównego wątku
self.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
  const { type, options, rasterOptions } = event.data;

  if (type === 'generate' && options) {
    try {
      // Wysyłamy progress
      self.postMessage({ 
        type: 'progress', 
        progress: 0 
      } as WorkerResponse);

      // Generujemy G-code z już sparsowanych danych SVG
      const gcode = generateGcodeFromParsed(options);

      // Wysyłamy progress
      self.postMessage({ 
        type: 'progress', 
        progress: 100 
      } as WorkerResponse);

      // Zwracamy wynik
      self.postMessage({ 
        type: 'success', 
        gcode 
      } as WorkerResponse);
    } catch (error) {
      // Zwracamy błąd
      self.postMessage({ 
        type: 'error', 
        error: (error as Error).message 
      } as WorkerResponse);
    }
  } else if (type === 'generate-raster' && rasterOptions) {
    try {
      // Wysyłamy progress
      self.postMessage({ 
        type: 'progress', 
        progress: 0 
      } as WorkerResponse);

      // Generujemy G-code bezpośrednio z danych rastrowych
      const gcode = generateGcodeFromRaster(rasterOptions);

      // Wysyłamy progress
      self.postMessage({ 
        type: 'progress', 
        progress: 100 
      } as WorkerResponse);

      // Zwracamy wynik
      self.postMessage({ 
        type: 'success', 
        gcode 
      } as WorkerResponse);
    } catch (error) {
      // Zwracamy błąd
      self.postMessage({ 
        type: 'error', 
        error: (error as Error).message 
      } as WorkerResponse);
    }
  }
});
