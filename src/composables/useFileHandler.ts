import { ref } from 'vue';
import { extractPdfAsVectorSvg, renderPdfToImageBlob } from './usePdfParser';
import { 
  processRasterImage, 
  rasterToSvgPath,
  type RasterProcessingMethod,
  type RasterProcessingOptions,
  type ProcessedRasterData 
} from './useRasterProcessor';

export function useFileHandler() {
  const svgContent = ref<string | null>(null);
  const isRasterImage = ref(false);
  const originalRasterFile = ref<File | null>(null);
  const processedRasterData = ref<ProcessedRasterData | null>(null);

  const normalizeSvg = (svgText: string): string => {
    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(svgText, "image/svg+xml");
    const svgElement = svgDoc.querySelector("svg");

    if (!svgElement) return svgText;

    let viewBox = svgElement.getAttribute("viewBox");
    let width = svgElement.getAttribute("width");
    let height = svgElement.getAttribute("height");

    if (!viewBox && width && height) {
      const w = parseFloat(width);
      const h = parseFloat(height);
      if (!isNaN(w) && !isNaN(h) && w > 0 && h > 0) {
        svgElement.setAttribute("viewBox", `0 0 ${w} ${h}`);
      }
    }

    if ((!width || !height) && viewBox) {
      const vb = viewBox.split(/\s+|,/).map(parseFloat);
      if (vb.length >= 4) {
        if (!width) svgElement.setAttribute("width", vb[2].toString());
        if (!height) svgElement.setAttribute("height", vb[3].toString());
      }
    }

    width = svgElement.getAttribute("width");
    height = svgElement.getAttribute("height");
    viewBox = svgElement.getAttribute("viewBox");

    if (!viewBox) {
      const w = parseFloat(width || "100");
      const h = parseFloat(height || "100");
      svgElement.setAttribute("viewBox", `0 0 ${w} ${h}`);
    }
    
    svgElement.removeAttribute("width");
    svgElement.removeAttribute("height");
    
    return new XMLSerializer().serializeToString(svgDoc);
  };

  const cropViewBoxToContent = () => {
    if (!svgContent.value) return;

    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(svgContent.value, "image/svg+xml");
    const svgElement = svgDoc.querySelector("svg");

    if (!svgElement) return;

    const originalViewBox = svgElement.getAttribute("viewBox");
    const originalWidth = svgElement.getAttribute("width");
    const originalHeight = svgElement.getAttribute("height");
    
    const tempSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    tempSvg.innerHTML = svgElement.innerHTML;
    tempSvg.setAttribute("style", "position: absolute; visibility: hidden;");
    
    if (originalViewBox) tempSvg.setAttribute("viewBox", originalViewBox);
    if (originalWidth) tempSvg.setAttribute("width", originalWidth);
    if (originalHeight) tempSvg.setAttribute("height", originalHeight);
    
    document.body.appendChild(tempSvg);

    try {
      const bbox = tempSvg.getBBox();
      
      if (bbox.width === 0 || bbox.height === 0) {
        return;
      }

      const padding = Math.max(bbox.width, bbox.height) * 0.05;
      const newX = bbox.x - padding;
      const newY = bbox.y - padding;
      const newWidth = bbox.width + padding * 2;
      const newHeight = bbox.height + padding * 2;

      svgElement.setAttribute("viewBox", `${newX} ${newY} ${newWidth} ${newHeight}`);
      svgElement.setAttribute("width", newWidth.toString());
      svgElement.setAttribute("height", newHeight.toString());

      const newSvgText = new XMLSerializer().serializeToString(svgDoc);
      svgContent.value = newSvgText;
    } finally {
      document.body.removeChild(tempSvg);
    }
  };

  const processRasterFile = async (
    rasterMethod: RasterProcessingMethod,
    rasterThreshold: number,
    rasterInvert: boolean,
    rasterMaxResolution: number,
    rasterDotSize: number,
    rasterLineSpacing: number
  ) => {
    if (!originalRasterFile.value) return;

    const options: RasterProcessingOptions = {
      method: rasterMethod,
      threshold: rasterThreshold,
      invert: rasterInvert,
      maxResolution: rasterMaxResolution,
    };
    
    const processedRaster = await processRasterImage(originalRasterFile.value, options);
    const svgText = rasterToSvgPath(processedRaster, rasterDotSize, rasterLineSpacing);
    
    processedRasterData.value = processedRaster;
    svgContent.value = svgText;
    isRasterImage.value = true;
  };

  const handleDrop = async (
    e: DragEvent,
    rasterMethod: RasterProcessingMethod,
    rasterThreshold: number,
    rasterInvert: boolean,
    rasterMaxResolution: number,
    rasterDotSize: number,
    rasterLineSpacing: number
  ) => {
    e.preventDefault();
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    
    if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
      try {
        let svgText = await extractPdfAsVectorSvg(file, 1);
        svgText = normalizeSvg(svgText);
        
        svgContent.value = svgText;
        isRasterImage.value = false;
        
        setTimeout(() => cropViewBoxToContent(), 50);
      } catch (error) {
        try {
          const imageBlob = await renderPdfToImageBlob(file, { scale: 2.0, pageNumber: 1 });
          const imageFile = new File([imageBlob], file.name.replace('.pdf', '.png'), { type: 'image/png' });
          originalRasterFile.value = imageFile;
          await processRasterFile(rasterMethod, rasterThreshold, rasterInvert, rasterMaxResolution, rasterDotSize, rasterLineSpacing);
        } catch (rasterError) {
          alert(`Failed to load PDF: ${(error as Error).message}`);
        }
      }
      return;
    }
    
    if (file.type === "image/svg+xml" || file.name.endsWith(".svg")) {
      const reader = new FileReader();
      reader.onload = (event) => {
        let svgText = event.target?.result as string;
        svgText = normalizeSvg(svgText);
        
        svgContent.value = svgText;
        isRasterImage.value = false;
        
        setTimeout(() => cropViewBoxToContent(), 50);
      };
      reader.readAsText(file);
      return;
    }
    
    if (file.type.startsWith('image/')) {
      originalRasterFile.value = file;
      await processRasterFile(rasterMethod, rasterThreshold, rasterInvert, rasterMaxResolution, rasterDotSize, rasterLineSpacing);
      return;
    }
  };

  const clearSvg = () => {
    svgContent.value = null;
    isRasterImage.value = false;
    originalRasterFile.value = null;
    processedRasterData.value = null;
  };

  return {
    svgContent,
    isRasterImage,
    originalRasterFile,
    processedRasterData,
    handleDrop,
    processRasterFile,
    cropViewBoxToContent,
    clearSvg
  };
}
