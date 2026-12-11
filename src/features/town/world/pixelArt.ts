type Point = readonly [number, number];

export function ink(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  ctx.fillStyle = color;
  ctx.fillRect(
    Math.round(x),
    Math.round(y),
    Math.round(width),
    Math.round(height),
  );
}

export function polygon(
  ctx: CanvasRenderingContext2D,
  color: string,
  points: readonly Point[],
) {
  const minimum = Math.floor(Math.min(...points.map((point) => point[1])));
  const maximum = Math.ceil(Math.max(...points.map((point) => point[1])));
  ctx.fillStyle = color;
  for (let y = minimum; y < maximum; y += 1) {
    const scan = y + 0.5;
    const edges: number[] = [];
    for (let i = 0; i < points.length; i += 1) {
      const [left, top] = points[i];
      const [right, bottom] = points[(i + 1) % points.length];
      if ((top <= scan && scan < bottom) || (bottom <= scan && scan < top)) {
        edges.push(left + ((scan - top) * (right - left)) / (bottom - top));
      }
    }
    edges.sort((first, second) => first - second);
    for (let index = 1; index < edges.length; index += 2) {
      const first = Math.round(edges[index - 1]);
      const last = Math.round(edges[index]);
      if (last > first) ctx.fillRect(first, y, last - first, 1);
    }
  }
}

export function ellipse(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
) {
  ctx.fillStyle = color;
  for (let row = -radiusY; row <= radiusY; row += 1) {
    const span = Math.round(radiusX * Math.sqrt(1 - (row / radiusY) ** 2));
    ctx.fillRect(x - span, y + row, span * 2 + 1, 1);
  }
}

export function shade(color: string, amount: number) {
  const value = Number.parseInt(color.slice(1), 16);
  const rgb = [value >> 16, (value >> 8) & 255, value & 255];
  const adjusted = rgb.map((part) => Math.max(0, Math.min(255, part + amount)));
  return `rgb(${adjusted.join(',')})`;
}

export function randomFrom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function snowDrift(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  polygon(ctx, '#a7bacc', [
    [x, y + height],
    [x + 7, y + 3],
    [x + width * 0.4, y],
    [x + width - 7, y + 3],
    [x + width, y + height],
  ]);
  polygon(ctx, '#e3e9eb', [
    [x, y + height - 2],
    [x + 7, y + 3],
    [x + width * 0.4, y],
    [x + width - 7, y + 3],
    [x + width - 2, y + height - 3],
  ]);
  ink(ctx, '#f3f4eb', x + width * 0.33, y + 1, width * 0.24, 1);
}

export function sparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color = '#ffe6a5',
  size = 4,
) {
  ink(ctx, color, x, y - size, 1, size * 2 + 1);
  ink(ctx, color, x - size, y, size * 2 + 1, 1);
  if (size > 2) ink(ctx, '#fff5d3', x - 1, y - 1, 3, 3);
}

export function drawGift(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color = '#996079',
) {
  ink(ctx, '#343444', x - 7, y - 10, 15, 12);
  ink(ctx, color, x - 6, y - 8, 13, 9);
  ink(ctx, '#c88688', x - 7, y - 10, 15, 3);
  ink(ctx, '#e2b376', x, y - 10, 2, 11);
  ink(ctx, '#ffe7a0', x - 3, y - 12, 3, 2);
  ink(ctx, '#ffe7a0', x + 2, y - 12, 3, 2);
}

const spriteColors = [
  ['#c37573', '#4c526e', '#382938'],
  ['#557a94', '#e8b974', '#533342'],
  ['#8d6a91', '#a6d3c5', '#423345'],
  ['#ac7756', '#ecd48f', '#684543'],
  ['#597f73', '#e4acb8', '#3d3542'],
  ['#825470', '#e6a373', '#453747'],
  ['#606c9c', '#b7c9e5', '#30364c'],
  ['#667f91', '#b9e1d9', '#6a514b'],
];

export const spriteWidth = 24;
export const spriteHeight = 32;

