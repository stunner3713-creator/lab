import { blochVector, spinProbabilities, type SpinAxis, type SpinState } from '../physics/quantum-spin';

export interface QuantumAnalyzerReadouts {
  counts: { total: number; plus: number };
  events: readonly (1 | -1)[];
  measurementFlash: number;
  phaseTravel: number;
}

interface Point3 { x: number; y: number; z: number }

function color(value: string): string { return value.trim(); }
function label(context: CanvasRenderingContext2D, value: string, x: number, y: number, fill: string, align: CanvasTextAlign = 'left') {
  context.fillStyle = fill;
  context.textAlign = align;
  context.fillText(value, x, y);
}

function project(point: Point3, cx: number, cy: number, radius: number, yaw: number, elevation: number) {
  const cyaw = Math.cos(yaw); const syaw = Math.sin(yaw);
  const ce = Math.cos(elevation); const se = Math.sin(elevation);
  const horizontal = point.x * cyaw + point.y * syaw;
  const depth = -point.x * syaw + point.y * cyaw;
  const vertical = point.z * ce - depth * se;
  const viewDepth = point.z * se + depth * ce;
  return { x: cx + horizontal * radius, y: cy - vertical * radius, depth: viewDepth };
}

function drawCurve(context: CanvasRenderingContext2D, points: Point3[], cx: number, cy: number, radius: number, yaw: number, elevation: number, close = false) {
  context.beginPath();
  points.forEach((point, index) => {
    const p = project(point, cx, cy, radius, yaw, elevation);
    if (index === 0) context.moveTo(p.x, p.y);
    else context.lineTo(p.x, p.y);
  });
  if (close) context.closePath();
}

