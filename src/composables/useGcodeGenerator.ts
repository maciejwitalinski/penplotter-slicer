import type { Plotter } from "@/composables/usePlotterStore";
import { makeAbsolute, parseSVG } from "svg-path-parser";
import opentype from "opentype.js";

// Font Manager Singleton
class FontManager {
  private static instance: FontManager;
  private font: opentype.Font | null = null;
  private loading: Promise<opentype.Font> | null = null;

  private constructor() {}

  static getInstance(): FontManager {
    if (!FontManager.instance) {
      FontManager.instance = new FontManager();
    }
    return FontManager.instance;
  }

  async loadFont(): Promise<opentype.Font> {
    if (this.font) return this.font;
    if (this.loading) return this.loading;

    this.loading = new Promise<opentype.Font>((resolve, reject) => {
      opentype.load('/Roboto-Regular.ttf', (err: Error | null, font?: opentype.Font) => {
        if (err || !font) {
          reject(err || new Error('Failed to load font'));
        } else {
          this.font = font;
          resolve(font);
        }
      });
    });

    return this.loading;
  }

  getFont(): opentype.Font | null {
    return this.font;
  }
}

export interface Point {
  x: number;
  y: number;
}

export interface PathSegment {
  points: Point[];
  isFilled: boolean;
}

export interface ParsedSvgElement {
  tagName: string;
  attributes: Record<string, string>;
}

export interface ParsedSvgData {
  viewBox: string | null;
  width: string | null;
  height: string | null;
  elements: ParsedSvgElement[];
}

export interface GcodeGeneratorOptions {
  svgContent: string;
  svgPosition: { x: number; y: number };
  svgScale: number;
  canvasDimensions: { width: number; height: number };
  plotter: Plotter;
}

export interface GcodeGeneratorWorkerOptions {
  parsedSvg: ParsedSvgData;
  svgPosition: { x: number; y: number };
  svgScale: number;
  canvasDimensions: { width: number; height: number };
  plotter: Plotter;
}

export interface RasterData {
  width: number;
  height: number;
  pixels: Uint8Array; // Binary: 0 = white, 1 = black
}

export interface GcodeGeneratorRasterOptions {
  rasterData: RasterData;
  dotSize: number; // mm per pixel
  lineSpacing: number; // which line (1 = all, 2 = every other)
  svgPosition: { x: number; y: number };
  svgScale: number;
  canvasDimensions: { width: number; height: number };
  plotter: Plotter;
}

/**
 * Converts <text> element to <path> element using opentype.js
 */
function convertTextToPath(textElement: Element): SVGPathElement | null {
  try {
    const text = textElement.textContent || "";
    if (!text.trim()) return null;

    // Get loaded font
    const font = FontManager.getInstance().getFont();
    if (!font) {
      return convertTextToPathPlaceholder(textElement);
    }

    const x = parseFloat(textElement.getAttribute("x") || "0");
    const y = parseFloat(textElement.getAttribute("y") || "0");
    const fontSize = parseFloat(textElement.getAttribute("font-size") || "12");
    
    // Use opentype.js to convert text to path
    const path = font.getPath(text, x, y, fontSize);
    
    // Convert opentype Path to SVG path string
    // toPathData(decimalPlaces) - use 2 decimal places
    const pathData = path.toPathData(2);
    
    // Create path element
    const pathElement = document.createElementNS("http://www.w3.org/2000/svg", "path");
    pathElement.setAttribute("d", pathData);
    pathElement.setAttribute("fill", textElement.getAttribute("fill") || "black");
    pathElement.setAttribute("stroke", "none");
    
    // Copy transform if exists
    const transform = textElement.getAttribute("transform");
    if (transform) {
      pathElement.setAttribute("transform", transform);
    }
    
    return pathElement;
  } catch (error) {
    return convertTextToPathPlaceholder(textElement);
  }
}

/**
 * Fallback: Converts <text> element to simple placeholder (horizontal lines)
 */
