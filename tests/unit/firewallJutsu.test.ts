import { describe, expect, it } from 'vitest';
import { classifyFirewallPose } from '../../src/ui/components/FirewallJutsu';

function makeHand(wristX: number, indexX: number, curled = false) {
  const points = Array.from({ length: 21 }, () => ({ x: wristX, y: 0.5, z: 0 }));
  points[0] = { x: wristX, y: 0.72, z: 0 };
  points[6] = { x: indexX, y: 0.24, z: 0 };
  points[8] = { x: indexX, y: 0.12, z: 0 };
  for (const [pip, tip, xOffset] of [[10, 12, 0.015], [14, 16, 0.03], [18, 20, 0.045]]) {
    points[pip] = { x: wristX + xOffset, y: 0.24, z: 0 };
    points[tip] = { x: wristX + xOffset, y: curled ? 0.3 : 0.12, z: 0 };
  }
  return points;
}

describe('Firewall Jutsu local pose classification', () => {
  it('recognizes two close open hands as Namaste', () => {
    expect(classifyFirewallPose([makeHand(0.4, 0.49), makeHand(0.6, 0.51)])).toBe('namaste');
  });

  it('recognizes two index fingers raised with other fingers curled', () => {
    expect(classifyFirewallPose([makeHand(0.4, 0.49, true), makeHand(0.6, 0.51, true)])).toBe('two-fingers');
  });

  it('ignores a single hand or hands whose index fingers are far apart', () => {
    expect(classifyFirewallPose([makeHand(0.4, 0.49)])).toBeNull();
    expect(classifyFirewallPose([makeHand(0.2, 0.25), makeHand(0.8, 0.75)])).toBeNull();
  });
});
