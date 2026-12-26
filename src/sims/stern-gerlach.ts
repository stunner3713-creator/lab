import { blochVector, spinProbabilities, type SpinAxis, type SpinState } from '../physics/quantum-spin';

export interface DetectorCounts {
  total: number;
  plus: number;
}

function color(value: string): string {
  return value.trim();
}

function text(context: CanvasRenderingContext2D, value: string, x: number, y: number, fill: string, align: CanvasTextAlign = 'left') {
  context.fillStyle = fill;
  context.textAlign = align;
  context.fillText(value, x, y);
}

function drawMagnet(context: CanvasRenderingContext2D, x: number, y: number, axis: SpinAxis, scale: number, fill: string, border: string, detail: string, mono: string) {
  const half = scale * 0.18;
  const gap = scale * 0.055;
  const length = scale * 0.25;
  context.fillStyle = fill;
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x - length, y - half);
  context.lineTo(x + length, y - half * 0.62);
  context.lineTo(x + length, y - gap);
  context.lineTo(x - length, y - gap * 1.4);
  context.closePath();
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(x - length, y + half);
  context.lineTo(x + length, y + half * 0.62);
  context.lineTo(x + length, y + gap);
  context.lineTo(x - length, y + gap * 1.4);
  context.closePath();
  context.fill();
  context.stroke();
  text(context, `∂B${axis}/∂${axis} ≠ 0`, x, y - half - 7, detail, 'center');
  context.font = `600 ${Math.max(8, scale * 0.037)}px ${mono}`;
  text(context, `B${axis.toUpperCase()}`, x, y + 3, detail, 'center');
}

