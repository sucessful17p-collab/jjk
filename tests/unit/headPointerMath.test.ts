import { describe, expect, it } from 'vitest';
import { isPinchGesture, mapHandPosition, mapHeadPosition, OneEuroFilter } from '../../src/accessibility/headPointerMath';

describe('local head-pointer geometry', () => {
  it('maps mirrored hand movement into the viewport and clamps its edges', () => {
    expect(mapHandPosition({ x: 0.25, y: 0.75 }, 1200, 800)).toEqual({ x: 900, y: 600 });
    expect(mapHandPosition({ x: 1.2, y: -0.2 }, 1200, 800)).toEqual({ x: 0, y: 0 });
  });

  it('recognizes a thumb/index pinch but not an open-hand spread', () => {
    expect(isPinchGesture({ x: 0.4, y: 0.4 }, { x: 0.42, y: 0.43 })).toBe(true);
    expect(isPinchGesture({ x: 0.3, y: 0.4 }, { x: 0.5, y: 0.4 })).toBe(false);
  });

  it('keeps the neutral calibration point at the center of the viewport', () => {
    expect(mapHeadPosition({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, 1200, 800)).toEqual({ x: 600, y: 400 });
  });

  it('maps head movement into the viewport and clamps its edges', () => {
    const baseline = { x: 0.5, y: 0.5 };
    const mapped = mapHeadPosition({ x: 0.6, y: 0.6 }, baseline, 1000, 800);
    expect(mapped.x).toBeCloseTo(150);
    expect(mapped.y).toBeCloseTo(680);
    expect(mapHeadPosition({ x: 1, y: 1 }, baseline, 1000, 800)).toEqual({ x: 0, y: 800 });
  });

  it('smooths small jitter while still following deliberate movement', () => {
    const filter = new OneEuroFilter();
    expect(filter.filter(100, 1000)).toBe(100);
    const smoothed = filter.filter(120, 1050);
    expect(smoothed).toBeGreaterThan(100);
    expect(smoothed).toBeLessThan(120);
    filter.reset();
    expect(filter.filter(42, 1100)).toBe(42);
  });
});
