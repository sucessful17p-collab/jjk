export interface Point2D { x: number; y: number }

/** Detect a deliberate closed circle in a short normalized pointer path. */
export function isClosedCirclePath(points: readonly Point2D[]): boolean {
  if (points.length < 12) return false;
  const start = points[0]!;
  const end = points[points.length - 1]!;
  const center = points.reduce((sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length }), { x: 0, y: 0 });
  const radii = points.map(point => Math.hypot(point.x - center.x, point.y - center.y));
  const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length;
  if (radius < 0.02 || radius > 0.16 || Math.hypot(start.x - end.x, start.y - end.y) > radius * 0.9) return false;
  const radialError = Math.sqrt(radii.reduce((sum, value) => sum + (value - radius) ** 2, 0) / radii.length) / radius;
  if (radialError > 0.48) return false;
  let rotation = 0;
  for (let index = 1; index < points.length; index++) {
    const previous = Math.atan2(points[index - 1]!.y - center.y, points[index - 1]!.x - center.x);
    const current = Math.atan2(points[index]!.y - center.y, points[index]!.x - center.x);
    let delta = current - previous;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    if (Math.abs(delta) > 1.35) return false;
    rotation += delta;
  }
  return Math.abs(rotation) >= Math.PI * 1.5;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Maps normalized nose movement around a neutral calibration point into the viewport. */
export function mapHeadPosition(point: Point2D, baseline: Point2D, width: number, height: number, gain = 3.5): Point2D {
  return {
    x: clamp((0.5 - (point.x - baseline.x) * gain) * width, 0, width),
    y: clamp((0.5 + (point.y - baseline.y) * gain) * height, 0, height),
  };
}

/** Maps the mirrored camera preview's normalized hand position to the screen. */
export function mapHandPosition(point: Point2D, width: number, height: number): Point2D {
  return {
    x: clamp((1 - point.x) * width, 0, width),
    y: clamp(point.y * height, 0, height),
  };
}

/** Pinch selection is a deliberate thumb/index gesture in normalized image space. */
export function isPinchGesture(thumbTip: Point2D, indexTip: Point2D, threshold = 0.055): boolean {
  return Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y) < threshold;
}

/** Scale-aware pinch gate with separate press/release ratios to prevent chatter. */
export function isPinchGestureWithHysteresis(
  thumbTip: Point2D,
  indexTip: Point2D,
  palmWidth: number,
  wasPinching: boolean,
  pressRatio = 0.42,
  releaseRatio = Math.min(0.82, pressRatio + 0.2),
): boolean {
  if (!Number.isFinite(palmWidth) || palmWidth < 0.025) return false;
  const ratio = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y) / palmWidth;
  return ratio < (wasPinching ? releaseRatio : pressRatio);
}

/** Converts an upward hand swipe into increasing document scroll, like touch scrolling. */
export function calculateHandScrollDelta(previousY: number, currentY: number, viewportHeight: number, sensitivity = 2.6): number {
  const raw = (previousY - currentY) * viewportHeight * sensitivity;
  // Bound a single frame's jump when tracking resumes after a dropped frame.
  return clamp(raw, -72, 72);
}

/** Scroll the nearest scrollable region under the hand, falling back to the page. */
export function scrollAtPoint(x: number, y: number, delta: number): void {
  if (typeof document === 'undefined' || !Number.isFinite(delta) || delta === 0) return;
  let node = document.elementFromPoint(x, y);
  while (node && node !== document.body && node !== document.documentElement) {
    if (node instanceof HTMLElement) {
      const style = window.getComputedStyle(node);
      const canScroll = /(auto|scroll|overlay)/.test(style.overflowY)
        && node.scrollHeight > node.clientHeight + 1;
      if (canScroll) {
        const before = node.scrollTop;
        node.scrollBy({ top: delta, behavior: 'auto' });
        if (node.scrollTop !== before) return;
      }
    }
    node = node.parentElement;
  }
  window.scrollBy({ top: delta, behavior: 'auto' });
}

/** Maps two-hand fingertip separation changes to a bounded app zoom step. */
export function adjustGestureZoom(currentScale: number, spanDelta: number, step = 5, minimum = 80, maximum = 150): number {
  return clamp(currentScale + (spanDelta > 0 ? step : -step), minimum, maximum);
}

/** Lightweight One Euro low-pass filter for jitter-resistant cursor motion. */
export class OneEuroFilter {
  private previousValue: number | null = null;
  private previousDerivative = 0;
  private previousTime: number | null = null;

  constructor(private readonly minCutoff = 1.2, private readonly beta = 0.025, private readonly derivativeCutoff = 1) {}

  private alpha(cutoff: number, deltaSeconds: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / deltaSeconds);
  }

  filter(value: number, timeMs: number): number {
    if (this.previousValue === null || this.previousTime === null) {
      this.previousValue = value;
      this.previousTime = timeMs;
      return value;
    }
    const deltaSeconds = Math.max((timeMs - this.previousTime) / 1000, 0.001);
    const derivative = (value - this.previousValue) / deltaSeconds;
    const derivativeAlpha = this.alpha(this.derivativeCutoff, deltaSeconds);
    const filteredDerivative = derivativeAlpha * derivative + (1 - derivativeAlpha) * this.previousDerivative;
    const cutoff = this.minCutoff + this.beta * Math.abs(filteredDerivative);
    const valueAlpha = this.alpha(cutoff, deltaSeconds);
    const filtered = valueAlpha * value + (1 - valueAlpha) * this.previousValue;
    this.previousValue = filtered;
    this.previousDerivative = filteredDerivative;
    this.previousTime = timeMs;
    return filtered;
  }

  reset(): void {
    this.previousValue = null;
    this.previousDerivative = 0;
    this.previousTime = null;
  }
}