function convertTextToPathPlaceholder(textElement: Element): SVGPathElement | null {
  try {
    const text = textElement.textContent || "";
    if (!text.trim()) return null;

    const x = parseFloat(textElement.getAttribute("x") || "0");
    const y = parseFloat(textElement.getAttribute("y") || "0");
    const fontSize = parseFloat(textElement.getAttribute("font-size") || "12");
    
    // Use canvas to measure text width
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    
    ctx.font = `${fontSize}px ${textElement.getAttribute("font-family") || "sans-serif"}`;
    const textWidth = ctx.measureText(text).width;
    
    // Simple horizontal lines
    const pathData: string[] = [];
    const lineHeight = fontSize * 0.25;
    const numLines = 3;
    
    for (let i = 0; i < numLines; i++) {
      const lineY = y - fontSize * 0.7 + (i * lineHeight);
      pathData.push(`M ${x} ${lineY} L ${x + textWidth} ${lineY}`);
    }
    
    const pathElement = document.createElementNS("http://www.w3.org/2000/svg", "path");
    pathElement.setAttribute("d", pathData.join(" "));
    pathElement.setAttribute("stroke", textElement.getAttribute("fill") || "black");
    pathElement.setAttribute("fill", "none");
    pathElement.setAttribute("stroke-width", "0.5");
    
    const transform = textElement.getAttribute("transform");
    if (transform) {
      pathElement.setAttribute("transform", transform);
    }
    
    return pathElement;
  } catch (error) {
    return null;
  }
}

/**
 * Pre-load font (call at app startup)
 */
export async function preloadFont(): Promise<void> {
  try {
    await FontManager.getInstance().loadFont();
  } catch (error) {
    // Failed to preload font
  }
}

/**
 * Parse SVG content into data structure (requires DOM)
 */
export function parseSvgContent(svgContent: string): ParsedSvgData {
  const parser = new DOMParser();
  const svgDoc = parser.parseFromString(svgContent, "image/svg+xml");
  const svgElement = svgDoc.querySelector("svg");

  if (!svgElement) {
    throw new Error("Invalid SVG file");
  }

  const viewBox = svgElement.getAttribute("viewBox");
  const width = svgElement.getAttribute("width");
  const height = svgElement.getAttribute("height");

  // Convert <text> elements to paths before parsing
  const textElements = svgDoc.querySelectorAll("text");
  textElements.forEach((textEl) => {
    const textPath = convertTextToPath(textEl);
    if (textPath) {
      // Insert path element before text element
      textEl.parentNode?.insertBefore(textPath, textEl);
      // Hide original text (don't remove to avoid breaking DOM)
      textEl.setAttribute("display", "none");
    }
  });

  const elements = svgDoc.querySelectorAll(
    "path, line, polyline, polygon, circle, ellipse, rect",
  );

  const parsedElements: ParsedSvgElement[] = [];
  elements.forEach((element) => {
    const attributes: Record<string, string> = {};
    
    // Collect attributes from element
    for (let i = 0; i < element.attributes.length; i++) {
      const attr = element.attributes[i];
      attributes[attr.name] = attr.value;
    }
    
    // Inherit fill/stroke from parent chain if not defined on element
    if (!attributes.fill) {
      let parent = element.parentElement;
      while (parent && parent.tagName.toLowerCase() !== 'svg') {
        const parentFill = parent.getAttribute('fill');
        if (parentFill) {
          attributes.fill = parentFill;
          break;
        }
        parent = parent.parentElement;
      }
    }
    
    if (!attributes.stroke) {
      let parent = element.parentElement;
      while (parent && parent.tagName.toLowerCase() !== 'svg') {
        const parentStroke = parent.getAttribute('stroke');
        if (parentStroke) {
          attributes.stroke = parentStroke;
          break;
        }
        parent = parent.parentElement;
      }
    }
    
    // Apply SVG defaults: fill="black", stroke="none"
    if (!attributes.fill) {
      attributes.fill = 'black';
    }
    if (!attributes.stroke) {
      attributes.stroke = 'none';
    }
    
    parsedElements.push({
      tagName: element.tagName.toLowerCase(),
      attributes,
    });
  });

  return {
    viewBox,
    width,
    height,
    elements: parsedElements,
  };
}

/**
 * Main G-code generation function (requires DOM)
 */
export function generateGcode(options: GcodeGeneratorOptions): string {
  const parsedSvg = parseSvgContent(options.svgContent);
  return generateGcodeFromParsed({
    parsedSvg,
    svgPosition: options.svgPosition,
    svgScale: options.svgScale,
    canvasDimensions: options.canvasDimensions,
    plotter: options.plotter,
  });
}

/**
 * Generate G-code from parsed SVG data (no DOM required, worker-safe)
 */