function drawBloch(context: CanvasRenderingContext2D, x: number, y: number, radius: number, state: SpinState, axis: SpinAxis, phaseTravel: number, flash: number, yaw: number, elevation: number, colors: { cyan: string; amber: string; text: string; secondary: string; border: string; mono: string }, now: number, panelWidth: number) {
  const { cyan, amber, text: primary, secondary, border, mono } = colors;
  const ringPoints = (z: number) => {
    const ringRadius = Math.sqrt(Math.max(0, 1 - z * z));
    return Array.from({ length: 73 }, (_, index) => {
      const phi = (index / 72) * Math.PI * 2;
      return { x: ringRadius * Math.cos(phi), y: ringRadius * Math.sin(phi), z };
    });
  };

  const equator = ringPoints(0);
  context.fillStyle = cyan;
  context.globalAlpha = 0.045;
  drawCurve(context, equator, x, y, radius, yaw, elevation, true);
  context.fill();
  context.globalAlpha = 1;

  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.stroke();

  for (const z of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) {
    const isEquator = z === 0;
    context.globalAlpha = isEquator ? 0.68 : 0.36;
    context.strokeStyle = isEquator ? cyan : border;
    context.setLineDash(isEquator ? [] : [2, 4]);
    drawCurve(context, ringPoints(z), x, y, radius, yaw, elevation);
    context.stroke();
  }
  context.setLineDash([]);
  // Two meridians show the sphere's orientation while remaining valid at every camera angle.
  for (const meridian of [0, Math.PI / 2]) {
    const points = Array.from({ length: 73 }, (_, index) => {
      const latitude = -Math.PI / 2 + index / 72 * Math.PI;
      return { x: Math.cos(latitude) * Math.cos(meridian), y: Math.cos(latitude) * Math.sin(meridian), z: Math.sin(latitude) };
    });
    context.globalAlpha = 0.26;
    context.strokeStyle = border;
    drawCurve(context, points, x, y, radius, yaw, elevation);
    context.stroke();
  }
  context.globalAlpha = 1;

  const axes: Array<{ name: SpinAxis; endpoint: Point3 }> = [
    { name: 'x', endpoint: { x: 1.12, y: 0, z: 0 } },
    { name: 'y', endpoint: { x: 0, y: 1.12, z: 0 } },
    { name: 'z', endpoint: { x: 0, y: 0, z: 1.12 } },
  ];
  context.lineWidth = 1.25;
  for (const item of axes) {
    const active = item.name === axis;
    const axisColor = active ? cyan : secondary;
    const end = project(item.endpoint, x, y, radius * 0.78, yaw, elevation);
    context.strokeStyle = axisColor;
    context.globalAlpha = active ? 1 : 0.62;
    context.lineWidth = active ? 2.5 : 1.1;
    context.shadowColor = axisColor;
    context.shadowBlur = active ? 10 : 2;
    context.beginPath(); context.moveTo(x, y); context.lineTo(end.x, end.y); context.stroke();
    context.shadowBlur = 0;
    context.globalAlpha = 1;
    context.lineWidth = 1.25;
    label(context, item.name.toUpperCase(), end.x + (item.name === 'y' ? -4 : 4), end.y - 3, axisColor);
  }

  const north = project({ x: 0, y: 0, z: 1 }, x, y, radius * 1.18, yaw, elevation);
  const south = project({ x: 0, y: 0, z: -1 }, x, y, radius * 1.18, yaw, elevation);
  const plusX = project({ x: 1, y: 0, z: 0 }, x, y, radius * 1.18, yaw, elevation);
  const minusX = project({ x: -1, y: 0, z: 0 }, x, y, radius * 1.18, yaw, elevation);
  context.font = `9px ${mono}`;
  label(context, '|0⟩ · |↑z⟩', north.x, north.y - 2, primary, 'center');
  label(context, '|1⟩ · |↓z⟩', south.x, south.y + 11, primary, 'center');
  const plusText = '|+x⟩';
  const minusText = '|−x⟩';
  const plusWidth = context.measureText(plusText).width;
  const minusWidth = context.measureText(minusText).width;
  const plusLeft = Math.min(plusX.x + 7, panelWidth - 3 - plusWidth);
  const minusRight = Math.max(minusX.x - 7, 3 + minusWidth);
  label(context, plusText, plusLeft, plusX.y + 3, primary);
  label(context, minusText, minusRight, minusX.y + 3, primary, 'right');

  const vectorForPhase = (phi: number) => ({
    x: Math.sin(state.theta) * Math.cos(phi),
    y: Math.sin(state.theta) * Math.sin(phi),
    z: Math.cos(state.theta),
  });
  const trailLength = Math.min(Math.abs(phaseTravel), Math.PI * 1.35);
  if (trailLength > 0.008) {
    const pieces = 34;
    for (let index = 0; index < pieces; index += 1) {
      const fraction = index / pieces;
      const from = vectorForPhase(state.phi - Math.sign(phaseTravel) * trailLength * (1 - fraction));
      const to = vectorForPhase(state.phi - Math.sign(phaseTravel) * trailLength * (1 - (index + 1) / pieces));
      const p1 = project(from, x, y, radius * 0.82, yaw, elevation);
      const p2 = project(to, x, y, radius * 0.82, yaw, elevation);
      context.strokeStyle = amber;
      context.globalAlpha = 0.04 + fraction * 0.56;
      context.lineWidth = 1.3;
      context.beginPath(); context.moveTo(p1.x, p1.y); context.lineTo(p2.x, p2.y); context.stroke();
    }
    context.globalAlpha = 1;
  }

  const vector = blochVector(state);
  const tip = project(vector, x, y, radius * 0.84, yaw, elevation);
  const pulse = 0.5 + 0.5 * Math.sin(now / 310);
  context.strokeStyle = amber;
  context.lineWidth = 2.8;
  context.shadowColor = amber;
  context.shadowBlur = 5 + pulse * 8;
  context.beginPath(); context.moveTo(x, y); context.lineTo(tip.x, tip.y); context.stroke();
  context.fillStyle = amber;
  context.beginPath(); context.arc(tip.x, tip.y, 3 + pulse * 1.8, 0, Math.PI * 2); context.fill();
  context.shadowBlur = 0;
  context.font = `600 10px ${mono}`;
  const psiText = '|ψ⟩';
  const psiWidth = context.measureText(psiText).width;
  let psiX = tip.x + 8;
  if (psiX + psiWidth > panelWidth - 2) psiX = Math.max(2, tip.x - 8 - psiWidth);
  label(context, psiText, psiX, tip.y - 7, primary);
  if (flash > 0) {
    context.globalAlpha = flash;
    context.strokeStyle = primary;
    context.lineWidth = 1.2;
    context.beginPath(); context.arc(tip.x, tip.y, 9 + (1 - flash) * 17, 0, Math.PI * 2); context.stroke();
    context.beginPath(); context.arc(tip.x, tip.y, 4 + (1 - flash) * 7, 0, Math.PI * 2); context.stroke();
    context.globalAlpha = 1;
  }
}

