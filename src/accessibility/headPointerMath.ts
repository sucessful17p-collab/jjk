export interface Point2D { x: number; y: number }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Maps normalized nose movement around a neutral calibration point into the viewport. */
export function mapHeadPosition(point: Point2D, baseline: Point2D, width: number, height: number, gain = 3.5): Point2D {
  return {
    x: clamp((0.5 - (point.x - baseline.x) * gain) * width, 0, width),
    y: clamp((0.5 + (point.y - baseline.y) * gain) * height, 0, height),
  };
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
