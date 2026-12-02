import { describe, expect, it } from 'vitest';
import { areBothEyesClosed, eyeAspectRatio } from '../../src/accessibility/eyeFocus';

function faceWithEyeGap(gap: number): { x: number; y: number }[] {
  const points = Array.from({ length: 478 }, () => ({ x: 0, y: 0 }));
  for (const [outer, upperA, upperB, inner, lowerA, lowerB, x] of [
    [33, 160, 158, 133, 153, 144, 0],
    [362, 385, 387, 263, 373, 380, 20],
  ]) {
    points[outer] = { x, y: 0 };
    points[inner] = { x: x + 10, y: 0 };
    points[upperA] = { x: x + 3, y: -gap / 2 };
    points[lowerB] = { x: x + 3, y: gap / 2 };
    points[upperB] = { x: x + 7, y: -gap / 2 };
    points[lowerA] = { x: x + 7, y: gap / 2 };
  }
  return points;
}

describe('local eye focus signal', () => {
  it('identifies both eyes closed and rejects open eyes', () => {
    expect(areBothEyesClosed(faceWithEyeGap(0.5))).toBe(true);
    expect(areBothEyesClosed(faceWithEyeGap(2))).toBe(false);
  });

  it('does not claim closed eyes when landmarks are missing or degenerate', () => {
    expect(areBothEyesClosed([])).toBe(false);
    const points = faceWithEyeGap(0.5);
    points[133] = points[33];
    expect(eyeAspectRatio(points, [33, 160, 158, 133, 153, 144])).toBeNull();
  });
});
