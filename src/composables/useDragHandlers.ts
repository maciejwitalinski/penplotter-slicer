import { ref, type Ref } from 'vue';

export function useDragHandlers(canvasDimensions: Ref<{ width: number; height: number }>) {
  // SVG drag state
  const isDragging = ref(false);
  const dragStart = ref({ x: 0, y: 0 });
  const svgPositionPercent = ref({ x: 0, y: 0 });

  // Paper drag state
  const isPaperDragging = ref(false);
  const paperDragStart = ref({ x: 0, y: 0 });
  const paperPositionPercent = ref({ x: 0, y: 0 });

  // SVG handlers
  const startDrag = (e: MouseEvent, currentPosition: { x: number; y: number }) => {
    if (!canvasDimensions.value.width) return;
    isDragging.value = true;
    dragStart.value = {
      x: e.clientX - currentPosition.x,
      y: e.clientY - currentPosition.y,
    };
  };

  const onDrag = (e: MouseEvent) => {
    if (!isDragging.value || !canvasDimensions.value.width) return;
    const newPixelX = e.clientX - dragStart.value.x;
    const newPixelY = e.clientY - dragStart.value.y;
    
    svgPositionPercent.value = {
      x: newPixelX / canvasDimensions.value.width,
      y: newPixelY / canvasDimensions.value.height,
    };
  };

  const stopDrag = () => {
    isDragging.value = false;
  };

  // Paper handlers
  const startPaperDrag = (e: MouseEvent, currentPosition: { x: number; y: number }) => {
    isPaperDragging.value = true;
    paperDragStart.value = {
      x: e.clientX - currentPosition.x,
      y: e.clientY - currentPosition.y,
    };
    e.stopPropagation();
  };

  const onPaperDrag = (e: MouseEvent) => {
    if (!isPaperDragging.value || !canvasDimensions.value.width) return;
    const newPixelX = e.clientX - paperDragStart.value.x;
    const newPixelY = e.clientY - paperDragStart.value.y;
    
    paperPositionPercent.value = {
      x: newPixelX / canvasDimensions.value.width,
      y: newPixelY / canvasDimensions.value.height,
    };
  };

  const stopPaperDrag = () => {
    isPaperDragging.value = false;
  };

  return {
    // SVG drag
    isDragging,
    svgPositionPercent,
    startDrag,
    onDrag,
    stopDrag,
    
    // Paper drag
    isPaperDragging,
    paperPositionPercent,
    startPaperDrag,
    onPaperDrag,
    stopPaperDrag
  };
}