export function generateGcodeFromParsed(options: GcodeGeneratorWorkerOptions): string {
  const { parsedSvg, plotter } = options;
  const gcode: string[] = [];

  try {
    // Add start G-code
    if (plotter.startGcode) {
      gcode.push("; Start G-code");
      gcode.push(...plotter.startGcode.split("\n"));
      gcode.push("");
    }

    // Get viewBox or dimensions
    const viewBox = parsedSvg.viewBox;
    let svgWidth = parseFloat(parsedSvg.width || "100");
    let svgHeight = parseFloat(parsedSvg.height || "100");
    let svgMinX = 0;
    let svgMinY = 0;

    if (viewBox) {
      const vb = viewBox.split(/\s+|,/).map(parseFloat);
      svgMinX = vb[0];
      svgMinY = vb[1];
      svgWidth = vb[2];
      svgHeight = vb[3];
    }

    gcode.push("; Drawing commands");
    gcode.push("G90 ; Absolute positioning");
    gcode.push("G21 ; Set units to millimeters");
    gcode.push("");

    // Extract all paths from parsed elements
    const allSegments: PathSegment[] = [];

    parsedSvg.elements.forEach((element) => {
      const segments = extractPathSegmentsFromParsed(
        element,
        svgWidth,
        svgHeight,
        svgMinX,
        svgMinY,
        options,
      );
      allSegments.push(...segments);
    }); 

    // Generate G-code for each segment
    allSegments.forEach((segment, index) => {
      if (segment.points.length === 0) return;

      gcode.push(
        `; Segment ${index + 1}${segment.isFilled ? " (filled)" : ""}`,
      );

      // ALWAYS draw the outline first (contour)
      gcode.push(`; Outline`);
      
      // Split points by NaN separators (for multiple contours)
      const contours: Point[][] = [];
      let currentContour: Point[] = [];
      
      segment.points.forEach(p => {
        if (isNaN(p.x) || isNaN(p.y)) {
          if (currentContour.length > 0) {
            contours.push(currentContour);
            currentContour = [];
          }
        } else {
          currentContour.push(p);
        }
      });
      if (currentContour.length > 0) {
        contours.push(currentContour);
      }

      // Draw each contour separately
      contours.forEach((contour, contourIndex) => {
        if (contour.length === 0) return;
        
        gcode.push(`; Contour ${contourIndex + 1}`);
        gcode.push(plotter.penUpCommand || "G0 Z5");
        gcode.push(
          `G0 X${contour[0].x.toFixed(3)} Y${contour[0].y.toFixed(3)}`,
        );
        gcode.push(plotter.penDownCommand || "G0 Z0");

        for (let i = 1; i < contour.length; i++) {
          gcode.push(
            `G1 X${contour[i].x.toFixed(3)} Y${contour[i].y.toFixed(3)}`,
          );
        }

        gcode.push(plotter.penUpCommand || "G0 Z5");
      });

      // If filled, ALSO generate fill pattern
      if (segment.isFilled) {
        const fillLines = generateFillPattern(
          segment.points,
          plotter.markerLineWidth || 0.4,
        );
        
        // Filter out degenerate lines (lines with zero or very small length)
        const minLineLength = 0.01; // mm - ignore lines shorter than this (reduced to keep small area fills)
        const validFillLines = fillLines.filter(line => {
          const dx = line[1].x - line[0].x;
          const dy = line[1].y - line[0].y;
          const length = Math.sqrt(dx * dx + dy * dy);
          return length >= minLineLength;
        });
        
        validFillLines.forEach((line, lineIndex) => {
          gcode.push(`; Fill line ${lineIndex + 1}`);
          gcode.push(plotter.penUpCommand || "G0 Z5");
          gcode.push(`G0 X${line[0].x.toFixed(3)} Y${line[0].y.toFixed(3)}`);
          gcode.push(plotter.penDownCommand || "G0 Z0");
          gcode.push(`G1 X${line[1].x.toFixed(3)} Y${line[1].y.toFixed(3)}`);
          gcode.push(plotter.penUpCommand || "G0 Z5"); // CRITICAL: Pen up after each fill line!
        });
      }

      gcode.push("");
    });

    // Add end G-code
    if (plotter.endGcode) {
      gcode.push("; End G-code");
      gcode.push(...plotter.endGcode.split("\n"));
    }

    return gcode.join("\n");
  } catch (error) {
    return "; Error generating G-code\n; " + (error as Error).message;
  }
}

/**
 * Extract path segments from parsed SVG element
 */