function drawProbabilityGauge(context: CanvasRenderingContext2D, x: number, y: number, width: number, title: string, value: number, fill: string, bg: string, primary: string, mono: string, compact = false) {
  const trackY = y + (compact ? 10 : 15);
  const trackHeight = compact ? 6 : 8;
  context.font = `${compact ? 9 : 10}px ${mono}`;
  label(context, title, x, y, primary);
  label(context, `${(value * 100).toFixed(1)}%`, x + width, y, fill, 'right');
  context.fillStyle = bg;
  context.fillRect(x, trackY, width, trackHeight);
  context.fillStyle = fill;
  context.fillRect(x, trackY, Math.max(value > 0 ? 1 : 0, width * value), trackHeight);
  context.strokeStyle = fill;
  context.lineWidth = 0.7;
  context.strokeRect(x, trackY, width, trackHeight);
}

function drawCollapseHistogram(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, axis: SpinAxis, events: readonly (1 | -1)[], counts: { total: number; plus: number }, cyan: string, amber: string, primary: string, secondary: string, border: string, mono: string, compact = false) {
  const narrow = width < 240;
  const header = compact || narrow ? `EVENTS · S_${axis.toUpperCase()}` : `COLLAPSE EVENTS · S_${axis.toUpperCase()}`;
  context.font = `${compact ? 8 : 9}px ${mono}`;
  label(context, header, x, y, primary);
  label(context, `+${counts.plus}   −${counts.total - counts.plus}`, x + width, y, secondary, 'right');
  const axisLabelWidth = compact ? 10 : 12;
  const plotX = x + axisLabelWidth;
  const plotWidth = Math.max(1, width - axisLabelWidth);
  const top = y + (compact ? 12 : 14);
  const plotHeight = Math.max(compact ? 10 : 12, height - (compact ? 26 : 34));
  const bins = Math.min(24, Math.max(1, events.length));
  const binWidth = plotWidth / bins;
  const groupSize = Math.ceil(events.length / bins);
  const samples = Array.from({ length: bins }, (_, index) => {
    const group = events.slice(index * groupSize, (index + 1) * groupSize);
    return { plus: group.filter((outcome) => outcome === 1).length, minus: group.filter((outcome) => outcome === -1).length, total: group.length };
  });
  const maxCount = Math.max(1, ...samples.map((sample) => sample.total));
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath(); context.moveTo(plotX, top + plotHeight); context.lineTo(plotX + plotWidth, top + plotHeight); context.stroke();
  samples.forEach((sample, index) => {
    if (!sample.total) return;
    const left = plotX + index * binWidth + 1;
    const usable = Math.max(0, plotHeight - 3);
    const barHeight = (sample.total / maxCount) * usable;
    const plusHeight = sample.total ? barHeight * sample.plus / sample.total : 0;
    const minusHeight = barHeight - plusHeight;
    context.fillStyle = amber;
    context.fillRect(left, top + plotHeight - minusHeight, Math.max(1, binWidth - 2), minusHeight);
    context.fillStyle = cyan;
    context.fillRect(left, top + plotHeight - barHeight, Math.max(1, binWidth - 2), plusHeight);
  });
  context.font = `600 ${compact ? 8 : 9}px ${mono}`;
  label(context, '+', x + 1, top + 8, cyan);
  label(context, '−', x + 1, top + plotHeight, amber);
  context.font = `${compact ? 7 : 8}px ${mono}`;
  label(context, `TRIAL COUNT →  N=${counts.total}`, plotX + plotWidth / 2, top + plotHeight + (compact ? 11 : 13), secondary, 'center');
  if (!events.length) {
    const emptyCopy = compact || narrow ? 'Trigger a measurement' : 'Trigger a measurement to build the event histogram';
    label(context, emptyCopy, plotX + plotWidth / 2, top + plotHeight / 2 + 3, secondary, 'center');
  }
}

