import type { Bounds } from './townMap';

export interface Point {
  x: number;
  y: number;
}

export interface Playfield {
  bounds: Bounds;
  obstacles: Bounds[];
}

const halfWidth = 6;
const halfHeight = 4;

export function walkable({ bounds, obstacles }: Playfield, { x, y }: Point) {
  return (
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x - halfWidth >= bounds.x &&
    x + halfWidth <= bounds.x + bounds.width &&
    y - halfHeight >= bounds.y &&
    y + halfHeight <= bounds.y + bounds.height &&
    !obstacles.some(
      (item) =>
        x + halfWidth > item.x &&
        x - halfWidth < item.x + item.width &&
        y + halfHeight > item.y &&
        y - halfHeight < item.y + item.height,
    )
  );
}

export function moveAlong(ground: Playfield, from: Point, delta: Point): Point {
  const increments = Math.max(
    1,
    Math.ceil(Math.max(Math.abs(delta.x), Math.abs(delta.y)) / 3),
  );
  const stepX = delta.x / increments;
  const stepY = delta.y / increments;
  let { x, y } = from;
  for (let step = 0; step < increments; step += 1) {
    if (walkable(ground, { x: x + stepX, y })) x += stepX;
    if (walkable(ground, { x, y: y + stepY })) y += stepY;
  }
  return { x, y };
}
