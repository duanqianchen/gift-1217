import type { Bounds } from './townMap';

export type OutdoorDecoration = {
  x: number;
  y: number;
  kind: 'pine' | 'lamp' | 'tree' | 'bench';
  height?: number;
};

export const outdoorDecorations: OutdoorDecoration[] = [
  { x: 576, y: 470, kind: 'tree', height: 103 },
  { x: 493, y: 445, kind: 'lamp' },
  { x: 660, y: 445, kind: 'lamp' },
  { x: 493, y: 502, kind: 'lamp' },
  { x: 660, y: 502, kind: 'lamp' },
  { x: 514, y: 556, kind: 'bench' },
  { x: 642, y: 556, kind: 'bench' },
  { x: 525, y: 677, kind: 'lamp' },
  { x: 627, y: 677, kind: 'lamp' },
  { x: 510, y: 286, kind: 'lamp' },
  { x: 641, y: 286, kind: 'lamp' },
  { x: 211, y: 254, kind: 'lamp' },
  { x: 929, y: 253, kind: 'lamp' },
  { x: 218, y: 714, kind: 'lamp' },
  { x: 929, y: 712, kind: 'lamp' },
  { x: 469, y: 663, kind: 'pine', height: 76 },
  { x: 691, y: 650, kind: 'pine', height: 79 },
  { x: 442, y: 637, kind: 'pine', height: 60 },
  { x: 718, y: 637, kind: 'pine', height: 55 },
  { x: 257, y: 150, kind: 'pine', height: 70 },
  { x: 879, y: 156, kind: 'pine', height: 71 },
  { x: 258, y: 611, kind: 'pine', height: 58 },
  { x: 886, y: 615, kind: 'pine', height: 55 },
  { x: 434, y: 341, kind: 'pine', height: 72 },
  { x: 714, y: 346, kind: 'pine', height: 74 },
  { x: 455, y: 368, kind: 'pine', height: 44 },
  { x: 692, y: 371, kind: 'pine', height: 43 },
  { x: 55, y: 305, kind: 'pine', height: 82 },
  { x: 75, y: 330, kind: 'pine', height: 57 },
  { x: 205, y: 533, kind: 'pine', height: 66 },
  { x: 87, y: 564, kind: 'pine', height: 74 },
  { x: 1056, y: 335, kind: 'pine', height: 72 },
  { x: 1100, y: 405, kind: 'pine', height: 82 },
  { x: 1059, y: 548, kind: 'pine', height: 66 },
  { x: 1101, y: 592, kind: 'pine', height: 73 },
  { x: 326, y: 390, kind: 'pine', height: 61 },
  { x: 839, y: 443, kind: 'pine', height: 68 },
  { x: 869, y: 473, kind: 'pine', height: 56 },
  { x: 322, y: 497, kind: 'pine', height: 66 },
];

export function footprint(x: number, y: number, gate = false): Bounds {
  const halfWidth = gate ? 66 : 62;
  const height = gate ? 90 : 71;
  return {
    x: x - halfWidth,
    y: y - height,
    width: halfWidth * 2,
    height: height + 1,
  };
}

export function decorFootprint({ x, y, kind }: OutdoorDecoration): Bounds {
  if (kind === 'tree') return { x: x - 20, y: y - 17, width: 40, height: 23 };
  if (kind === 'bench') return { x: x - 20, y: y - 12, width: 40, height: 13 };
  return { x: x - 5, y: y - 5, width: 11, height: 9 };
}

export const lakeBounds = { x: 81, y: 375, width: 157, height: 109 };

export const roomObstacles: Bounds[] = [
  { x: 48, y: 90, width: 89, height: 20 },
  { x: 343, y: 90, width: 89, height: 20 },
  { x: 62, y: 196, width: 68, height: 31 },
  { x: 350, y: 196, width: 68, height: 31 },
];
