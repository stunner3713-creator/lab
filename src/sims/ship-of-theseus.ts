import type { ShipController } from '../lib/ship-of-theseus-client';
import { COMPONENT_COUNT, replacePart } from '../lib/ship-of-theseus-state';

interface ShipRow { x: number; y: number; scale: number }

export function shipLayout(width: number, height: number) {
  const desiredScale = width * (width < 500 ? 0.8 : 0.76) / 600;
  // Reserve room for two 152-unit ship profiles, their labels, and 24px
  // breathing room at both canvas boundaries.
  const scale = Math.min(desiredScale, Math.max(0, (height - 104) / 304));
  const shipWidth = scale * 600;
  const topY = 40;
  const bottomY = height - 24 - 152 * scale;
  return {
    scale,
    shipWidth,
    shipLeft: (width - shipWidth) / 2,
    topY,
    bottomY,
  };
}

export function mountShipStage(canvas: HTMLCanvasElement, controller: ShipController) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D context unavailable');
  const style = getComputedStyle(canvas);
  const colors = {
    background: style.getPropertyValue('--color-viewport').trim(),
    line: style.getPropertyValue('--color-border-strong').trim(),
    ghost: style.getPropertyValue('--color-ship-ghost').trim(),
    original: style.getPropertyValue('--color-ship-original').trim(),
    replacement: style.getPropertyValue('--color-ship-replacement').trim(),
  };
  let width = 0;
  let height = 0;
  let visible = false;
  let destroyed = false;
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

  const drawShip = (row: ShipRow, ship: 'A' | 'B', replaced: Set<number>) => {
    const { x, y, scale } = row;
    const startX = x + 56 * scale;
    const endX = x + 548 * scale;
    const upper = (u: number) => y + (72 - 18 * Math.sin(Math.PI * u)) * scale;
    const lower = (u: number) => y + (92 + 38 * Math.sin(Math.PI * u)) * scale;
    const partColor = (index: number) => ship === 'A'
      ? replaced.has(index) ? colors.replacement : colors.original
      : replaced.has(index) ? colors.original : colors.ghost;

    // Twenty vertical plank panels share the same curved top and keel line on both ships.
    for (let panel = 0; panel < COMPONENT_COUNT; panel += 1) {
      const index = panel;
      const u0 = panel / COMPONENT_COUNT;
      const u1 = (panel + 1) / COMPONENT_COUNT;
      const um = (u0 + u1) / 2;
      const x0 = startX + (endX - startX) * u0;
      const x1 = startX + (endX - startX) * u1;
      context.beginPath();
      context.moveTo(x0, upper(u0));
      context.quadraticCurveTo(startX + (endX - startX) * um, upper(um), x1, upper(u1));
      context.lineTo(x1, lower(u1));
      context.quadraticCurveTo(startX + (endX - startX) * um, lower(um), x0, lower(u0));
      context.closePath();
      context.strokeStyle = partColor(index);
      context.fillStyle = partColor(index);
      if (ship === 'A' || replaced.has(index)) {
        context.globalAlpha = 0.16;
        context.fill();
        context.globalAlpha = 1;
      }
      context.setLineDash(ship === 'B' && !replaced.has(index) ? [3 * scale, 4 * scale] : []);
      context.lineWidth = Math.max(1.15, 1.5 * scale);
      context.stroke();
    }

    // Neutral profile frame: swept stern, deck beam, pointed rostrum, keel, mast and oars.
    context.save();
    context.setLineDash(ship === 'B' ? [4 * scale, 5 * scale] : []);
    context.strokeStyle = colors.line;
    context.lineWidth = Math.max(1.3, 1.8 * scale);
    context.beginPath();
    context.moveTo(startX, upper(0));
    context.quadraticCurveTo(x + 30 * scale, y + 52 * scale, x + 48 * scale, y + 8 * scale);
    context.moveTo(startX, lower(0));
    context.lineTo(x + 84 * scale, lower(0));
    context.moveTo(endX, upper(1));
    context.lineTo(x + 572 * scale, y + 88 * scale);
    context.lineTo(x + 598 * scale, y + 86 * scale);
    context.lineTo(x + 574 * scale, y + 96 * scale);
    context.moveTo(x + 84 * scale, lower(0));
    context.quadraticCurveTo(x + 300 * scale, y + 151 * scale, x + 520 * scale, lower(1));
    context.moveTo(x + 56 * scale, y + 68 * scale);
    context.lineTo(x + 548 * scale, y + 68 * scale);
    context.stroke();

    context.beginPath();
    context.moveTo(x + 300 * scale, y + 68 * scale);
    context.lineTo(x + 300 * scale, y + 4 * scale);
    context.moveTo(x + 225 * scale, y + 27 * scale);
    context.lineTo(x + 375 * scale, y + 27 * scale);
    context.moveTo(x + 106 * scale, y + 77 * scale);
    context.lineTo(x + 84 * scale, y + 150 * scale);
    context.moveTo(x + 184 * scale, y + 71 * scale);
    context.lineTo(x + 170 * scale, y + 151 * scale);
    context.moveTo(x + 262 * scale, y + 64 * scale);
    context.lineTo(x + 260 * scale, y + 152 * scale);
    context.moveTo(x + 340 * scale, y + 64 * scale);
    context.lineTo(x + 350 * scale, y + 152 * scale);
    context.moveTo(x + 418 * scale, y + 71 * scale);
    context.lineTo(x + 440 * scale, y + 151 * scale);
    context.moveTo(x + 495 * scale, y + 77 * scale);
    context.lineTo(x + 520 * scale, y + 149 * scale);
    context.stroke();
    context.restore();

    context.fillStyle = colors.line;
    context.font = `600 11px ${style.getPropertyValue('--font-mono').trim() || 'ui-monospace, monospace'}`;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(`SHIP ${ship}`, x + 56 * scale, y - 5);
  };

  const render = () => {
    if (!visible || destroyed) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) return;
    const ratio = pixelRatio();
    if (width !== bounds.width || height !== bounds.height) {
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = colors.background;
    context.fillRect(0, 0, width, height);
    const { shipLeft, scale, topY, bottomY } = shipLayout(width, height);
    const replaced = new Set(controller.getState().replacedParts);
    drawShip({ x: shipLeft, y: topY, scale }, 'A', replaced);
    drawShip({ x: shipLeft, y: bottomY, scale }, 'B', replaced);
  };

  const resizeObserver = new ResizeObserver(render);
  resizeObserver.observe(canvas);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = Boolean(entry?.isIntersecting);
    if (visible) render();
  });
  intersectionObserver.observe(canvas);
  const unsubscribe = controller.subscribe(render);
  const click = (event: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    const { shipLeft, scale, topY } = shipLayout(rect.width, rect.height);
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const lowerBound = topY + 152 * scale;
    if (py < topY + 50 * scale || py > lowerBound || px < shipLeft + 56 * scale || px > shipLeft + 548 * scale) return;
    const startX = shipLeft + 56 * scale;
    const endX = shipLeft + 548 * scale;
    const index = Math.floor((px - startX) / ((endX - startX) / COMPONENT_COUNT));
    if (index >= 0 && index < COMPONENT_COUNT) {
      controller.set(replacePart({ ...controller.getState(), mode: 'step' }, index));
    }
  };
  canvas.addEventListener('click', click);
  render();
  return {
    destroy() {
      destroyed = true;
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      unsubscribe();
      canvas.removeEventListener('click', click);
    },
  };
}
