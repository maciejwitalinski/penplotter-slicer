import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs';

export interface PdfToSvgOptions {
  scale?: number;
  pageNumber?: number;
}

export async function convertPdfToSvg(
  pdfFile: File | ArrayBuffer,
  options: PdfToSvgOptions = {}
): Promise<string> {
  const { scale = 2.0, pageNumber = 1 } = options;

  try {
    const arrayBuffer = pdfFile instanceof File 
      ? await pdfFile.arrayBuffer() 
      : pdfFile;
    
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale });

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", viewport.width.toString());
    svg.setAttribute("height", viewport.height.toString());
    svg.setAttribute("viewBox", `0 0 ${viewport.width} ${viewport.height}`);

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    
    if (!context) {
      throw new Error("Nie można utworzyć kontekstu 2D");
    }

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({
      canvasContext: context,
      viewport: viewport,
      canvas: canvas,
    }).promise;

    const imageData = canvas.toDataURL("image/png");
    const image = document.createElementNS(svgNS, "image");
    image.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", imageData);
    image.setAttribute("x", "0");
    image.setAttribute("y", "0");
    image.setAttribute("width", viewport.width.toString());
    image.setAttribute("height", viewport.height.toString());
    svg.appendChild(image);

    const serializer = new XMLSerializer();
    return serializer.serializeToString(svg);
  } catch (error) {
    throw new Error(`Nie udało się przekonwertować PDF: ${(error as Error).message}`);
  }
}


export async function extractPdfAsVectorSvg(
  pdfFile: File | ArrayBuffer,
  pageNumber: number = 1
): Promise<string> {
  try {
    const arrayBuffer = pdfFile instanceof File 
      ? await pdfFile.arrayBuffer() 
      : pdfFile;
    
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(pageNumber);
    
    const viewport = page.getViewport({ scale: 1.0 });
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", viewport.width.toString());
    svg.setAttribute("height", viewport.height.toString());
    svg.setAttribute("viewBox", `0 0 ${viewport.width} ${viewport.height}`);
    
    const g = document.createElementNS(svgNS, "g");
    
    const textContent = await page.getTextContent();
    
    textContent.items.forEach((item: any) => {
      if (!item.str || item.str.trim() === '') return;
      
      const text = document.createElementNS(svgNS, "text");
      
      const x = item.transform[4];
      const y = viewport.height - item.transform[5];
      
      text.setAttribute("x", x.toString());
      text.setAttribute("y", y.toString());
      text.setAttribute("font-size", Math.abs(item.transform[0]).toString());
      text.setAttribute("fill", "black");
      text.setAttribute("font-family", item.fontName || "sans-serif");
      text.textContent = item.str;
      
      g.appendChild(text);
    });
    
    const ops = await page.getOperatorList();
    let currentPath = "";
    let currentX = 0;
    let currentY = 0;
    let pathCount = 0;
    
    const OPS = pdfjsLib.OPS as any;
    
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];
      
      switch (fn) {
        case OPS.moveTo:
          currentX = args[0];
          currentY = viewport.height - args[1];
          currentPath += `M ${currentX} ${currentY} `;
          break;
        case OPS.lineTo:
          currentX = args[0];
          currentY = viewport.height - args[1];
          currentPath += `L ${currentX} ${currentY} `;
          break;
        case OPS.curveTo:
        case OPS.curveTo2:
        case OPS.curveTo3:
          const x1 = args[0];
          const y1 = viewport.height - args[1];
          const x2 = args[2];
          const y2 = viewport.height - args[3];
          const x = args[4];
          const y = viewport.height - args[5];
          currentPath += `C ${x1} ${y1}, ${x2} ${y2}, ${x} ${y} `;
          currentX = x;
          currentY = y;
          break;
        case OPS.closePath:
          currentPath += "Z ";
          break;
        case OPS.stroke:
        case OPS.fill:
        case OPS.eoFill:
        case OPS.fillStroke:
        case OPS.eoFillStroke:
          if (currentPath.trim()) {
            const path = document.createElementNS(svgNS, "path");
            path.setAttribute("d", currentPath);
            path.setAttribute("fill", fn === OPS.stroke ? "none" : "black");
            path.setAttribute("stroke", fn === OPS.fill || fn === OPS.eoFill ? "none" : "black");
            path.setAttribute("stroke-width", "1");
            g.appendChild(path);
            pathCount++;
            currentPath = "";
          }
          break;
      }
    }
    
    svg.appendChild(g);
    
    const serializer = new XMLSerializer();
    return serializer.serializeToString(svg);
  } catch (error) {
    throw new Error(`Failed to extract content from PDF: ${(error as Error).message}`);
  }
}