/** Interactive Bloch state and exact Born probabilities in the selected measurement basis. */
export function drawQuantumStateAnalyzer(canvas: HTMLCanvasElement, state: SpinState, axis: SpinAxis, readouts: QuantumAnalyzerReadouts, camera: { yaw: number; elevation: number }, now = performance.now()): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height));
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  }
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  const styles = getComputedStyle(document.documentElement);
  const viewport = color(styles.getPropertyValue('--color-viewport'));
  const surface = color(styles.getPropertyValue('--color-surface-raised'));
  const border = color(styles.getPropertyValue('--color-border-instrument'));
  const primary = color(styles.getPropertyValue('--color-text'));
  const secondary = color(styles.getPropertyValue('--color-text-secondary'));
  const cyan = color(styles.getPropertyValue('--color-spin-plus'));
  const amber = color(styles.getPropertyValue('--color-spin-minus'));
  const mono = styles.getPropertyValue('--font-mono').trim();
  // Side-by-side keeps the sphere large enough to read on phone-width benches;
  // only genuinely tiny, tall canvases stack vertically.
  const stacked = width < 280 && height > width;
  const split = stacked ? height / 2 : width / 2;
  context.fillStyle = viewport;
  context.fillRect(0, 0, width, height);
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath();
  if (stacked) { context.moveTo(0, split); context.lineTo(width, split); }
  else { context.moveTo(split, 0); context.lineTo(split, height); }
  context.stroke();

  const panelWidth = stacked ? width : split;
  const panelHeight = stacked ? split : height;
  const leftX = stacked ? width / 2 : split / 2;
  const leftY = stacked ? panelHeight / 2 : height / 2;
  const sphereRadius = Math.max(28, Math.min(panelWidth * 0.34, panelHeight * 0.36));
  context.save();
  context.beginPath();
  context.rect(0, 0, stacked ? width : split, stacked ? split : height);
  context.clip();
  drawBloch(context, leftX, leftY, sphereRadius, state, axis, readouts.phaseTravel, readouts.measurementFlash, camera.yaw, camera.elevation, { cyan, amber, text: primary, secondary, border, mono }, now, stacked ? width : split);
  context.restore();

  const rightX = stacked ? 0 : split;
  const rightY = stacked ? split : 0;
  const rightWidth = panelWidth;
  const rightHeight = panelHeight;
  const compact = rightHeight < 230;
  const margin = Math.max(10, Math.min(22, rightWidth * 0.055));
  const gaugeWidth = Math.max(10, rightWidth - margin * 2);
  const gaugeX = rightX + margin;
  const gaugeTop = rightY + (compact ? 9 : stacked ? 14 : 22);
  const probabilities = spinProbabilities(state, axis);
  const basis = axis === 'z' ? ['|↑z⟩', '|↓z⟩'] : axis === 'x' ? ['|+x⟩', '|−x⟩'] : ['|+y⟩', '|−y⟩'];
  context.save();
  context.beginPath();
  context.rect(rightX, rightY, rightWidth, rightHeight);
  context.clip();
  drawProbabilityGauge(context, gaugeX, gaugeTop, gaugeWidth, `P(${basis[0]})`, probabilities.up, cyan, surface, primary, mono, compact);
  drawProbabilityGauge(context, gaugeX, gaugeTop + (compact ? 30 : stacked ? 36 : 47), gaugeWidth, `P(${basis[1]})`, probabilities.down, amber, surface, primary, mono, compact);
  context.font = `${compact ? 7 : 8}px ${mono}`;
  label(context, `${axis.toUpperCase()}-BASIS · EXACT BORN RULE`, gaugeX, gaugeTop + (compact ? 65 : stacked ? 71 : 93), secondary);
  const histogramY = gaugeTop + (compact ? 78 : stacked ? 86 : 116);
  const histogramHeight = compact
    ? Math.max(40, rightY + rightHeight - histogramY - 9)
    : Math.max(46, rightY + rightHeight - histogramY - 17);
  drawCollapseHistogram(context, gaugeX, histogramY, rightWidth - margin * 2, histogramHeight, axis, readouts.events, readouts.counts, cyan, amber, primary, secondary, border, mono, compact);
  context.restore();
}
