import type { Plotter } from "./usePlotterStore";

export interface Point {
  x: number;
  y: number;
}

export interface Dimensions {
  width: number;
  height: number;
}

export interface OriginInfo {
  x: number;
  y: number;
  xDir: number;
  yDir: number;
}

export interface BoundingBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  canvasBounds: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
}

export interface RulerValues {
  start: string;
  center: string;
  end: string;
}

/**
 * Get origin corner position and direction for a plotter
 */
export function getOriginPosition(
  corner: string,
  width: number,
  height: number,
): OriginInfo {
  switch (corner) {
    case "top-left":
      return { x: 0, y: 0, xDir: 1, yDir: 1 };
    case "top-right":
      return { x: width, y: 0, xDir: -1, yDir: 1 };
    case "bottom-left":
      return { x: 0, y: height, xDir: 1, yDir: -1 };
    case "bottom-right":
      return { x: width, y: height, xDir: -1, yDir: -1 };
    default:
      return { x: 0, y: height, xDir: 1, yDir: -1 };
  }
}

/**
 * Calculate X ruler values based on origin corner
 */
export function calculateXRulerValues(
  plotter: Plotter | null | undefined,
): RulerValues {
  if (!plotter) return { start: "0", center: "0", end: "0" };

  const width = plotter.bedWidth;
  const half = Math.round(width / 2);

  // Determine X axis direction based on origin corner
  const isRightOrigin = plotter.originCorner.includes("right");

  if (isRightOrigin) {
    // X increases from right to left (0 on right)
    return {
      start: `${width}`,
      center: `${half}`,
      end: "0",
    };
  } else {
    // X increases from left to right (0 on left)
    return {
      start: "0",
      center: `${half}`,
      end: `${width}`,
    };
  }
}

/**
 * Calculate Y ruler values based on origin corner
 */
export function calculateYRulerValues(
  plotter: Plotter | null | undefined,
): RulerValues {
  if (!plotter) return { start: "0", center: "0", end: "0" };

  const height = plotter.bedHeight;
  const half = Math.round(height / 2);

  // Determine Y axis direction based on origin corner
  const isBottomOrigin = plotter.originCorner.includes("bottom");

  if (isBottomOrigin) {
    // Y increases from bottom to top (0 at bottom)
    return {
      start: `${height}`,
      center: `${half}`,
      end: "0",
    };
  } else {
    // Y increases from top to bottom (0 at top)
    return {
      start: "0",
      center: `${half}`,
      end: `${height}`,
    };
  }
}

/**
 * Calculate virtual canvas dimensions for consistent G-code generation
 * Independent of browser window size
 */
export function getVirtualCanvasDimensions(plotter: Plotter): Dimensions {
  const virtualCanvasSize = 1000;
  const plotterAspect = plotter.bedWidth / plotter.bedHeight;
  
  if (plotterAspect >= 1) {
    return {
      width: virtualCanvasSize,
      height: virtualCanvasSize / plotterAspect,
    };
  } else {
    return {
      width: virtualCanvasSize * plotterAspect,
      height: virtualCanvasSize,
    };
  }
}

/**
 * Convert real canvas position to virtual canvas position
 */
export function realToVirtualPosition(
  realPosition: Point,
  realCanvasDimensions: Dimensions,
  virtualCanvasDimensions: Dimensions,
): Point {
  return {
    x: (realPosition.x / realCanvasDimensions.width) * virtualCanvasDimensions.width,
    y: (realPosition.y / realCanvasDimensions.height) * virtualCanvasDimensions.height,
  };
}

/**
 * Transform canvas point to plotter coordinates (mm)
 */
