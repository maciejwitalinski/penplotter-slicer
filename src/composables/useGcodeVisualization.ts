import { ref, type Ref } from 'vue';
import type { Plotter } from './usePlotterStore';

export function useGcodeVisualization(
  canvasDimensions: Ref<{ width: number; height: number }>
) {
  const gcodePreviewCanvas = ref<HTMLCanvasElement | null>(null);

  const visualizeGcode = (gcode: string, plotter: Plotter) => {
    const canvas = gcodePreviewCanvas.value;
    if (!canvas || !plotter) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = canvasDimensions.value.width;
    canvas.height = canvasDimensions.value.height;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const lines = gcode.split("\n");
    let currentX = 0;
    let currentY = 0;
    let penDown = false;

    const scaleX = canvas.width / plotter.bedWidth;
    const scaleY = canvas.height / plotter.bedHeight;
    const uniformScale = Math.min(scaleX, scaleY);
    
    const plotterToCanvas = (plotterX: number, plotterY: number) => {
      let x = plotterX;
      let y = plotterY;

      if (plotter.invertY) {
        y = plotter.bedHeight - y;
      }
      if (plotter.invertX) {
        x = plotter.bedWidth - x;
      }

      switch (plotter.originCorner) {
        case "top-left":
          break;
        case "top-right":
          x = plotter.bedWidth - x;
          break;
        case "bottom-left":
          y = plotter.bedHeight - y;
          break;
        case "bottom-right":
          x = plotter.bedWidth - x;
          y = plotter.bedHeight - y;
          break;
      }

      const canvasX = x * uniformScale;
      const canvasY = y * uniformScale;

      return {
        x: canvasX,
        y: canvasY,
      };
    };

    let moveCount = 0;
    lines.forEach((line) => {
      const trimmed = line.trim();
      
      if (trimmed === plotter.penDownCommand || trimmed === "PEN_DOWN") {
        penDown = true;
      } else if (trimmed === plotter.penUpCommand || trimmed === "PEN_UP") {
        penDown = false;
      }

      const match = trimmed.match(/^G[01]\s+X([-\d.]+)\s+Y([-\d.]+)/);
      if (match) {
        const targetX = parseFloat(match[1]);
        const targetY = parseFloat(match[2]);

        const from = plotterToCanvas(currentX, currentY);
        const to = plotterToCanvas(targetX, targetY);

        moveCount++;

        if (penDown) {
          ctx.strokeStyle = "#ef4444";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
        } else {
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 1;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        currentX = targetX;
        currentY = targetY;
      }
    });

    const start = plotterToCanvas(0, 0);
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(start.x, start.y, 5, 0, 2 * Math.PI);
    ctx.fill();
  };

  return {
    gcodePreviewCanvas,
    visualizeGcode
  };
}