export function drawCharacterSheet(
  texture: CanvasRenderingContext2D,
  reference: string,
  palette?: string,
) {
  const isPlayer = reference === 'placeholder:player';
  const index = Math.max(0, Number.parseInt(reference.slice(-2), 10) - 1);
  const [baseCoat, scarf, hair] = isPlayer
    ? ['#356579', '#ffcb79', '#4d3c4b']
    : (spriteColors[index] ?? spriteColors[0]);
  const coat = palette && /^#[a-f0-9]{6}$/i.test(palette) ? palette : baseCoat;
  for (let direction = 0; direction < 4; direction += 1) {
    for (let step = 0; step < 4; step += 1) {
      texture.save();
      texture.translate(step * spriteWidth, direction * spriteHeight);
      drawCharacter(texture, direction, step, coat, scarf, hair, isPlayer);
      texture.restore();
    }
  }
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  direction: number,
  step: number,
  coat: string,
  scarf: string,
  hair: string,
  isPlayer: boolean,
) {
  const shadow = '#292c45';
  const back = direction === 3;
  const side = direction === 1 || direction === 2;
  const profile = direction === 1 ? -1 : direction === 2 ? 1 : 0;
  const gait = step === 1 ? 2 : step === 2 ? -2 : 0;
  const bob = gait ? -1 : 0;
  const skin = '#efbf9f';
  ink(ctx, shadow, 6 + profile, 25 + Math.max(0, gait), 5, 5);
  ink(ctx, shadow, 13 + profile, 25 + Math.max(0, -gait), 5, 5);
  ink(ctx, '#77647b', 6 + profile, 28 + Math.max(0, gait), 4, 1);
  ink(ctx, '#77647b', 13 + profile, 28 + Math.max(0, -gait), 4, 1);
  polygon(ctx, shadow, [
    [7, 15 + bob],
    [17, 15 + bob],
    [20 + profile, 20 + bob],
    [19 + profile, 26 + bob],
    [5 + profile, 26 + bob],
    [4 + profile, 21 + bob],
  ]);
  polygon(ctx, coat, [
    [8, 17 + bob],
    [16, 17 + bob],
    [19 + profile, 21 + bob],
    [18 + profile, 25 + bob],
    [6 + profile, 25 + bob],
    [5 + profile, 21 + bob],
  ]);
  ink(ctx, shade(coat, 25), 7 + profile, 20 + bob, 2, 4);
  ink(ctx, shade(coat, -23), 13 + profile, 19 + bob, 4, 6);
  if (!back) ink(ctx, '#efc88c', 12 + profile, 22 + bob, 1, 2);
  ink(ctx, scarf, 7 + profile, 16 + bob, 10, 2);
  ink(ctx, scarf, (back ? 15 : 9) + profile, 17 + bob, 2, 4);
  ink(ctx, '#f4cdab', profile < 0 ? 4 : 18, 23 + bob, 2, 2);

  polygon(ctx, shadow, [
    [7 + profile, 4 + bob],
    [16 + profile, 4 + bob],
    [19 + profile, 9 + bob],
    [18 + profile, 15 + bob],
    [15 + profile, 17 + bob],
    [8 + profile, 17 + bob],
    [5 + profile, 14 + bob],
    [5 + profile, 8 + bob],
  ]);
  ink(ctx, hair, 7 + profile, 6 + bob, 10, 9);
  if (!back) {
    ink(ctx, skin, 7 + profile, 10 + bob, 10 + (direction === 2 ? 1 : 0), 5);
    ink(ctx, '#eaaa96', 8 + profile, 14 + bob, 8, 1);
    if (step !== 3) {
      if (!side || direction === 1)
        ink(ctx, shadow, 9 + profile, 12 + bob, 1, 2);
      if (!side || direction === 2)
        ink(ctx, shadow, 14 + profile, 12 + bob, 1, 2);
    }
  }
  const hat = isPlayer ? '#a14659' : coat;
  polygon(ctx, hat, [
    [6 + profile, 10 + bob],
    [7 + profile, 5 + bob],
    [10 + profile, 3 + bob],
    [15 + profile, 3 + bob],
    [18 + profile, 8 + bob],
    [18 + profile, 10 + bob],
  ]);
  ink(ctx, scarf, 6 + profile, 8 + bob, 12, 2);
  if (isPlayer) {
    ink(ctx, '#fff1c7', 11 + profile, 1 + bob, 4, 3);
    ink(ctx, '#ffe5a6', 9 + profile, 9 + bob, 6, 1);
  } else {
    ink(ctx, shade(coat, 28), 9 + profile, 4 + bob, 4, 2);
  }
}