export function canvasToPlotterCoordinates(
  canvasPoint: Point,
  plotter: Plotter,
  canvasDimensions: Dimensions,
): Point {
  // Canvas → Plotter (mm) with uniform scale
  const plotterScaleX = plotter.bedWidth / canvasDimensions.width;
  const plotterScaleY = plotter.bedHeight / canvasDimensions.height;
  const uniformPlotterScale = Math.min(plotterScaleX, plotterScaleY);

  let plotterX = canvasPoint.x * uniformPlotterScale;
  let plotterY = canvasPoint.y * uniformPlotterScale;

  // Apply origin corner transformation
  switch (plotter.originCorner) {
    case "top-right":
      plotterX = plotter.bedWidth - plotterX;
      break;
    case "bottom-left":
      plotterY = plotter.bedHeight - plotterY;
      break;
    case "bottom-right":
      plotterX = plotter.bedWidth - plotterX;
      plotterY = plotter.bedHeight - plotterY;
      break;
  }

  // Apply additional axis inversions
  if (plotter.invertX) {
    plotterX = plotter.bedWidth - plotterX;
  }
  if (plotter.invertY) {
    plotterY = plotter.bedHeight - plotterY;
  }

  return { x: plotterX, y: plotterY };
}

/**
 * Calculate SVG position in plotter coordinates (mm)
 */
export function calculateSvgPlotterPosition(
  svgPosition: Point,
  plotter: Plotter | null | undefined,
  canvasDimensions: Dimensions,
): Point {
  if (!plotter || !canvasDimensions.width) {
    return { x: 0, y: 0 };
  }

  return canvasToPlotterCoordinates(svgPosition, plotter, canvasDimensions);
}

/**
 * Calculate SVG bounding box in plotter coordinates (mm)
 * Uses virtual canvas for consistent sizing independent of window size
 */
export function calculateSvgPlotterBoundingBox(
  svgContent: string,
  svgPosition: Point,
  svgScale: number,
  plotter: Plotter | null | undefined,
  canvasDimensions: Dimensions,
  measuredWidth?: number,
  measuredHeight?: number,
): BoundingBox | null {
  if (!plotter || !svgContent || !canvasDimensions.width) {
    return null;
  }

  // Use virtual canvas for consistent calculations
  const virtualCanvas = getVirtualCanvasDimensions(plotter);
  const virtualPosition = realToVirtualPosition(svgPosition, canvasDimensions, virtualCanvas);

  // Parse SVG to get viewBox
  const parser = new DOMParser();
  const svgDoc = parser.parseFromString(svgContent, "image/svg+xml");
  const svgElement = svgDoc.querySelector("svg");
  if (!svgElement) return null;

  // Use measured size if provided (actual rendered size from DOM)
  // Otherwise fall back to viewBox dimensions
  let svgNaturalWidth: number;
  let svgNaturalHeight: number;
  
  if (measuredWidth !== undefined && measuredHeight !== undefined) {
    svgNaturalWidth = measuredWidth;
    svgNaturalHeight = measuredHeight;
  } else {
    // Fallback to viewBox
    const viewBox = svgElement.getAttribute("viewBox");
    svgNaturalWidth = parseFloat(svgElement.getAttribute("width") || "100");
    svgNaturalHeight = parseFloat(svgElement.getAttribute("height") || "100");

    if (viewBox) {
      const vb = viewBox.split(/\s+|,/).map(parseFloat);
      svgNaturalWidth = vb[2];
      svgNaturalHeight = vb[3];
    }
  }

  // CRITICAL FIX: Use REAL canvas scale (not virtual canvas)
  // Real canvas shows how many pixels per mm on screen
  // This scale must be used for SVG size → mm conversion
  // Otherwise, window resize changes G-code output!
  
  const realCanvasScaleX = canvasDimensions.width / plotter.bedWidth;
  const realCanvasScaleY = canvasDimensions.height / plotter.bedHeight;
  const realPxPerMm = Math.min(realCanvasScaleX, realCanvasScaleY);
  
  
  // SVG size on canvas (in pixels after CSS scale)
  const svgCanvasWidth = svgNaturalWidth * svgScale;
  const svgCanvasHeight = svgNaturalHeight * svgScale;
  
  // Convert canvas pixels to mm using REAL canvas scale
  const svgWidthMm = svgCanvasWidth / realPxPerMm;
  const svgHeightMm = svgCanvasHeight / realPxPerMm;
  
  
  // Position: convert from canvas pixels to mm using same real scale
  const positionMmX = svgPosition.x / realPxPerMm;
  const positionMmY = svgPosition.y / realPxPerMm;

  // Bounding box corners in mm (before origin/inversion transforms)
  let minX = positionMmX;
  let minY = positionMmY;
  let maxX = positionMmX + svgWidthMm;
  let maxY = positionMmY + svgHeightMm;
  
  // Apply origin corner transformation
  switch (plotter.originCorner) {
    case "top-right":
      [minX, maxX] = [plotter.bedWidth - maxX, plotter.bedWidth - minX];
      break;
    case "bottom-left":
      [minY, maxY] = [plotter.bedHeight - maxY, plotter.bedHeight - minY];
      break;
    case "bottom-right":
      [minX, maxX] = [plotter.bedWidth - maxX, plotter.bedWidth - minX];
      [minY, maxY] = [plotter.bedHeight - maxY, plotter.bedHeight - minY];
      break;
  }

  // Apply additional axis inversions
  if (plotter.invertX) {
    [minX, maxX] = [plotter.bedWidth - maxX, plotter.bedWidth - minX];
  }
  if (plotter.invertY) {
    [minY, maxY] = [plotter.bedHeight - maxY, plotter.bedHeight - minY];
  }

  // For UI display: SVG natural size * CSS scale = canvas pixels
  // After normalization, viewBox determines natural size (1 viewBox unit = 1 px)
  const realCanvasMinX = svgPosition.x;
  const realCanvasMinY = svgPosition.y;
  const realCanvasWidth = svgNaturalWidth * svgScale;
  const realCanvasHeight = svgNaturalHeight * svgScale;

  return {
    minX: Math.min(minX, maxX),
    maxX: Math.max(minX, maxX),
    minY: Math.min(minY, maxY),
    maxY: Math.max(minY, maxY),
    width: Math.abs(maxX - minX),
    height: Math.abs(maxY - minY),
    canvasBounds: {
      left: realCanvasMinX,
      top: realCanvasMinY,
      width: realCanvasWidth,
      height: realCanvasHeight,
    },
  };
}

