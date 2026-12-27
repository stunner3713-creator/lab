import { createLayoutRetry } from '../lib/canvas-stage';
import type { ShipController } from '../lib/ship-of-theseus-client';
import { COMPONENT_COUNT, replacePart } from '../lib/ship-of-theseus-state';

interface ShipRow { x: number; y: number; scale: number }
const STRAKE_COUNT = 12;

function hullTop(u: number): number {
  return 73 + 6 * Math.sin(Math.PI * u) - 13 * u ** 4;
}

function hullDepth(u: number): number {
  return 12 + 43 * Math.sin(Math.PI * u) ** 0.78;
}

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

export function shipPartAtPoint(
  px: number,
  py: number,
  shipLeft: number,
  shipTop: number,
  scale: number,
): number | undefined {
  if (scale <= 0) return undefined;
  const localX = (px - shipLeft) / scale;
  const localY = (py - shipTop) / scale;

  if (localY >= 27 && localY <= 67 && localX >= 250 && localX <= 350) {
    const column = localX >= 300 ? 1 : 0;
    const row = localY >= 47 ? 1 : 0;
    return 14 + row * 2 + column;
  }
  if (localY >= 15 && localY <= 24 && localX >= 224 && localX <= 376) return 13;
  if (localY >= 9 && localY <= 78 && Math.abs(localX - 300) <= 4) return 12;

  const u = (localX - 54) / 484;
  if (u >= 0 && u <= 1) {
    const depth = hullDepth(u);
    const offset = localY - hullTop(u);
    if (offset >= 0 && offset <= depth) {
      return Math.min(STRAKE_COUNT - 1, Math.floor(offset / depth * STRAKE_COUNT));
    }
  }

  const distanceToSegment = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((localX - x1) * dx + (localY - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(localX - (x1 + t * dx), localY - (y1 + t * dy));
  };
  if (distanceToSegment(73, 78, 50, 137) <= 8 || distanceToSegment(50, 137, 37, 145) <= 8) return 19;
  for (let oar = 0; oar < 6; oar += 1) {
    const oarU = 0.16 + oar * 0.135;
    const startX = 54 + 484 * oarU;
    const startY = hullTop(oarU) + 7;
    if (distanceToSegment(startX, startY, startX + 14, 139) <= 7) return 18;
  }
  return undefined;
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
  let visible = true;
  let destroyed = false;
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

  const drawShip = (row: ShipRow, ship: 'A' | 'B', replaced: Set<number>) => {
    const { x, y, scale } = row;
    const partColor = (index: number) => ship === 'A'
      ? replaced.has(index) ? colors.replacement : colors.original
      : replaced.has(index) ? colors.original : colors.ghost;

    const beginPart = (index: number) => {
      context.strokeStyle = partColor(index);
      context.fillStyle = partColor(index);
      context.lineWidth = Math.max(1.15, 1.45 * scale);
      context.setLineDash(ship === 'B' && !replaced.has(index) ? [3 * scale, 4 * scale] : []);
    };

    // Twelve longitudinal strakes follow the same tapered, curved galley hull.
    for (let strake = 0; strake < STRAKE_COUNT; strake += 1) {
      context.beginPath();
      for (let sample = 0; sample <= 32; sample += 1) {
        const u = sample / 32;
        const px = x + (54 + 484 * u) * scale;
        const py = y + (hullTop(u) + hullDepth(u) * strake / STRAKE_COUNT) * scale;
        if (sample === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      for (let sample = 32; sample >= 0; sample -= 1) {
        const u = sample / 32;
        const px = x + (54 + 484 * u) * scale;
        const py = y + (hullTop(u) + hullDepth(u) * (strake + 1) / STRAKE_COUNT) * scale;
        context.lineTo(px, py);
      }
      context.closePath();
      beginPart(strake);
      if (ship === 'A' || replaced.has(strake)) {
        context.globalAlpha = 0.1;
        context.fill();
        context.globalAlpha = 1;
      }
      context.stroke();
    }

    // Stern, gunwale, keel and bronze ram establish the vessel's side profile.
    context.beginPath();
    context.moveTo(x + 72 * scale, y + hullTop(0) * scale);
    context.quadraticCurveTo(x + 48 * scale, y + 59 * scale, x + 45 * scale, y + 28 * scale);
    context.lineTo(x + 37 * scale, y + 20 * scale);
    context.moveTo(x + 72 * scale, y + hullTop(0) * scale);
    context.lineTo(x + 92 * scale, y + hullTop(0) * scale);
    context.moveTo(x + 538 * scale, y + hullTop(1) * scale);
    context.lineTo(x + 574 * scale, y + 72 * scale);
    context.lineTo(x + 598 * scale, y + 73 * scale);
    context.lineTo(x + 568 * scale, y + 85 * scale);
    context.moveTo(x + 54 * scale, y + (hullTop(0) + hullDepth(0)) * scale);
    context.quadraticCurveTo(x + 292 * scale, y + 145 * scale, x + 538 * scale, y + (hullTop(1) + hullDepth(1)) * scale);
    context.moveTo(x + 54 * scale, y + hullTop(0) * scale);
    context.quadraticCurveTo(x + 300 * scale, y + 82 * scale, x + 538 * scale, y + hullTop(1) * scale);
    beginPart(0);
    context.stroke();

    // Rigging parts: mast (12), yardarm (13), then four independently replaced sail panels (14–17).
    const sailLeft = x + 250 * scale;
    const sailTop = y + 27 * scale;
    const sailWidth = 100 * scale;
    const sailHeight = 40 * scale;
    for (let panel = 0; panel < 4; panel += 1) {
      const col = panel % 2;
      const rowIndex = Math.floor(panel / 2);
      const left = sailLeft + col * sailWidth / 2;
      const top = sailTop + rowIndex * sailHeight / 2;
      const panelWidth = sailWidth / 2;
      const panelHeight = sailHeight / 2;
      context.beginPath();
      context.rect(left, top, panelWidth, panelHeight);
      beginPart(14 + panel);
      if (ship === 'A' || replaced.has(14 + panel)) {
        context.globalAlpha = 0.08;
        context.fill();
        context.globalAlpha = 1;
      }
      context.stroke();
    }
    context.beginPath();
    context.moveTo(x + 300 * scale, y + 78 * scale);
    context.lineTo(x + 300 * scale, y + 9 * scale);
    beginPart(12);
    context.lineWidth = Math.max(1.5, 2 * scale);
    context.stroke();
    context.beginPath();
    context.moveTo(x + 224 * scale, y + 20 * scale);
    context.lineTo(x + 376 * scale, y + 20 * scale);
    beginPart(13);
    context.stroke();

    // Oar bank (18) and the stern steering oar (19).
    beginPart(18);
    context.lineWidth = Math.max(1.1, 1.25 * scale);
    for (let oar = 0; oar < 6; oar += 1) {
      const u = 0.16 + oar * 0.135;
      const px = x + (54 + 484 * u) * scale;
      const py = y + (hullTop(u) + 7) * scale;
      context.beginPath();
      context.moveTo(px, py);
      context.lineTo(px + 14 * scale, y + 139 * scale);
      context.stroke();
    }
    context.beginPath();
    context.moveTo(x + 73 * scale, y + 78 * scale);
    context.lineTo(x + 50 * scale, y + 137 * scale);
    context.lineTo(x + 37 * scale, y + 145 * scale);
    beginPart(19);
    context.stroke();

    context.setLineDash([]);
    context.fillStyle = colors.line;
    context.font = `600 11px ${style.getPropertyValue('--font-mono').trim() || 'ui-monospace, monospace'}`;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(`SHIP ${ship}`, x + 56 * scale, y - 5);
  };

  const render = () => {
    if (!visible || destroyed) return;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) {
      layoutRetry.schedule();
      return;
    }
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

  const layoutRetry = createLayoutRetry(render);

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
    if (py < topY || py > topY + 150 * scale) return;
    const index = shipPartAtPoint(px, py, shipLeft, topY, scale);
    if (index !== undefined && index < COMPONENT_COUNT) {
      controller.set(replacePart({ ...controller.getState(), mode: 'step' }, index));
    }
  };
  canvas.addEventListener('click', click);
  render();
  return {
    destroy() {
      destroyed = true;
      layoutRetry.cancel();
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      unsubscribe();
      canvas.removeEventListener('click', click);
    },
    refresh() {
      if (destroyed) return;
      visible = true;
      width = 0;
      height = 0;
      render();
    },
  };
}
