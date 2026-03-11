export type RasterProcessingMethod = 'threshold' | 'dithering' | 'shape-detection';

export interface RasterProcessingOptions {
  method: RasterProcessingMethod;
  threshold?: number; // 0-255, default 128
  invert?: boolean;
  maxResolution?: number; // max pixels per dimension, default 300
  lineSpacing?: number; // co która linia (1 = wszystkie, 2 = co druga)
}

export interface ProcessedRasterData {
  width: number;
  height: number;
  pixels: Uint8Array; // Binary: 0 = white, 1 = black
}

/**
 * Load image to canvas and get pixel data
 * Scales large images to maximum resolution for performance
 */
export async function loadImageData(
  file: File,
  maxDimension: number = 300
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Cannot create 2D context'));
        return;
      }

      // Scale image if too large (for performance)
      let width = img.width;
      let height = img.height;
      
      if (width > maxDimension || height > maxDimension) {
        const scale = maxDimension / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      canvas.width = width;
      canvas.height = height;
      ctx.drawImage(img, 0, 0, width, height);

      const imageData = ctx.getImageData(0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(imageData);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };

    img.src = url;
  });
}

export function toGrayscale(imageData: ImageData): Uint8Array {
  const { data, width, height } = imageData;
  const grayscale = new Uint8Array(width * height);

  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    // Weighted grayscale conversion (luminosity method)
    grayscale[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  return grayscale;
}

/**
 * Simple threshold (binary)
 */
export function applyThreshold(
  grayscale: Uint8Array,
  threshold: number = 128,
  invert: boolean = false
): Uint8Array {
  const binary = new Uint8Array(grayscale.length);

  for (let i = 0; i < grayscale.length; i++) {
    const value = grayscale[i] >= threshold ? 1 : 0;
    binary[i] = invert ? (1 - value) : value;
  }

  return binary;
}

/**
 * Floyd-Steinberg dithering
 * Dithering algorithm propagating quantization error to neighboring pixels
 */
export function applyFloydSteinbergDithering(
  imageData: ImageData,
  invert: boolean = false
): Uint8Array {
  const { width, height } = imageData;
  const grayscale = toGrayscale(imageData);
  
  // Create a copy for calculations (float for error precision)
  const pixels = new Float32Array(grayscale);
  const binary = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const oldPixel = pixels[idx];
      
      // Quantize to 0 or 255
      const newPixel = oldPixel < 128 ? 0 : 255;
      pixels[idx] = newPixel;
      binary[idx] = newPixel === 255 ? 1 : 0;
      
      // Calculate quantization error
      const error = oldPixel - newPixel;

      // Propagate error to neighboring pixels (Floyd-Steinberg matrix)
      if (x + 1 < width) {
        pixels[idx + 1] += error * 7 / 16; // right
      }
      if (y + 1 < height) {
        if (x > 0) {
          pixels[idx + width - 1] += error * 3 / 16; // bottom left
        }
        pixels[idx + width] += error * 5 / 16; // bottom
        if (x + 1 < width) {
          pixels[idx + width + 1] += error * 1 / 16; // bottom right
        }
      }
    }
  }

  // Invert if needed
  if (invert) {
    for (let i = 0; i < binary.length; i++) {
      binary[i] = 1 - binary[i];
    }
  }

  return binary;
}

/**
 * Process raster image according to selected method
 */
export async function processRasterImage(
  file: File,
  options: RasterProcessingOptions
): Promise<ProcessedRasterData> {
  const imageData = await loadImageData(file, options.maxResolution ?? 300);
  const { width, height } = imageData;
  let pixels: Uint8Array;

  switch (options.method) {
    case 'threshold': {
      const grayscale = toGrayscale(imageData);
      pixels = applyThreshold(
        grayscale,
        options.threshold ?? 128,
        options.invert ?? false
      );
      break;
    }

    case 'dithering': {
      pixels = applyFloydSteinbergDithering(
        imageData,
        options.invert ?? false
      );
      break;
    }

    case 'shape-detection': {
      // TODO: Shape detection implementation
      throw new Error('Shape detection not yet implemented');
    }

    default:
      throw new Error(`Unknown method: ${options.method}`);
  }

  return { width, height, pixels };
}

/**
 * Convert processed pixels to SVG path (scanline)
 * Creates SVG with horizontal lines representing black pixels
 * OPTIMIZATION: All lines in one <path> for better performance
 */
export function rasterToSvgPath(
  rasterData: ProcessedRasterData,
  dotSize: number = 1,
  lineSpacing: number = 1
): string {
  const { width, height, pixels } = rasterData;
  const pathCommands: string[] = [];

  // Generate horizontal lines for each black pixel (with line spacing)
  for (let y = 0; y < height; y += lineSpacing) {
    let lineStart = -1;

    for (let x = 0; x <= width; x++) {
      const idx = y * width + x;
      const isBlack = x < width && pixels[idx] === 1;

      if (isBlack && lineStart === -1) {
        // Line start
        lineStart = x;
      } else if (!isBlack && lineStart !== -1) {
        // Line end - add to single path
        const yPos = y * dotSize;
        const xStart = lineStart * dotSize;
        const xEnd = x * dotSize;
        pathCommands.push(`M ${xStart} ${yPos} L ${xEnd} ${yPos}`);
        lineStart = -1;
      }
    }
  }

  // Calculate viewBox
  const svgWidth = width * dotSize;
  const svgHeight = height * dotSize;

  // All lines in one <path> - MUCH faster rendering
  const pathData = pathCommands.join(' ');
  
  if (pathCommands.length === 0) {
    // Add rectangle to show something is wrong
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}" width="${svgWidth}" height="${svgHeight}">
  <rect x="0" y="0" width="${svgWidth}" height="${svgHeight}" fill="none" stroke="red" stroke-width="1"/>
  <text x="${svgWidth/2}" y="${svgHeight/2}" text-anchor="middle" fill="red" font-size="20">No data - image completely white</text>
</svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}" width="${svgWidth}" height="${svgHeight}">
  <path d="${pathData}" fill="none" stroke="black" stroke-width="${Math.max(dotSize, 0.3)}" stroke-linecap="round"/>
</svg>`;
}

/**
 * Visualize processed pixels as canvas for preview
 */
export function visualizeRasterData(
  rasterData: ProcessedRasterData,
  canvas: HTMLCanvasElement,
  scale: number = 1
): void {
  const { width, height, pixels } = rasterData;
  
  canvas.width = width * scale;
  canvas.height = height * scale;
  
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const imageData = ctx.createImageData(width, height);
  
  for (let i = 0; i < pixels.length; i++) {
    const value = pixels[i] === 1 ? 0 : 255; // 1 = black, 0 = white
    imageData.data[i * 4] = value;
    imageData.data[i * 4 + 1] = value;
    imageData.data[i * 4 + 2] = value;
    imageData.data[i * 4 + 3] = 255;
  }

  // Draw with nearest-neighbor interpolation for sharp preview
  ctx.imageSmoothingEnabled = false;
  
  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = width;
  tempCanvas.height = height;
  const tempCtx = tempCanvas.getContext('2d')!;
  tempCtx.putImageData(imageData, 0, 0);
  
  ctx.drawImage(tempCanvas, 0, 0, width, height, 0, 0, canvas.width, canvas.height);
}