/**
 * Calculate paper dimensions in canvas pixels
 */
export function calculatePaperCanvasSize(
  paperSize: { width: number; height: number } | null,
  plotter: Plotter | null | undefined,
  canvasDimensions: Dimensions,
): Dimensions {
  if (!paperSize || !plotter || !canvasDimensions.width) {
    return { width: 0, height: 0 };
  }

  const plotterScaleX = canvasDimensions.width / plotter.bedWidth;
  const plotterScaleY = canvasDimensions.height / plotter.bedHeight;
  const uniformScale = Math.min(plotterScaleX, plotterScaleY);

  return {
    width: paperSize.width * uniformScale,
    height: paperSize.height * uniformScale,
  };
}

/**
 * Center SVG on canvas
 */
export function calculateCenterPosition(
  svgContent: string,
  svgScale: number,
  canvasDimensions: Dimensions,
): Point | null {
  if (!svgContent || !canvasDimensions.width) return null;

  const parser = new DOMParser();
  const svgDoc = parser.parseFromString(svgContent, "image/svg+xml");
  const svgElement = svgDoc.querySelector("svg");
  if (!svgElement) return null;

  const viewBox = svgElement.getAttribute("viewBox");
  let svgWidth = parseFloat(svgElement.getAttribute("width") || "100");
  let svgHeight = parseFloat(svgElement.getAttribute("height") || "100");

  if (viewBox) {
    const vb = viewBox.split(/\s+|,/).map(parseFloat);
    svgWidth = vb[2];
    svgHeight = vb[3];
  }

  const scaleX = (canvasDimensions.width * svgScale) / svgWidth;
  const scaleY = (canvasDimensions.height * svgScale) / svgHeight;
  const uniformScale = Math.min(scaleX, scaleY);

  const svgCanvasWidth = svgWidth * uniformScale;
  const svgCanvasHeight = svgHeight * uniformScale;

  return {
    x: (canvasDimensions.width - svgCanvasWidth) / 2,
    y: (canvasDimensions.height - svgCanvasHeight) / 2,
  };
}