/**
 * Extract vector paths from PDF (advanced)
 */
export async function extractPdfVectorPaths(
  pdfFile: File | ArrayBuffer,
  pageNumber: number = 1
): Promise<string> {
  try {
    const arrayBuffer = pdfFile instanceof File 
      ? await pdfFile.arrayBuffer() 
      : pdfFile;
    
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(pageNumber);
    
    const ops = await page.getOperatorList();
    
    const viewport = page.getViewport({ scale: 1.0 });
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", viewport.width.toString());
    svg.setAttribute("height", viewport.height.toString());
    svg.setAttribute("viewBox", `0 0 ${viewport.width} ${viewport.height}`);
    
    const g = document.createElementNS(svgNS, "g");
    let currentPath = "";
    let currentX = 0;
    let currentY = 0;
    
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i];
      
      const OPS = pdfjsLib.OPS as any;
      
      switch (fn) {
        case OPS.moveTo:
          currentX = args[0];
          currentY = viewport.height - args[1];
          currentPath += `M ${currentX} ${currentY} `;
          break;
        case OPS.lineTo:
          currentX = args[0];
          currentY = viewport.height - args[1];
          currentPath += `L ${currentX} ${currentY} `;
          break;
        case OPS.curveTo:
        case OPS.curveTo2:
        case OPS.curveTo3:
          const x1 = args[0];
          const y1 = viewport.height - args[1];
          const x2 = args[2];
          const y2 = viewport.height - args[3];
          const x = args[4];
          const y = viewport.height - args[5];
          currentPath += `C ${x1} ${y1}, ${x2} ${y2}, ${x} ${y} `;
          currentX = x;
          currentY = y;
          break;
        case OPS.closePath:
          currentPath += "Z ";
          break;
        case OPS.stroke:
        case OPS.fill:
        case OPS.eoFill:
        case OPS.fillStroke:
        case OPS.eoFillStroke:
          if (currentPath) {
            const path = document.createElementNS(svgNS, "path");
            path.setAttribute("d", currentPath);
            path.setAttribute("fill", fn === OPS.stroke ? "none" : "black");
            path.setAttribute("stroke", fn === OPS.fill || fn === OPS.eoFill ? "none" : "black");
            path.setAttribute("stroke-width", "1");
            g.appendChild(path);
            currentPath = "";
          }
          break;
      }
    }
    
    svg.appendChild(g);
    
    // Check if any paths were found
    if (g.children.length === 0) {
      throw new Error("No vector paths found in PDF");
    }
    
    const serializer = new XMLSerializer();
    return serializer.serializeToString(svg);
  } catch (error) {
    throw new Error(`Failed to extract paths from PDF: ${(error as Error).message}`);
  }
}

/**
 * Render PDF to PNG Blob image (for raster processing)
 */
export async function renderPdfToImageBlob(
  pdfFile: File | ArrayBuffer,
  options: PdfToSvgOptions = {}
): Promise<Blob> {
  const { scale = 2.0, pageNumber = 1 } = options;

  try {
    // Load PDF
    const arrayBuffer = pdfFile instanceof File 
      ? await pdfFile.arrayBuffer() 
      : pdfFile;
    
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    // Get page
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale });

    // Render to canvas
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    
    if (!context) {
      throw new Error("Cannot create 2D context");
    }

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    // Render PDF page to canvas
    await page.render({
      canvasContext: context,
      viewport: viewport,
      canvas: canvas,
    }).promise;

    // Convert canvas to PNG Blob
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Failed to create Blob from canvas"));
        }
      }, "image/png");
    });
  } catch (error) {
    throw new Error(`Failed to render PDF: ${(error as Error).message}`);
  }
}

export async function getPdfPageCount(pdfFile: File | ArrayBuffer): Promise<number> {
  try {
    const arrayBuffer = pdfFile instanceof File 
      ? await pdfFile.arrayBuffer() 
      : pdfFile;
    
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    return pdf.numPages;
  } catch (error) {
    return 0;
  }
}