function extractPathSegmentsFromParsed(
  element: ParsedSvgElement,
  svgWidth: number,
  svgHeight: number,
  svgMinX: number,
  svgMinY: number,
  options: GcodeGeneratorWorkerOptions,
): PathSegment[] {
  const segments: PathSegment[] = [];
  const tagName = element.tagName;
  const { plotter, svgScale, svgPosition, canvasDimensions } = options;

  // Check if element should be filled
  const fill = element.attributes.fill;
  const stroke = element.attributes.stroke;

  // Skip background rectangles that cover entire viewBox (from raster conversion)
  if (tagName === 'rect') {
    const x = parseFloat(element.attributes.x || '0');
    const y = parseFloat(element.attributes.y || '0');
    const width = parseFloat(element.attributes.width || '0');
    const height = parseFloat(element.attributes.height || '0');
    
    // Check if rect covers entire viewBox (with small tolerance for rounding)
    const coversViewBox = 
      Math.abs(x - svgMinX) < 1 && 
      Math.abs(y - svgMinY) < 1 && 
      Math.abs(width - svgWidth) < 1 && 
      Math.abs(height - svgHeight) < 1;
    
    if (coversViewBox) {
      return segments; // Skip this element
    }
  }

  // Skip elements with no visible drawing
  const hasStroke = stroke && stroke !== "none" && stroke !== "transparent";
  const hasFill = fill && fill !== "none" && fill !== "transparent";
  
  if (!hasStroke && !hasFill) {
    return segments; // Nothing to draw
  }

  // Ignore white/light fills (typically backgrounds from raster conversion)
  const isFilled =
    fill !== "none" &&
    fill !== "transparent" &&
    fill !== "white" &&
    fill !== "#ffffff" &&
    fill !== "#fff" &&
    fill !== "rgb(255,255,255)" &&
    fill !== "rgb(255, 255, 255)" &&
    !(fill === null && stroke !== null && stroke !== "none");

  // Use viewBox dimensions: browser renders 1 viewBox unit = 1 pixel
  // This matches how v-html renders the SVG in the template
  // Ignore width/height attributes - they can cause confusion with units
  
  // CRITICAL FIX: Use REAL canvas scale for SVG px → mm conversion
  // Real canvas scale = actual screen pixels per mm (uniform based on bed aspect)
  // This ensures G-code size is independent of window height!
  const realCanvasScaleX = canvasDimensions.width / plotter.bedWidth;
  const realCanvasScaleY = canvasDimensions.height / plotter.bedHeight;
  const realPxPerMm = Math.min(realCanvasScaleX, realCanvasScaleY);
  
  // SVG viewBox units → canvas pixels: 1 viewBox unit = 1 pixel, then CSS scale
  const svgCanvasScale = svgScale;

  const transformPoint = (x: number, y: number): Point => {
    
    // Step 1: SVG coords → canvas pixels (offset by viewBox min, scaled by svgScale)
    let svgCanvasX = (x - svgMinX) * svgCanvasScale;
    let svgCanvasY = (y - svgMinY) * svgCanvasScale;
    
    // Step 2: Canvas pixels → mm (using REAL canvas scale, not virtual)
    let svgMmX = svgCanvasX / realPxPerMm;
    let svgMmY = svgCanvasY / realPxPerMm;
    
    // Step 3: Add position offset (convert canvas pixels to mm using real scale)
    let plotterX = svgMmX + (svgPosition.x / realPxPerMm);
    let plotterY = svgMmY + (svgPosition.y / realPxPerMm);

    // Step 4: Apply origin corner transformation
    switch (plotter.originCorner) {
      case "top-left":
        break;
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

    // Step 5: Apply additional axis inversions
    if (plotter.invertX) {
      plotterX = plotter.bedWidth - plotterX;
    }
    if (plotter.invertY) {
      plotterY = plotter.bedHeight - plotterY;
    }

    return { x: plotterX, y: plotterY };
  };

  let points: Point[] = [];

  if (tagName === "path") {
    const d = element.attributes.d;
    if (d) {
      // For filled paths, parse into segments to handle multiple contours properly
      if (isFilled) {
        const pathSegments = parsePathIntoContours(d, transformPoint);
        return [{ points: flattenContours(pathSegments), isFilled: true }];
      } else {
        // For non-filled paths, treat as one continuous line
        points = parsePathData(d, transformPoint);
      }
    }
  } else if (tagName === "line") {
    const x1 = parseFloat(element.attributes.x1 || "0");
    const y1 = parseFloat(element.attributes.y1 || "0");
    const x2 = parseFloat(element.attributes.x2 || "0");
    const y2 = parseFloat(element.attributes.y2 || "0");
    points = [transformPoint(x1, y1), transformPoint(x2, y2)];
  } else if (tagName === "rect") {
    const x = parseFloat(element.attributes.x || "0");
    const y = parseFloat(element.attributes.y || "0");
    const w = parseFloat(element.attributes.width || "0");
    const h = parseFloat(element.attributes.height || "0");
    points = [
      transformPoint(x, y),
      transformPoint(x + w, y),
      transformPoint(x + w, y + h),
      transformPoint(x, y + h),
      transformPoint(x, y),
    ];
  } else if (tagName === "circle") {
    const cx = parseFloat(element.attributes.cx || "0");
    const cy = parseFloat(element.attributes.cy || "0");
    const r = parseFloat(element.attributes.r || "0");
    points = generateCirclePoints(cx, cy, r, 64, transformPoint);
  } else if (tagName === "ellipse") {
    const cx = parseFloat(element.attributes.cx || "0");
    const cy = parseFloat(element.attributes.cy || "0");
    const rx = parseFloat(element.attributes.rx || "0");
    const ry = parseFloat(element.attributes.ry || "0");
    points = generateEllipsePoints(cx, cy, rx, ry, 64, transformPoint);
  } else if (tagName === "polygon" || tagName === "polyline") {
    const pointsAttr = element.attributes.points || "";
    const coords = pointsAttr.trim().split(/\s+|,/).map(parseFloat);
    for (let i = 0; i < coords.length; i += 2) {
      if (i + 1 < coords.length) {
        points.push(transformPoint(coords[i], coords[i + 1]));
      }
    }
    if (tagName === "polygon" && points.length > 0) {
      points.push({ ...points[0] });
    }
  }

  if (points.length > 0) {
    segments.push({ points, isFilled });
  }

  return segments;
}

/**
 * Parse SVG path into separate contours (split at M commands)
 * Each contour is a separate closed shape
 */
function parsePathIntoContours(
  d: string,
  transformPoint: (x: number, y: number) => Point,
): Point[][] {
  try {
    const commands = parseSVG(d);
    const absoluteCommands = makeAbsolute(commands);
    const contours: Point[][] = [];
    let currentContour: Point[] = [];

    let currentX = 0;
    let currentY = 0;
    let contourStartX = 0;
    let contourStartY = 0;

    absoluteCommands.forEach((cmd: any) => {
      if (cmd.code === "M") {
        // M command: finish current contour and start new one
        if (currentContour.length > 0) {
          contours.push(currentContour);
          currentContour = [];
        }
        currentX = cmd.x;
        currentY = cmd.y;
        contourStartX = currentX;
        contourStartY = currentY;
        currentContour.push(transformPoint(currentX, currentY));
      } else if (cmd.code === "L") {
        currentX = cmd.x;
        currentY = cmd.y;
        currentContour.push(transformPoint(currentX, currentY));
      } else if (cmd.code === "H") {
        currentX = cmd.x;
        currentContour.push(transformPoint(currentX, currentY));
      } else if (cmd.code === "V") {
        currentY = cmd.y;
        currentContour.push(transformPoint(currentX, currentY));
      } else if (cmd.code === "C") {
        const bezierPoints = cubicBezierToPoints(
          { x: currentX, y: currentY },
          { x: cmd.x1, y: cmd.y1 },
          { x: cmd.x2, y: cmd.y2 },
          { x: cmd.x, y: cmd.y },
          64,
        );
        bezierPoints.forEach((p) => currentContour.push(transformPoint(p.x, p.y)));
        currentX = cmd.x;
        currentY = cmd.y;
      } else if (cmd.code === "Q") {
        const bezierPoints = quadraticBezierToPoints(
          { x: currentX, y: currentY },
          { x: cmd.x1, y: cmd.y1 },
          { x: cmd.x, y: cmd.y },
          64,
        );
        bezierPoints.forEach((p) => currentContour.push(transformPoint(p.x, p.y)));
        currentX = cmd.x;
        currentY = cmd.y;
      } else if (cmd.code === "A") {
        const arcPoints = arcToPoints(
          { x: currentX, y: currentY },
          cmd.rx,
          cmd.ry,
          cmd.xAxisRotation,
          cmd.largeArc,
          cmd.sweep,
          { x: cmd.x, y: cmd.y },
          64,
        );
        arcPoints.forEach((p) => currentContour.push(transformPoint(p.x, p.y)));
        currentX = cmd.x;
        currentY = cmd.y;
      } else if (cmd.code === "Z") {
        currentContour.push(transformPoint(contourStartX, contourStartY));
      }
    });

    // Add last contour if it has points
    if (currentContour.length > 0) {
      contours.push(currentContour);
    }

    return contours;
  } catch (error) {
    return [];
  }
}

/**
 * Flatten multiple contours into single point array
 * Adds NaN separators between contours so fill algorithm can detect gaps
 */
function flattenContours(contours: Point[][]): Point[] {
  const flattened: Point[] = [];
  
  contours.forEach((contour, i) => {
    flattened.push(...contour);
    // Add separator between contours (except after last one)
    if (i < contours.length - 1) {
      flattened.push({ x: NaN, y: NaN });
    }
  });
  
  return flattened;
}

/**
 * Parse SVG path data into points (treating entire path as one continuous line)
 */
function parsePathData(
  d: string,
  transformPoint: (x: number, y: number) => Point,
): Point[] {
  try {
    const commands = parseSVG(d);
    const absoluteCommands = makeAbsolute(commands);
    const points: Point[] = [];

    let currentX = 0;
    let currentY = 0;
    let pathStartX = 0;
    let pathStartY = 0;

    absoluteCommands.forEach((cmd: any) => {
      if (cmd.code === "M") {
        currentX = cmd.x;
        currentY = cmd.y;
        pathStartX = currentX;
        pathStartY = currentY;
        points.push(transformPoint(currentX, currentY));
      } else if (cmd.code === "L") {
        currentX = cmd.x;
        currentY = cmd.y;
        points.push(transformPoint(currentX, currentY));
      } else if (cmd.code === "H") {
        currentX = cmd.x;
        points.push(transformPoint(currentX, currentY));
      } else if (cmd.code === "V") {
        currentY = cmd.y;
        points.push(transformPoint(currentX, currentY));
      } else if (cmd.code === "C") {
        const bezierPoints = cubicBezierToPoints(
          { x: currentX, y: currentY },
          { x: cmd.x1, y: cmd.y1 },
          { x: cmd.x2, y: cmd.y2 },
          { x: cmd.x, y: cmd.y },
          64,
        );
        bezierPoints.forEach((p) => points.push(transformPoint(p.x, p.y)));
        currentX = cmd.x;
        currentY = cmd.y;
      } else if (cmd.code === "Q") {
        const bezierPoints = quadraticBezierToPoints(
          { x: currentX, y: currentY },
          { x: cmd.x1, y: cmd.y1 },
          { x: cmd.x, y: cmd.y },
          64,
        );
        bezierPoints.forEach((p) => points.push(transformPoint(p.x, p.y)));
        currentX = cmd.x;
        currentY = cmd.y;
      } else if (cmd.code === "A") {
        const arcPoints = arcToPoints(
          { x: currentX, y: currentY },
          cmd.rx,
          cmd.ry,
          cmd.xAxisRotation,
          cmd.largeArc,
          cmd.sweep,
          { x: cmd.x, y: cmd.y },
          64,
        );
        arcPoints.forEach((p) => points.push(transformPoint(p.x, p.y)));
        currentX = cmd.x;
        currentY = cmd.y;
      } else if (cmd.code === "Z") {
        points.push(transformPoint(pathStartX, pathStartY));
      }
    });

    return points;
  } catch (error) {
    return [];
  }
}

/**
 * Convert cubic Bezier curve to line segments
 */
function cubicBezierToPoints(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  segments: number,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const t2 = t * t;
    const t3 = t2 * t;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const mt3 = mt2 * mt;

    const x = mt3 * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t3 * p3.x;
    const y = mt3 * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t3 * p3.y;

    points.push({ x, y });
  }
  return points;
}