function drawDetector(context: CanvasRenderingContext2D, x: number, y: number, channel: '+' | '−', count: number, fill: string, textColor: string, border: string, scale: number, mono: string) {
  const width = scale * 0.12;
  const height = scale * 0.2;
  context.fillStyle = border;
  context.strokeStyle = fill;
  context.lineWidth = 1.4;
  context.beginPath();
  context.roundRect(x, y - height / 2, width, height, 2);
  context.fill();
  context.stroke();
  context.fillStyle = fill;
  for (let index = 0; index < Math.min(count, 8); index += 1) {
    const dotX = x + width * (0.25 + (index % 3) * 0.25);
    const dotY = y - height * 0.28 + Math.floor(index / 3) * height * 0.22;
    context.globalAlpha = 0.9;
    context.beginPath();
    context.arc(dotX, dotY, 1.5, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
  context.font = `600 ${Math.max(8, scale * 0.045)}px ${mono}`;
  text(context, `${channel}ℏ/2`, x + width / 2, y + height / 2 + 12, textColor, 'center');
  context.font = `${Math.max(7, scale * 0.035)}px ${mono}`;
  text(context, String(count), x + width / 2, y + height / 2 + 22, textColor, 'center');
}

function drawSource(context: CanvasRenderingContext2D, x: number, y: number, textColor: string, border: string, mono: string, count: number, scale: number) {
  const width = scale * 0.15;
  const height = scale * 0.18;
  context.fillStyle = border;
  context.strokeStyle = textColor;
  context.lineWidth = 1;
  context.fillRect(x, y - height / 2, width, height);
  context.strokeRect(x, y - height / 2, width, height);
  context.font = `600 ${Math.max(8, scale * 0.04)}px ${mono}`;
  text(context, 'Ag', x + width / 2, y + 3, textColor, 'center');
  context.font = `${Math.max(7, scale * 0.032)}px ${mono}`;
  text(context, `SOURCE · N=${count}`, x + width / 2, y + height / 2 + 12, textColor, 'center');
  for (let index = 0; index < Math.min(count, 4); index += 1) {
    context.fillStyle = textColor;
    context.globalAlpha = 0.72;
    context.beginPath();
    context.arc(x + width + scale * (0.045 + index * 0.045), y, 1.8, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

/** Crisp Stern–Gerlach beamline and spin-state instrument renderer. */
export function drawSternGerlach(canvas: HTMLCanvasElement, state: SpinState, axis: SpinAxis, counts: DetectorCounts, sequenceMode: boolean, emitted: number): void {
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
  const viewport = color(tokens.getPropertyValue('--color-viewport'));
  const surface = color(tokens.getPropertyValue('--color-surface-raised'));
  const border = color(tokens.getPropertyValue('--color-border-strong'));
  const primary = color(tokens.getPropertyValue('--color-text'));
  const secondary = color(tokens.getPropertyValue('--color-text-secondary'));
  const plusColor = color(tokens.getPropertyValue('--color-spin-plus'));
  const minusColor = color(tokens.getPropertyValue('--color-spin-minus'));
  const gold = color(tokens.getPropertyValue('--color-accent'));
  const mono = tokens.getPropertyValue('--font-mono').trim();
  const split = width / 2;
  context.fillStyle = viewport;
  context.fillRect(0, 0, width, height);
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(split, 0);
  context.lineTo(split, height);
  context.stroke();

  const leftX = split / 2;
  const centerY = height / 2;
  const radius = Math.max(22, Math.min(split * 0.38, height * 0.39));
  context.strokeStyle = border;
  context.lineWidth = 1;
  context.beginPath();
  context.arc(leftX, centerY, radius, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.ellipse(leftX, centerY, radius, radius * 0.31, 0, 0, Math.PI * 2);
  context.stroke();
  for (const factor of [0.42, 0.72]) {
    context.beginPath();
    context.ellipse(leftX, centerY, radius * factor, radius, 0, 0, Math.PI * 2);
    context.stroke();
  }
  context.beginPath();
  context.moveTo(leftX - radius, centerY);
  context.lineTo(leftX + radius, centerY);
  context.moveTo(leftX, centerY - radius);
  context.lineTo(leftX, centerY + radius);
  context.stroke();
  const p = spinProbabilities(state, axis);
  const vector = blochVector(state);
  const vectorX = leftX + radius * 0.86 * vector.x;
  const vectorY = centerY - radius * 0.86 * vector.z;
  context.strokeStyle = gold;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(leftX, centerY);
  context.lineTo(vectorX, vectorY);
  context.stroke();
  context.fillStyle = gold;
  context.beginPath();
  context.arc(vectorX, vectorY, 5, 0, Math.PI * 2);
  context.fill();
  context.font = `11px ${mono}`;
  text(context, 'x', leftX + radius + 9, centerY + 4, secondary, 'center');
  text(context, 'z', leftX + 3, centerY - radius - 5, secondary, 'center');
  text(context, 'y', leftX - radius - 9, centerY + 4, secondary, 'center');
  context.font = `12px ${mono}`;
  text(context, '|ψ⟩', vectorX + 12, vectorY - 8, primary);

  const rightX = split;
  const rightWidth = width - split;
  const beamScale = Math.min(rightWidth, height);
  const sourceX = rightX + rightWidth * 0.045;
  const sourceY = centerY;
  drawSource(context, sourceX, sourceY, primary, surface, mono, emitted, beamScale);

  if (!sequenceMode) {
    const magnetX = rightX + rightWidth * 0.48;
    const detectorX = rightX + rightWidth * 0.83;
    const deflection = Math.min(height * 0.23, rightWidth * 0.16);
    const inputStart = sourceX + beamScale * 0.15;
    context.strokeStyle = primary;
    context.globalAlpha = 0.5;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(inputStart, centerY);
    context.lineTo(magnetX - beamScale * 0.25, centerY);
    context.stroke();
    context.globalAlpha = 1;
    drawMagnet(context, magnetX, centerY, axis, beamScale, surface, border, secondary, mono);
    const drawBranch = (probability: number, y: number, branchColor: string) => {
      if (probability <= 0) return;
      context.strokeStyle = branchColor;
      context.lineWidth = 3;
      context.globalAlpha = probability;
      context.beginPath();
      context.moveTo(magnetX + beamScale * 0.25, centerY);
      context.lineTo(detectorX - 2, y);
      context.stroke();
      context.globalAlpha = 1;
    };
    drawBranch(p.up, centerY - deflection, plusColor);
    drawBranch(p.down, centerY + deflection, minusColor);
    drawDetector(context, detectorX, centerY - deflection, '+', counts.plus, plusColor, primary, border, beamScale, mono);
    drawDetector(context, detectorX, centerY + deflection, '−', counts.total - counts.plus, minusColor, primary, border, beamScale, mono);
    context.font = `9px ${mono}`;
    text(context, `P(+${axis})=${p.up.toFixed(3)}`, rightX + rightWidth * 0.54, centerY - deflection - 8, plusColor, 'center');
    text(context, `P(−${axis})=${p.down.toFixed(3)}`, rightX + rightWidth * 0.54, centerY + deflection + 19, minusColor, 'center');
    text(context, `∇B${axis.toUpperCase()} · TWO SPIN CHANNELS`, rightX + rightWidth / 2, height - 8, secondary, 'center');
    return;
  }

  const stage1X = rightX + rightWidth * 0.30;
  const stage2X = rightX + rightWidth * 0.51;
  const stage3X = rightX + rightWidth * 0.72;
  const detectorX = rightX + rightWidth * 0.89;
  const dy = Math.min(height * 0.22, rightWidth * 0.14);
  const inputStart = sourceX + beamScale * 0.15;
  context.strokeStyle = primary;
  context.lineWidth = 1.4;
  context.globalAlpha = 0.55;
  context.beginPath();
  context.moveTo(inputStart, centerY);
  context.lineTo(stage1X - beamScale * 0.25, centerY);
  context.stroke();
  context.globalAlpha = 1;

  const stageMagnetScale = beamScale * 0.42;
  const stageOffset = stageMagnetScale * 0.3;
  drawMagnet(context, stage1X, centerY, 'z', stageMagnetScale, surface, border, secondary, mono);
  const transmitted = spinProbabilities(state, 'z').up;
  const blockedY = centerY + dy * 0.55;
  context.strokeStyle = minusColor;
  context.globalAlpha = 1 - transmitted;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(stage1X + stageOffset, centerY);
  context.lineTo(stage1X + rightWidth * 0.13, blockedY);
  context.stroke();
  context.globalAlpha = 1;
  context.fillStyle = surface;
  context.strokeStyle = border;
  context.fillRect(stage1X + rightWidth * 0.11, blockedY - 7, rightWidth * 0.09, 14);
  context.strokeRect(stage1X + rightWidth * 0.11, blockedY - 7, rightWidth * 0.09, 14);
  context.font = `8px ${mono}`;
  text(context, '−Z BLOCKED', stage1X + rightWidth * 0.15, blockedY + 17, secondary, 'center');
  context.strokeStyle = plusColor;
  context.globalAlpha = transmitted;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(stage1X + stageOffset, centerY);
  context.lineTo(stage2X - stageOffset, centerY);
  context.stroke();
  context.globalAlpha = 1;

  drawMagnet(context, stage2X, centerY, 'x', stageMagnetScale, surface, border, secondary, mono);
  const xPlusY = centerY - dy * 0.52;
  const xMinusY = centerY + dy * 0.52;
  const stage2Exit = stage2X + stageOffset;
  const stage3Entry = stage3X - stageOffset;
  const stage2Probability = transmitted / 2;
  for (const branch of [{ y: xPlusY, color: plusColor }, { y: xMinusY, color: minusColor }]) {
    context.strokeStyle = branch.color;
    context.globalAlpha = stage2Probability;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(stage2Exit, centerY);
    context.lineTo(stage3Entry, branch.y);
    context.stroke();
  }
  context.globalAlpha = 1;
  drawMagnet(context, stage3X, centerY, 'z', stageMagnetScale, surface, border, secondary, mono);
  const finalProbability = transmitted / 4;
  for (const branch of [{ inputY: xPlusY, color: plusColor }, { inputY: xMinusY, color: minusColor }]) {
    for (const output of [{ y: centerY - dy, color: plusColor }, { y: centerY + dy, color: minusColor }]) {
      context.strokeStyle = output.color;
      context.globalAlpha = finalProbability;
      context.lineWidth = 2.2;
      context.beginPath();
      context.moveTo(stage3X + stageOffset, branch.inputY);
      context.lineTo(detectorX - 1, output.y);
      context.stroke();
    }
  }
  context.globalAlpha = 1;
  drawDetector(context, detectorX, centerY - dy, '+', counts.plus, plusColor, primary, border, beamScale * 0.8, mono);
  drawDetector(context, detectorX, centerY + dy, '−', counts.total - counts.plus, minusColor, primary, border, beamScale * 0.8, mono);
  context.font = `600 8px ${mono}`;
  text(context, '1 · Z FILTER +', stage1X, 15, primary, 'center');
  text(context, '2 · X SPLIT 50/50', stage2X, 15, primary, 'center');
  text(context, '3 · Z ANALYZER', stage3X, 15, primary, 'center');
  context.font = `8px ${mono}`;
  text(context, `P(+z)=${transmitted.toFixed(3)} · FINAL CONDITIONAL P(±z)=0.500`, rightX + rightWidth / 2, height - 8, secondary, 'center');
}
