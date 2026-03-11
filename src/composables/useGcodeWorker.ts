import { ref } from 'vue';
import type { GcodeGeneratorOptions, GcodeGeneratorRasterOptions, RasterData } from '@/composables/useGcodeGenerator';
import { parseSvgContent } from '@/composables/useGcodeGenerator';
import type { WorkerMessage, WorkerResponse } from '@/workers/gcode.worker';
import GcodeWorker from '@/workers/gcode.worker?worker';

export function useGcodeWorker() {
  const isGenerating = ref(false);
  const progress = ref(0);
  const generatedGcode = ref<string>('');
  const error = ref<string | null>(null);
  
  let worker: Worker | null = null;
  let resolveCallback: ((gcode: string) => void) | null = null;
  let rejectCallback: ((error: Error) => void) | null = null;

  const initWorker = () => {
    if (worker) {
      return;
    }

    worker = new GcodeWorker();

    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const { type, gcode: responseGcode, error: errorMsg, progress: prog } = event.data;

      if (type === 'progress') {
        progress.value = prog || 0;
      } else if (type === 'success') {
        isGenerating.value = false;
        generatedGcode.value = responseGcode || '';
        error.value = null;
        
        if (resolveCallback && responseGcode) {
          resolveCallback(responseGcode);
          resolveCallback = null;
          rejectCallback = null;
        }
      } else if (type === 'error') {
        isGenerating.value = false;
        error.value = errorMsg || 'Unknown error';
        
        if (rejectCallback) {
          rejectCallback(new Error(errorMsg || 'Unknown error'));
          resolveCallback = null;
          rejectCallback = null;
        }
      }
    });

    worker.addEventListener('error', (event) => {
      isGenerating.value = false;
      error.value = event.message || 'Worker error';
      
      if (rejectCallback) {
        rejectCallback(new Error(event.message || 'Worker error'));
        resolveCallback = null;
        rejectCallback = null;
      }
    });
  };

  const generateGcodeAsync = (options: GcodeGeneratorOptions): Promise<string> => {
    return new Promise((resolve, reject) => {
      initWorker();
      
      if (!worker) {
        reject(new Error('Worker not initialized'));
        return;
      }

      isGenerating.value = true;
      progress.value = 0;
      error.value = null;
      
      resolveCallback = resolve;
      rejectCallback = reject;

      try {
        // Parse SVG in main thread (requires DOM)
        const parsedSvg = parseSvgContent(options.svgContent);

        // Send parsed data to worker (doesn't require DOM)
        const message: WorkerMessage = {
          type: 'generate',
          options: {
            parsedSvg,
            svgPosition: options.svgPosition,
            svgScale: options.svgScale,
            canvasDimensions: options.canvasDimensions,
            plotter: options.plotter,
          }
        };

        worker.postMessage(message);
      } catch (err) {
        isGenerating.value = false;
        const errorMsg = (err as Error).message;
        error.value = errorMsg;
        reject(new Error(errorMsg));
      }
    });
  };

  /**
   * Generate G-code from raster data in worker
   */
  const generateGcodeFromRasterAsync = (rasterOptions: Omit<GcodeGeneratorRasterOptions, 'rasterData'> & { rasterData: RasterData }): Promise<string> => {
    return new Promise((resolve, reject) => {
      initWorker();
      
      if (!worker) {
        reject(new Error('Worker not initialized'));
        return;
      }

      isGenerating.value = true;
      progress.value = 0;
      error.value = null;
      
      resolveCallback = resolve;
      rejectCallback = reject;

      try {
        // Send raster data to worker (doesn't require SVG parsing)
        const message: WorkerMessage = {
          type: 'generate-raster',
          rasterOptions: rasterOptions as GcodeGeneratorRasterOptions
        };

        worker.postMessage(message);
      } catch (err) {
        isGenerating.value = false;
        const errorMsg = (err as Error).message;
        error.value = errorMsg;
        reject(new Error(errorMsg));
      }
    });
  };

  /**
   * Terminate worker
   */
  const terminateWorker = () => {
    if (worker) {
      worker.terminate();
      worker = null;
    }
    
    isGenerating.value = false;
    progress.value = 0;
    resolveCallback = null;
    rejectCallback = null;
  };

  return {
    isGenerating,
    progress,
    generatedGcode,
    error,
    generateGcodeAsync,
    generateGcodeFromRasterAsync,
    terminateWorker
  };
}