/**
 * Convert quadratic Bezier curve to line segments
 */
function quadraticBezierToPoints(
  p0: Point,
  p1: Point,
  p2: Point,
  segments: number,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const t2 = t * t;
    const mt = 1 - t;
    const mt2 = mt * mt;

    const x = mt2 * p0.x + 2 * mt * t * p1.x + t2 * p2.x;
    const y = mt2 * p0.y + 2 * mt * t * p1.y + t2 * p2.y;

    points.push({ x, y });
  }
  return points;
}

/**
 * Convert elliptical arc to line segments
 * SVG arc parameters: endpoint parameterization
 */
function arcToPoints(
  start: Point,
  rx: number,
  ry: number,
  rotation: number,
  largeArc: number,
  sweep: number,
  end: Point,
  segments: number,
): Point[] {
  const points: Point[] = [];
  
  // Handle degenerate cases
  if (rx === 0 || ry === 0) {
    points.push(start);
    points.push(end);
    return points;
  }
  
  // Convert rotation to radians
  const phi = (rotation * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  
  // Step 1: Compute center point (cx, cy) from endpoint parameterization
  const dx = (start.x - end.x) / 2;
  const dy = (start.y - end.y) / 2;
  
  // Rotate to align with ellipse axes
  const x1p = cosPhi * dx + sinPhi * dy;
  const y1p = -sinPhi * dx + cosPhi * dy;
  
  // Correct radii if needed
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  
  // Compute center
  const sq = Math.max(0, (rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p) / 
                          (rx * rx * y1p * y1p + ry * ry * x1p * x1p));
  const sign = largeArc !== sweep ? 1 : -1;
  const coef = sign * Math.sqrt(sq);
  
  const cxp = coef * (rx * y1p / ry);
  const cyp = coef * (-ry * x1p / rx);
  
  const cx = cosPhi * cxp - sinPhi * cyp + (start.x + end.x) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (start.y + end.y) / 2;
  
  // Step 2: Compute start and end angles
  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;
  
  const n = Math.sqrt(ux * ux + uy * uy);
  const p = ux;
  const angleStart = (uy < 0 ? -1 : 1) * Math.acos(p / n);
  
  const num = ux * vx + uy * vy;
  const den = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
  let angleDelta = Math.acos(num / den);
  
  if (ux * vy - uy * vx < 0) {
    angleDelta = -angleDelta;
  }
  
  if (sweep === 0 && angleDelta > 0) {
    angleDelta -= 2 * Math.PI;
  } else if (sweep === 1 && angleDelta < 0) {
    angleDelta += 2 * Math.PI;
  }
  
  // Step 3: Generate points along the arc
  for (let i = 0; i <= segments; i++) {
    const angle = angleStart + (angleDelta * i) / segments;
    
    // Point on unrotated ellipse
    const xp = rx * Math.cos(angle);
    const yp = ry * Math.sin(angle);
    
    // Rotate and translate
    const x = cosPhi * xp - sinPhi * yp + cx;
    const y = sinPhi * xp + cosPhi * yp + cy;
    
    points.push({ x, y });
  }
  
  return points;
}

/**
 * Generate points for a circle
 */
function generateCirclePoints(
  cx: number,
  cy: number,
  r: number,
  segments: number,
  transformPoint: (x: number, y: number) => Point,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * 2 * Math.PI;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    points.push(transformPoint(x, y));
  }
  return points;
}

