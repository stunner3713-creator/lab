import { blochVector, type SpinState } from '../physics/quantum-spin';
import { sampleHydrogenOrbital, type HydrogenOrbital, type OrbitalPoint } from '../physics/hydrogen-atom';

const POINT_COUNT = 1800;
const pointSets: Record<HydrogenOrbital, OrbitalPoint[]> = {
  '1s': sampleHydrogenOrbital('1s', POINT_COUNT, seeded(0x1a2b3c4d)),
  '2pz': sampleHydrogenOrbital('2pz', POINT_COUNT, seeded(0x5e6f7788)),
};

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => { value = (1664525 * value + 1013904223) >>> 0; return value / 2 ** 32; };
}

function token(value: string): string { return value.trim(); }
function label(context: CanvasRenderingContext2D, value: string, x: number, y: number, color: string, align: CanvasTextAlign = 'left') {
  context.fillStyle = color;
  context.textAlign = align;
  context.fillText(value, x, y);
}

function rotate(point: OrbitalPoint, yaw: number, pitch: number): OrbitalPoint {
  const cy = Math.cos(yaw); const sy = Math.sin(yaw);
  const cp = Math.cos(pitch); const sp = Math.sin(pitch);
  const x = point.x * cy - point.z * sy;
  const z = point.x * sy + point.z * cy;
  return { x, y: point.y * cp - z * sp, z: point.y * sp + z * cp };
}

function drawBloch(context: CanvasRenderingContext2D, x: number, y: number, radius: number, state: SpinState, primary: string, secondary: string, border: string, gold: string, mono: string) {
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.stroke();
  context.setLineDash([3, 5]);
  context.beginPath(); context.ellipse(x, y, radius, radius * 0.3, 0, 0, Math.PI * 2); context.stroke();
  context.beginPath(); context.ellipse(x, y, radius * 0.3, radius, 0, 0, Math.PI * 2); context.stroke();
  context.setLineDash([]);
  context.beginPath(); context.moveTo(x - radius, y); context.lineTo(x + radius, y); context.moveTo(x, y - radius); context.lineTo(x, y + radius); context.stroke();
  const vector = blochVector(state);
  const vx = x + (vector.x + vector.y * 0.28) * radius * 0.83;
  const vy = y - (vector.z - vector.y * 0.2) * radius * 0.83;
  context.strokeStyle = gold; context.lineWidth = 2.5;
  context.beginPath(); context.moveTo(x, y); context.lineTo(vx, vy); context.stroke();
  context.fillStyle = gold; context.beginPath(); context.arc(vx, vy, 4, 0, Math.PI * 2); context.fill();
  context.font = `10px ${mono}`;
  label(context, 'x', x + radius + 7, y + 3, secondary);
  label(context, 'z', x + 3, y - radius - 5, secondary);
  label(context, '|ψ⟩', vx + 9, vy - 6, primary);
}

function drawCloud(context: CanvasRenderingContext2D, cx: number, cy: number, radius: number, orbital: HydrogenOrbital, state: SpinState, yaw: number, pitch: number, cyan: string, gold: string, primary: string, secondary: string, mono: string) {
  const points = pointSets[orbital];
  const sorted = points.map((point) => rotate(point, yaw, pitch)).sort((a, b) => a.z - b.z);
  const radialScale = orbital === '1s' ? radius / 5.2 : radius / 11.5;
  const camera = 0.055;
  for (const point of sorted) {
    const perspective = 1 / Math.max(0.55, 1 - point.z * camera);
    const px = cx + point.x * radialScale * perspective;
    const py = cy - point.y * radialScale * perspective;
    const depth = Math.max(0, Math.min(1, (point.z + 8) / 16));
    context.globalAlpha = 0.2 + depth * 0.64;
    context.fillStyle = cyan;
    context.beginPath(); context.arc(px, py, 0.8 + depth * 0.9, 0, Math.PI * 2); context.fill();
  }
  context.globalAlpha = 1;

  // Spin is independent of the orbital. This gold vector is an orientation overlay.
  const vector = rotate(blochVector(state), yaw, pitch);
  const projectAxis = (direction: number) => {
    const point = { x: vector.x * direction, y: vector.y * direction, z: vector.z * direction };
    const perspective = 1 / Math.max(0.55, 1 - point.z * 0.055);
    return { x: cx + point.x * radius * 0.86 * perspective, y: cy - point.y * radius * 0.86 * perspective };
  };
  const start = projectAxis(-1);
  const end = projectAxis(1);
  const vx = end.x;
  const vy = end.y;
  context.strokeStyle = gold; context.lineWidth = 2;
  context.beginPath(); context.moveTo(start.x, start.y); context.lineTo(vx, vy); context.stroke();
  const angle = Math.atan2(vy - start.y, vx - start.x);
  context.fillStyle = gold; context.beginPath();
  context.moveTo(vx, vy);
  context.lineTo(vx - 8 * Math.cos(angle - 0.45), vy - 8 * Math.sin(angle - 0.45));
  context.lineTo(vx - 8 * Math.cos(angle + 0.45), vy - 8 * Math.sin(angle + 0.45));
  context.closePath(); context.fill();

  context.shadowColor = gold; context.shadowBlur = 12; context.fillStyle = gold;
  context.beginPath(); context.arc(cx, cy, 3, 0, Math.PI * 2); context.fill(); context.shadowBlur = 0;
  context.font = `9px ${mono}`;
  label(context, 'NUCLEUS', cx, cy + 17, secondary, 'center');
  label(context, 'SPIN AXIS · OVERLAY', cx, cy + radius + 18, primary, 'center');
  label(context, 'drag to rotate view', cx, cy + radius + 32, secondary, 'center');
}

/** Perspective canvas view of hydrogenic |ψ|² samples and an independent spin-axis overlay. */
export function drawQuantumAtom(canvas: HTMLCanvasElement, state: SpinState, orbital: HydrogenOrbital, yaw: number, pitch: number): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  }
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  const styles = getComputedStyle(document.documentElement);
  const viewport = token(styles.getPropertyValue('--color-viewport'));
  const border = token(styles.getPropertyValue('--color-border-strong'));
  const primary = token(styles.getPropertyValue('--color-text'));
  const secondary = token(styles.getPropertyValue('--color-text-secondary'));
  const cyan = token(styles.getPropertyValue('--color-spin-plus'));
  const gold = token(styles.getPropertyValue('--color-spin-minus'));
  const mono = styles.getPropertyValue('--font-mono').trim();
  context.fillStyle = viewport; context.fillRect(0, 0, width, height);
  const split = width / 2;
  context.strokeStyle = border; context.lineWidth = 1;
  context.beginPath(); context.moveTo(split, 0); context.lineTo(split, height); context.stroke();
  const centerY = height * 0.53;
  const blochRadius = Math.max(26, Math.min(split * 0.32, height * 0.31));
  drawBloch(context, split / 2, centerY, blochRadius, state, primary, secondary, border, gold, mono);
  const atomRadius = Math.max(36, Math.min((width - split) * 0.36, height * 0.35));
  drawCloud(context, split + split / 2, centerY, atomRadius, orbital, state, yaw, pitch, cyan, gold, primary, secondary, mono);
  context.font = `9px ${mono}`;
  label(context, 'STATE VECTOR · BLOCH SPHERE', split / 2, height - 8, secondary, 'center');
  label(context, `a₀³|ψ${orbital === '1s' ? '₁₀₀' : '₂₁₀'}(r)|²`, split + split / 2, height - 8, secondary, 'center');
}
