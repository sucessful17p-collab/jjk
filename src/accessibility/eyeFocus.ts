export interface FacePoint { x: number; y: number }

const LEFT_EYE = [33, 160, 158, 133, 153, 144] as const;
const RIGHT_EYE = [362, 385, 387, 263, 373, 380] as const;

function distance(a: FacePoint, b: FacePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Eye aspect ratio from six MediaPipe face landmarks; returns null for missing/degenerate faces. */
export function eyeAspectRatio(points: readonly FacePoint[], indices: readonly [number, number, number, number, number, number]): number | null {
  const [outer, upperA, upperB, inner, lowerA, lowerB] = indices.map(index => points[index]);
  if (!outer || !upperA || !upperB || !inner || !lowerA || !lowerB) return null;
  const width = distance(outer, inner);
  if (!Number.isFinite(width) || width < 1e-6) return null;
  return (distance(upperA, lowerB) + distance(upperB, lowerA)) / (2 * width);
}

/** True only when both eyes are simultaneously below the closed-eye threshold. */
export function areBothEyesClosed(points: readonly FacePoint[], threshold = 0.18): boolean {
  if (!Number.isFinite(threshold) || threshold <= 0) return false;
  const left = eyeAspectRatio(points, LEFT_EYE);
  const right = eyeAspectRatio(points, RIGHT_EYE);
  return left !== null && right !== null && left < threshold && right < threshold;
}
