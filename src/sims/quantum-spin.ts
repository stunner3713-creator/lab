import { blochVector, type SpinAxis, type SpinState } from '../physics/quantum-spin';
import { orientedHydrogenDensity, type HydrogenOrbital } from '../physics/hydrogen-orbitals';

export interface SpinDisplayCounts {
  total: number;
  plus: number;
}

function color(value: string): [number, number, number] {
  const hex = value.trim().replace('#', '');
  return [0, 2, 4].map((index) => Number.parseInt(hex.slice(index, index + 2), 16)) as [number, number, number];
}

/** Draw the spin and hydrogen orbital instruments. Orbital orientation is a display mapping only. */
export function drawQuantumSpin(
  canvas: HTMLCanvasElement,
  state: SpinState,
  orbital: HydrogenOrbital,
  axis: SpinAxis,
  counts: SpinDisplayCounts,
): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  const tokens = getComputedStyle(document.documentElement);
  const viewport = tokens.getPropertyValue('--color-viewport').trim();
  const text = tokens.getPropertyValue('--color-text').trim();
  const secondary = tokens.getPropertyValue('--color-text-secondary').trim();
  const border = tokens.getPropertyValue('--color-border-strong').trim();
  const gold = tokens.getPropertyValue('--color-accent').trim();
  const nucleusColor = tokens.getPropertyValue('--color-nucleus').trim();
  const black = color(viewport);
  const blue = color(tokens.getPropertyValue('--color-orbital'));
  const deepBlue = color(tokens.getPropertyValue('--color-orbital-deep'));
  const split = width / 2;

  context.fillStyle = viewport;
  context.fillRect(0, 0, width, height);
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(split, 0);
  context.lineTo(split, height);
  context.stroke();

  const cx = split / 2;
  const cy = height / 2;
  const radius = Math.max(22, Math.min(split * 0.38, height * 0.39));
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.ellipse(cx, cy, radius, radius * 0.31, 0, 0, Math.PI * 2);
  context.stroke();
  for (const factor of [0.42, 0.72]) {
    context.beginPath();
    context.ellipse(cx, cy, radius * factor, radius, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(cx - radius, cy);
  context.lineTo(cx + radius, cy);
  context.moveTo(cx, cy - radius);
  context.lineTo(cx, cy + radius);
  context.stroke();
  const vector = blochVector(state);
  const vx = cx + radius * 0.86 * vector.x;
  const vy = cy - radius * 0.86 * vector.z;
  context.strokeStyle = gold;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(cx, cy);
  context.lineTo(vx, vy);
  context.stroke();
  context.fillStyle = gold;
  context.beginPath();
  context.arc(vx, vy, 5, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = secondary;
  context.font = '11px ui-monospace, monospace';
  context.textAlign = 'center';
  context.fillText('x', cx + radius + 9, cy + 4);
  context.fillText('z', cx + 3, cy - radius - 5);
  context.fillText('y', cx - radius - 9, cy + 4);
  context.fillStyle = text;
  context.font = '12px ui-monospace, monospace';
  context.fillText('|ψ⟩', vx + 12, vy - 8);

  const orbitalLeft = split;
  const orbitalWidth = width - split;
  const plotSize = Math.max(1, Math.floor(Math.min(orbitalWidth * 0.76, height * 0.86)));
  const plotWidth = plotSize;
  const plotHeight = plotSize;
  const plotX = Math.floor(orbitalLeft + (orbitalWidth - plotWidth) * 0.42);
  const plotY = Math.floor((height - plotHeight) / 2);
  const pixelWidth = Math.max(1, Math.round(plotWidth * dpr));
  const pixelHeight = Math.max(1, Math.round(plotHeight * dpr));
  const pixels = new ImageData(pixelWidth, pixelHeight);
  const axisNorm = Math.hypot(vector.x, vector.z);
  const axisX = axisNorm > 1e-8 ? vector.x / axisNorm : 0;
  const axisZ = axisNorm > 1e-8 ? vector.z / axisNorm : 1;
  const extent = 12;
  const scale = orbital === '1s' ? 16 : orbital === '2pz' ? 340 : 28_000;
  for (let py = 0; py < pixelHeight; py += 1) {
    const z = (0.5 - py / Math.max(1, pixelHeight - 1)) * extent * 2;
    for (let px = 0; px < pixelWidth; px += 1) {
      const x = (px / Math.max(1, pixelWidth - 1) - 0.5) * extent * 2;
      const density = orientedHydrogenDensity(orbital, x, z, axisX, axisZ);
      const intensity = Math.min(1, 1 - Math.exp(-scale * density));
      const radiusPixels = Math.hypot((px - pixelWidth / 2) / dpr, (py - pixelHeight / 2) / dpr);
      const radialFade = Math.exp(-radiusPixels / 40);
      const alpha = Math.min(0.94, intensity * radialFade);
      const index = (py * pixelWidth + px) * 4;
      const t = Math.min(1, intensity * 1.6);
      const light = [
        deepBlue[0] + (blue[0] - deepBlue[0]) * t,
        deepBlue[1] + (blue[1] - deepBlue[1]) * t,
        deepBlue[2] + (blue[2] - deepBlue[2]) * t,
      ];
      // Composite density light onto opaque obsidian. This prevents transparent
      // ImageData from clearing the black backing and exposing page colors.
      pixels.data[index] = black[0] + (light[0] - black[0]) * alpha;
      pixels.data[index + 1] = black[1] + (light[1] - black[1]) * alpha;
      pixels.data[index + 2] = black[2] + (light[2] - black[2]) * alpha;
      pixels.data[index + 3] = 255;
    }
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.putImageData(pixels, Math.round(plotX * dpr), Math.round(plotY * dpr));
  context.setTransform(dpr, 0, 0, dpr, 0, 0);

  context.fillStyle = nucleusColor;
  context.beginPath();
  context.arc(plotX + plotWidth / 2, plotY + plotHeight / 2, 2, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = secondary;
  context.font = '10px ui-monospace, monospace';
  context.textAlign = 'center';
  context.fillText('CROSS-SECTION · x–z PLANE · r / a₀', orbitalLeft + orbitalWidth / 2, height - 7);
  context.textAlign = 'left';
  const detectorX = orbitalLeft + orbitalWidth * 0.89;
  const plusY = height * 0.36;
  const minusY = height * 0.64;
  context.fillStyle = secondary;
  context.fillText('+', detectorX + 8, plusY + 3);
  context.fillText('−', detectorX + 8, minusY + 3);
  const drawRings = (amount: number, y: number, ringColor: string) => {
    context.strokeStyle = ringColor;
    context.lineWidth = 1;
    for (let index = 0; index < Math.min(amount, 24); index += 1) {
      const x = detectorX + (index % 4) * 5;
      const rowY = y + Math.floor(index / 4) * 6;
      context.globalAlpha = 0.22;
      context.beginPath();
      context.arc(x, rowY, 2.4, 0, Math.PI * 2);
      context.stroke();
    }
  };
  drawRings(counts.plus, plusY, gold);
  drawRings(counts.total - counts.plus, minusY, text);
  context.globalAlpha = 1;
  context.textAlign = 'center';
  context.fillStyle = secondary;
  context.fillText(`REGISTER · N ${counts.total} · AXIS ${axis.toUpperCase()}`, orbitalLeft + orbitalWidth / 2, 13);
  context.textAlign = 'start';
}
