import type { ShipController } from '../lib/ship-of-theseus-client';
import { COMPONENT_COUNT, replacePart } from '../lib/ship-of-theseus-state';

const SLOT = {
  keel: 0,
  hullStart: 1,
  ribStart: 13,
  oarStart: 21,
  stern: 27,
  ram: 28,
  mast: 29,
} as const;
interface Point { x: number; y: number }

function pointFor(index: number, row: { x: number; y: number; scale: number }): Point {
  const s = row.scale;
  if (index === SLOT.keel) return { x: row.x + 300 * s, y: row.y + 138 * s };
  if (index >= SLOT.hullStart && index < SLOT.ribStart) {
    const plank = index - SLOT.hullStart;
    const fraction = (plank + 0.5) / 12;
    return { x: row.x + 300 * s, y: row.y + (50 + 96 * fraction) * s };
  }
  if (index >= SLOT.ribStart && index < SLOT.oarStart) {
    const rib = index - SLOT.ribStart;
    return { x: row.x + (105 + rib * 56) * s, y: row.y + 117 * s };
  }
  if (index >= SLOT.oarStart && index < SLOT.stern) {
    const oar = index - SLOT.oarStart;
    return { x: row.x + (100 + oar * 79) * s, y: row.y + 111 * s };
  }
  if (index === SLOT.stern) return { x: row.x + 48 * s, y: row.y + 84 * s };
  if (index === SLOT.ram) return { x: row.x + 578 * s, y: row.y + 81 * s };
  return { x: row.x + 330 * s, y: row.y + 29 * s };
}

function shipLayout(width: number, height: number) {
  const compact = width < 500;
  const desiredScale = width * (compact ? 0.8 : 0.76) / 600;
  const scale = Math.min(desiredScale, height * 0.34 / 160);
  const shipWidth = scale * 600;
  return {
    compact,
    scale,
    shipWidth,
    shipLeft: (width - shipWidth) / 2,
    topY: height * (compact ? 0.16 : 0.12),
    bottomY: height * (compact ? 0.57 : 0.58),
  };
}