/**
 * Generate points for an ellipse
 */
function generateEllipsePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  segments: number,
  transformPoint: (x: number, y: number) => Point,
): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= segments; i++) {
    const angle = (i / segments) * 2 * Math.PI;
    const x = cx + rx * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);
    points.push(transformPoint(x, y));
  }
  return points;
}

/**
 * Generate hatch fill pattern for a closed shape
 */
function generateFillPattern(points: Point[], lineWidth: number): Point[][] {
  const fillLines: Point[][] = [];

  if (points.length < 3) return fillLines;

  // Split points into separate contours (separated by NaN markers)
  const contours: Point[][] = [];
  let currentContour: Point[] = [];
  
  points.forEach(p => {
    if (isNaN(p.x) || isNaN(p.y)) {
      if (currentContour.length > 0) {
        contours.push(currentContour);
        currentContour = [];
      }
    } else {
      currentContour.push(p);
    }
  });
  if (currentContour.length > 0) {
    contours.push(currentContour);
  }

  // If only one contour or no contours, use simpler algorithm
  if (contours.length === 0) return fillLines;

  // Find bounding box across all contours
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  
  contours.forEach(contour => {
    contour.forEach((p) => {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    });
  });

  // Generate horizontal hatch lines
  const spacing = lineWidth * 1.5;
  
  for (let y = minY; y <= maxY; y += spacing) {
    const intersections: number[] = [];

    // Find intersections with ALL contours' edges
    contours.forEach(contour => {
      for (let i = 0; i < contour.length - 1; i++) {
        const p1 = contour[i];
        const p2 = contour[i + 1];

        // Check if this edge crosses the scanline
        if ((p1.y <= y && p2.y > y) || (p2.y <= y && p1.y > y)) {
          const x = p1.x + ((y - p1.y) * (p2.x - p1.x)) / (p2.y - p1.y);
          intersections.push(x);
        }
      }
    });

    // Sort intersections by x coordinate
    intersections.sort((a, b) => a - b);
    
    // Use even-odd rule: alternating in/out segments
    // This properly handles shapes with holes (like rings)
    for (let i = 0; i < intersections.length - 1; i += 2) {
      if (i + 1 < intersections.length) {
        const x1 = intersections[i];
        const x2 = intersections[i + 1];
        
        // Only add line if it has meaningful length
        if (Math.abs(x2 - x1) > 0.01) {
          fillLines.push([
            { x: x1, y },
            { x: x2, y },
          ]);
        }
      }
    }
  }

  return fillLines;
}

