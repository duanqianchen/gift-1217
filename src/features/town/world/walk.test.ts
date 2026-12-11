import { describe, expect, it } from 'vitest';
import { moveAlong, walkable } from './walk';

const ground = {
  bounds: { x: 0, y: 0, width: 200, height: 150 },
  obstacles: [{ x: 70, y: 60, width: 50, height: 30 }],
};

describe('town player collision', () => {
  it('stops a large movement at a solid obstacle', () => {
    const point = moveAlong(ground, { x: 25, y: 70 }, { x: 130, y: 0 });
    expect(point.x).toBeGreaterThan(55);
    expect(point.x).toBeLessThan(66);
    expect(point.y).toBe(70);
  });

  it('continues moving along the side of a barrier', () => {
    const point = moveAlong(ground, { x: 60, y: 62 }, { x: 10, y: 20 });
    expect(point.x).toBeLessThan(66);
    expect(point.y).toBeCloseTo(82);
  });

  it('does not allow walking past the scene boundary', () => {
    const point = moveAlong(ground, { x: 15, y: 80 }, { x: -100, y: 0 });
    expect(point.x).toBeGreaterThanOrEqual(6);
    expect(walkable(ground, { x: 1, y: 25 })).toBe(false);
    expect(walkable(ground, { x: Number.NaN, y: 25 })).toBe(false);
  });
});