export function mountShipStage(canvas: HTMLCanvasElement, controller: ShipController) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D context unavailable');
  const style = getComputedStyle(canvas);
  const colors = {
    background: style.getPropertyValue('--color-viewport').trim(),
    label: style.getPropertyValue('--color-text-secondary').trim(),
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
    const state = controller.getState();
    const replaced = new Set(state.replacedParts);
    const rowA = { x: shipLeft, y: topY, scale };
    const rowB = { x: shipLeft, y: bottomY, scale };

    const partColor = (index: number, ship: 'A' | 'B') => {
      if (ship === 'A') return replaced.has(index) ? colors.replacement : colors.original;
      return replaced.has(index) ? colors.original : colors.ghost;
    };

    const text = (value: string, x: number, y: number, size: number, color = colors.label) => {
      context.fillStyle = color;
      context.font = `${Math.max(9, size * scale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      context.fillText(value, x, y);
    };
    const drawShip = (row: { x: number; y: number; scale: number }, ship: 'A' | 'B') => {
      const { x, y, scale: s } = row;
      const ghost = ship === 'B';
      const hullTop = y + 72 * s;
      const hullBottom = y + 147 * s;
      context.save();
      context.lineWidth = Math.max(1, 1.4 * s);
      context.setLineDash(ghost ? [4 * s, 5 * s] : []);
      context.strokeStyle = colors.line;
      context.beginPath();
      context.moveTo(x + 56 * s, y + 72 * s);
      context.quadraticCurveTo(x + 300 * s, y + 50 * s, x + 548 * s, y + 72 * s);
      context.quadraticCurveTo(x + 520 * s, y + 146 * s, x + 300 * s, y + 146 * s);
      context.quadraticCurveTo(x + 82 * s, y + 146 * s, x + 56 * s, y + 72 * s);
      context.closePath();
      context.stroke();

      // Twelve long, gently curved hull strakes make a continuous trireme hull.
      const hullStart = x + 56 * s;
      const hullEnd = x + 548 * s;
      const upperAt = (u: number) => y + (72 - Math.sin(Math.PI * u) * 22) * s;
      const lowerAt = (u: number) => y + (112 + Math.sin(Math.PI * u) * 34) * s;
      for (let plank = 0; plank < 12; plank += 1) {
        const index = SLOT.hullStart + plank;
        const f0 = plank / 12;
        const f1 = (plank + 1) / 12;
        const bandAt = (u: number, fraction: number) => upperAt(u) + (lowerAt(u) - upperAt(u)) * fraction;
        const mid = 0.5;
        const leftTop = bandAt(0, f0);
        const leftBottom = bandAt(0, f1);
        const centerTop = bandAt(mid, f0);
        const centerBottom = bandAt(mid, f1);
        const rightTop = bandAt(1, f0);
        const rightBottom = bandAt(1, f1);
        context.beginPath();
        context.moveTo(hullStart, leftTop);
        context.quadraticCurveTo(x + 300 * s, centerTop, hullEnd, rightTop);
        context.lineTo(hullEnd, rightBottom);
        context.quadraticCurveTo(x + 300 * s, centerBottom, hullStart, leftBottom);
        context.closePath();
        context.fillStyle = partColor(index, ship);
        if (!(ghost && !replaced.has(index))) {
          context.globalAlpha = 0.17;
          context.fill();
          context.globalAlpha = 1;
        }
        context.strokeStyle = partColor(index, ship);
        context.setLineDash(ghost && !replaced.has(index) ? [4 * s, 5 * s] : []);
        context.lineWidth = Math.max(1.3, 2.2 * s);
        context.stroke();
      }

      // Keel and eight ribs are distinct structural components.
      const keelIndex = SLOT.keel;
      context.strokeStyle = partColor(keelIndex, ship);
      context.setLineDash(ghost && !replaced.has(keelIndex) ? [4 * s, 5 * s] : []);
      context.lineWidth = Math.max(2, 4 * s);
      context.beginPath();
      context.moveTo(x + 82 * s, y + 120 * s);
      context.quadraticCurveTo(x + 300 * s, y + 157 * s, x + 518 * s, y + 120 * s);
      context.stroke();
      for (let rib = 0; rib < 8; rib += 1) {
        const index = SLOT.ribStart + rib;
        const rx = x + (102 + rib * 56) * s;
        context.beginPath();
        context.strokeStyle = partColor(index, ship);
        context.setLineDash(ghost && !replaced.has(index) ? [4 * s, 5 * s] : []);
        context.lineWidth = Math.max(1.5, 2.4 * s);
        context.moveTo(rx, hullTop + 1 * s);
        context.quadraticCurveTo(rx - 12 * s, y + 133 * s, rx + 7 * s, hullBottom + 3 * s);
        context.stroke();
      }

      // Six oars, each shown as a long shaft and a shaped blade.
      for (let oar = 0; oar < 6; oar += 1) {
        const index = SLOT.oarStart + oar;
        const ox = x + (108 + oar * 77) * s;
        context.strokeStyle = partColor(index, ship);
        context.setLineDash(ghost && !replaced.has(index) ? [4 * s, 5 * s] : []);
        context.lineWidth = Math.max(1.5, 2.2 * s);
        context.beginPath();
        context.moveTo(ox, y + 77 * s);
        context.lineTo(ox - 22 * s, y + 151 * s);
        context.stroke();
        context.beginPath();
        context.moveTo(ox - 22 * s, y + 151 * s);
        context.lineTo(ox - 33 * s, y + 147 * s);
        context.lineTo(ox - 18 * s, y + 160 * s);
        context.closePath();
        context.stroke();
      }

      // Stern post, bow ram, mast, yard and sail are clean profile paths.
      context.strokeStyle = partColor(SLOT.stern, ship);
      context.setLineDash(ghost && !replaced.has(SLOT.stern) ? [4 * s, 5 * s] : []);
      context.lineWidth = Math.max(2, 3 * s);
      context.beginPath();
      context.moveTo(x + 88 * s, hullBottom);
      context.lineTo(x + 54 * s, y + 64 * s);
      context.lineTo(x + 53 * s, y + 43 * s);
      context.stroke();
      context.strokeStyle = partColor(SLOT.ram, ship);
      context.setLineDash(ghost && !replaced.has(SLOT.ram) ? [4 * s, 5 * s] : []);
      context.beginPath();
      context.moveTo(x + 520 * s, hullTop + 3 * s);
      context.lineTo(x + 565 * s, y + 80 * s);
      context.lineTo(x + 592 * s, y + 78 * s);
      context.lineTo(x + 566 * s, y + 88 * s);
      context.stroke();
      context.strokeStyle = partColor(SLOT.mast, ship);
      context.setLineDash(ghost && !replaced.has(SLOT.mast) ? [4 * s, 5 * s] : []);
      context.lineWidth = Math.max(2, 3 * s);
      context.beginPath();
      context.moveTo(x + 300 * s, y + 69 * s);
      context.lineTo(x + 300 * s, y + 4 * s);
      context.moveTo(x + 224 * s, y + 29 * s);
      context.lineTo(x + 377 * s, y + 29 * s);
      context.moveTo(x + 300 * s, y + 31 * s);
      context.lineTo(x + 370 * s, y + 61 * s);
      context.lineTo(x + 300 * s, y + 61 * s);
      context.closePath();
      context.stroke();
      context.restore();

      text('KEEL', x + 247 * s, y + 147 * s, 9);
      text('HULL PLANKS', x + 235 * s, y + 101 * s, 8);
      text('RIBS', x + 320 * s, y + 133 * s, 8);
      text('MAST', x + 307 * s, y + 12 * s, 8);
      text('STERN', x + 15 * s, y + 58 * s, 8);
      text('BOW RAM', x + 542 * s, y + 103 * s, 8);
      text('OARS', x + 448 * s, y + 157 * s, 8);
    };

    const labelY = Math.max(13, topY - 15 * scale);
    text('SHIP A — THE CONTINUOUS VOYAGE', shipLeft, labelY, 12, colors.original);
    text('SHIP B — THE REASSEMBLED ORIGINAL', shipLeft, bottomY - 15 * scale, 12, colors.original);
    drawShip(rowA, 'A');
    drawShip(rowB, 'B');

    // A single bright transfer trajectory ties the latest migrating plank to its exact slot below.
    if (state.replacedParts.length > 0) {
      const index = state.replacedParts[state.replacedParts.length - 1]!;
      const from = pointFor(index, rowA);
      const to = pointFor(index, rowB);
      context.save();
      context.strokeStyle = colors.original;
      context.lineWidth = Math.max(1.5, 2 * scale);
      context.setLineDash([5 * scale, 4 * scale]);
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.bezierCurveTo(from.x + 18 * scale, from.y + 38 * scale, to.x + 18 * scale, to.y - 38 * scale, to.x, to.y);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = colors.original;
      context.beginPath();
      context.arc(to.x, to.y, Math.max(2, 3 * scale), 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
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
    const { shipLeft, shipWidth, scale, topY } = shipLayout(rect.width, rect.height);
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    if (py < topY || py > topY + 160 * scale || px < shipLeft || px > shipLeft + shipWidth) return;
    let nearest = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    const row = { x: shipLeft, y: topY, scale };
    for (let index = 0; index < COMPONENT_COUNT; index += 1) {
      const point = pointFor(index, row);
      const distance = Math.hypot(point.x - px, point.y - py);
      if (distance < bestDistance) { bestDistance = distance; nearest = index; }
    }
    if (bestDistance <= 42 * scale) controller.set(replacePart({ ...controller.getState(), mode: 'step' }, nearest));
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