/**
 * Generate G-code directly from raster data (no SVG intermediate)
 * Worker-safe - no DOM required
 */
export function generateGcodeFromRaster(options: GcodeGeneratorRasterOptions): string {
  const { rasterData, dotSize, lineSpacing, plotter, svgScale, svgPosition, canvasDimensions } = options;
  const { width, height, pixels } = rasterData;
  const gcode: string[] = [];

  try {
    // Add start G-code
    if (plotter.startGcode) {
      gcode.push("; Start G-code");
      gcode.push(...plotter.startGcode.split("\n"));
      gcode.push("");
    }

    gcode.push("; Drawing raster image");
    gcode.push("G90 ; Absolute positioning");
    gcode.push("G21 ; Set units to millimeters");
    gcode.push("");

    // Calculate real canvas scale
    const bedAspect = plotter.bedWidth / plotter.bedHeight;
    const canvasAspect = canvasDimensions.width / canvasDimensions.height;
    const realCanvasScale =
      bedAspect > canvasAspect
        ? plotter.bedHeight / canvasDimensions.height
        : plotter.bedWidth / canvasDimensions.width;

    // Collect all segments per scanline
    interface Segment {
      x1: number; // pixel coordinates
      x2: number;
      y: number;
    }
    const scanlines: Segment[][] = [];

    // Extract segments from pixel data
    for (let y = 0; y < height; y += lineSpacing) {
      const segments: Segment[] = [];
      let lineStart = -1;

      for (let x = 0; x <= width; x++) {
        const isBlack = x < width && pixels[y * width + x] === 1;

        if (isBlack && lineStart === -1) {
          lineStart = x;
        } else if (!isBlack && lineStart !== -1) {
          segments.push({ x1: lineStart, x2: x, y });
          lineStart = -1;
        }
      }

      if (segments.length > 0) {
        scanlines.push(segments);
      }
    }

    // Helper to transform pixel coordinates to plotter coordinates
    const toPlotterCoords = (xPx: number, yPx: number): { x: number; y: number } => {
      const xSvg = xPx * dotSize;
      const ySvg = yPx * dotSize;
      const xScaled = xSvg * svgScale;
      const yScaled = ySvg * svgScale;
      const xCanvas = svgPosition.x + xScaled;
      const yCanvas = svgPosition.y + yScaled;
      const xReal = xCanvas * realCanvasScale;
      const yReal = yCanvas * realCanvasScale;
      return {
        x: xReal,
        y: plotter.bedHeight - yReal,
      };
    };

    // Generate G-code with continuous paths on same scanline
    let pathCount = 0;
    const maxGapMm = 2.0; // Max gap to continue with pen down (mm)

    for (const segments of scanlines) {
      if (segments.length === 0) continue;

      // Sort segments by x1 (should already be sorted, but ensure it)
      segments.sort((a, b) => a.x1 - b.x1);

      let isPenDown = false;
      let lastXPlotter = -Infinity;

      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const p1 = toPlotterCoords(seg.x1, seg.y);
        const p2 = toPlotterCoords(seg.x2, seg.y);

        // Calculate gap from last endpoint
        const gap = isPenDown ? Math.abs(p1.x - lastXPlotter) : Infinity;

        if (gap > maxGapMm) {
          // Gap too large or first segment - lift pen, move, lower pen
          if (isPenDown) {
            gcode.push(plotter.penUpCommand || "G0 Z5");
            isPenDown = false;
            pathCount++;
          }
          gcode.push(`G0 X${p1.x.toFixed(3)} Y${p1.y.toFixed(3)}`);
          gcode.push(plotter.penDownCommand || "G0 Z0");
          isPenDown = true;
        } else {
          // Gap small enough - draw to start of next segment with pen down
          gcode.push(`G1 X${p1.x.toFixed(3)} Y${p1.y.toFixed(3)}`);
        }

        // Draw the segment itself
        gcode.push(`G1 X${p2.x.toFixed(3)} Y${p2.y.toFixed(3)}`);
        lastXPlotter = p2.x;
      }

      // Lift pen at end of scanline
      if (isPenDown) {
        gcode.push(plotter.penUpCommand || "G0 Z5");
        pathCount++;
      }
    }

    gcode.push("");

    // Add end G-code
    if (plotter.endGcode) {
      gcode.push("; End G-code");
      gcode.push(...plotter.endGcode.split("\n"));
    }

    return gcode.join("\n");
  } catch (error) {
    return "; Error generating G-code from raster\n; " + (error as Error).message;
  }
}
