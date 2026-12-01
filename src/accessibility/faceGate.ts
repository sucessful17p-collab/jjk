import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

const IDS = [1, 33, 263, 61, 291, 199, 10, 152];
export function faceSignature(points: NormalizedLandmark[]): number[] | null {
  if (points.length < 264) return null;
  const p = IDS.map(id => points[id]);
  const eye = Math.hypot(p[1].x - p[2].x, p[1].y - p[2].y);
  if (!Number.isFinite(eye) || eye < 0.02) return null;
  const origin = p[0];
  return p.slice(1).flatMap(point => [(point.x - origin.x) / eye, (point.y - origin.y) / eye]);
}

export function faceSignaturesMatch(a: number[], b: number[], tolerance = 0.22): boolean {
  if (a.length !== b.length || !a.length || !a.every(Number.isFinite) || !b.every(Number.isFinite)) return false;
  const rms = Math.sqrt(a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0) / a.length);
  return rms <= tolerance;
}
