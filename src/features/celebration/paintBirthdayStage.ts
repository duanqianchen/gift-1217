export interface BirthdayStageFrame {
  candles: number;
  glow: number;
  sparks: number;
}

const stageWidth = 940;
const stageHeight = 680;
const center = stageWidth / 2;
const candlePositions = [
  { x: 363, y: 316, height: 73, color: '#df9e9c' },
  { x: 429, y: 300, height: 91, color: '#f6deb1' },
  { x: 507, y: 301, height: 82, color: '#b1d0cb' },
  { x: 575, y: 317, height: 66, color: '#e3b489' },
  { x: 327, y: 338, height: 58, color: '#ecd4b4' },
  { x: 410, y: 345, height: 72, color: '#d29dba' },
  { x: 492, y: 352, height: 67, color: '#f1c18d' },
  { x: 585, y: 341, height: 78, color: '#c8d6a8' },
] as const;

function ellipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string | CanvasGradient,
) {
  ctx.beginPath();
  ctx.ellipse(x, y, width / 2, height / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function sparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string,
) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + size * 0.18, y - size * 0.19, x + size * 0.7, y);
  ctx.quadraticCurveTo(x + size * 0.18, y + size * 0.19, x, y + size);
  ctx.quadraticCurveTo(x - size * 0.18, y + size * 0.19, x - size * 0.7, y);
  ctx.quadraticCurveTo(x - size * 0.18, y - size * 0.19, x, y - size);
  ctx.fillStyle = fill;
  ctx.fill();
}

function seededStars(count: number) {
  let seed = 1217;
  function next() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  return Array.from({ length: count }, () => ({
    x: next() * stageWidth,
    y: next() * 545,
    opacity: next() * 0.5 + 0.1,
    size: next() * 2.2 + 0.65,
  }));
}

const stars = seededStars(188);

function winterTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  snow: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(x - size * 0.034, y - size * 0.36, size * 0.068, size * 0.39);
  for (let layer = 4; layer >= 0; layer--) {
    const top = y - size + layer * size * 0.14;
    const span = size * (0.076 + layer * 0.036);
    const bottom = top + size * 0.35;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.quadraticCurveTo(
      x - span * 0.6,
      bottom - size * 0.08,
      x - span,
      bottom,
    );
    ctx.quadraticCurveTo(x, bottom + size * 0.07, x + span, bottom);
    ctx.quadraticCurveTo(x + span * 0.59, bottom - size * 0.09, x, top);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, top + size * 0.02);
    ctx.quadraticCurveTo(
      x - span * 0.47,
      bottom - size * 0.1,
      x - span * 0.83,
      bottom - size * 0.016,
    );
    ctx.quadraticCurveTo(
      x - span * 0.32,
      bottom - size * 0.06,
      x + span * 0.2,
      bottom - size * 0.06,
    );
    ctx.lineTo(x + span * 0.52, bottom - size * 0.084);
    ctx.quadraticCurveTo(
      x + span * 0.22,
      bottom - size * 0.21,
      x,
      top + size * 0.02,
    );
    ctx.fillStyle = snow;
    ctx.fill();
  }
}

function sky(ctx: CanvasRenderingContext2D, glow: number) {
  const skyLight = ctx.createRadialGradient(center, 373, 10, center, 373, 584);
  skyLight.addColorStop(0, '#425471');
  skyLight.addColorStop(0.44, '#243857');
  skyLight.addColorStop(1, '#100f27');
  ctx.fillStyle = skyLight;
  ctx.fillRect(0, 0, stageWidth, stageHeight);

  if (glow > 0) {
    const halo = ctx.createRadialGradient(center, 312, 9, center, 312, 306);
    halo.addColorStop(0, `rgba(237, 174, 136, ${0.31 * glow})`);
    halo.addColorStop(0.55, `rgba(243, 147, 134, ${0.12 * glow})`);
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, stageWidth, stageHeight);
  }

  ctx.save();
  for (const star of stars) {
    ctx.globalAlpha = star.opacity;
    ellipse(ctx, star.x, star.y, star.size, star.size, '#edf3fb');
  }
  ctx.restore();

  for (const [x, y, size] of [
    [133, 115, 11],
    [251, 160, 8],
    [304, 87, 15],
    [470, 113, 13],
    [637, 95, 11],
    [736, 147, 19],
    [808, 104, 6],
    [810, 265, 8],
  ]) {
    const starGlow = ctx.createRadialGradient(x, y, 0, x, y, size * 3.2);
    starGlow.addColorStop(0, '#f5bf8478');
    starGlow.addColorStop(1, 'transparent');
    ellipse(ctx, x, y, size * 6.4, size * 6.4, starGlow);
    sparkle(ctx, x, y, size, '#ffe2aa');
  }

  ctx.lineWidth = 1;
  ctx.strokeStyle = '#c8d8eb3b';
  ctx.beginPath();
  ctx.moveTo(58, 0);
  ctx.quadraticCurveTo(95, 64, 133, 115);
  ctx.moveTo(166, 0);
  ctx.quadraticCurveTo(220, 63, 304, 87);
  ctx.moveTo(799, 0);
  ctx.quadraticCurveTo(775, 84, 736, 147);
  ctx.moveTo(865, 0);
  ctx.quadraticCurveTo(847, 63, 808, 104);
  ctx.stroke();
}

function stageFloor(ctx: CanvasRenderingContext2D) {
  const distantTrees = [
    [46, 568, 224],
    [143, 542, 158],
    [213, 544, 87],
    [747, 552, 132],
    [811, 545, 179],
    [912, 572, 242],
  ] as const;
  for (const [x, y, size] of distantTrees) {
    winterTree(ctx, x, y, size, '#121d37', '#314460');
  }
  const foregroundTrees = [
    [14, 605, 248],
    [126, 600, 165],
    [837, 611, 179],
    [934, 606, 241],
  ] as const;
  for (const [x, y, size] of foregroundTrees) {
    winterTree(ctx, x, y, size, '#0e172b', '#536781');
  }

  const snow = ctx.createLinearGradient(0, 532, 0, stageHeight);
  snow.addColorStop(0, '#758aa7');
  snow.addColorStop(0.23, '#556b8b');
  snow.addColorStop(1, '#263953');
  ctx.beginPath();
  ctx.moveTo(0, 565);
  ctx.quadraticCurveTo(185, 529, 351, 548);
  ctx.quadraticCurveTo(591, 519, 940, 566);
  ctx.lineTo(940, stageHeight);
  ctx.lineTo(0, stageHeight);
  ctx.closePath();
  ctx.fillStyle = snow;
  ctx.fill();

  const reflected = ctx.createRadialGradient(470, 574, 21, 470, 574, 422);
  reflected.addColorStop(0, '#e3cba889');
  reflected.addColorStop(0.53, '#b8c9e534');
  reflected.addColorStop(1, 'transparent');
  ellipse(ctx, 470, 594, 830, 141, reflected);

  for (const [x, y, width, height] of [
    [120, 599, 95, 8],
    [787, 594, 155, 7],
    [288, 650, 81, 5],
    [691, 637, 106, 4],
    [55, 663, 91, 4],
    [155, 632, 49, 5],
  ]) {
    ellipse(ctx, x, y, width, height, '#c1d4ee2d');
  }
}

function rim(
  ctx: CanvasRenderingContext2D,
  y: number,
  radius: number,
  rise: number,
  thickness: number,
  top: string | CanvasGradient,
  side: string | CanvasGradient,
) {
  const left = center - radius;
  const right = center + radius;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.bezierCurveTo(left, y + rise, right, y + rise, right, y);
  ctx.lineTo(right, y + thickness);
  ctx.bezierCurveTo(
    right,
    y + thickness + rise,
    left,
    y + thickness + rise,
    left,
    y + thickness,
  );
  ctx.closePath();
  ctx.fillStyle = side;
  ctx.fill();
  ellipse(ctx, center, y, radius * 2, rise * 1.47, top);
}

function stand(ctx: CanvasRenderingContext2D) {
  const shadow = ctx.createRadialGradient(center, 593, 0, center, 593, 280);
  shadow.addColorStop(0, '#0e152bba');
  shadow.addColorStop(1, 'transparent');
  ellipse(ctx, center, 595, 560, 85, shadow);

  const metal = ctx.createLinearGradient(287, 0, 653, 0);
  metal.addColorStop(0, '#524053');
  metal.addColorStop(0.28, '#dda87f');
  metal.addColorStop(0.51, '#ffdfa3');
  metal.addColorStop(0.74, '#a97769');
  metal.addColorStop(1, '#473e57');
  rim(ctx, 591, 145, 17, 9, '#c58f7a', metal);

  const stem = ctx.createLinearGradient(407, 0, 532, 0);
  stem.addColorStop(0, '#544356');
  stem.addColorStop(0.45, '#e9bb93');
  stem.addColorStop(1, '#62475c');
  ctx.beginPath();
  ctx.moveTo(center - 78, 520);
  ctx.bezierCurveTo(center - 39, 543, center - 36, 576, center - 92, 587);
  ctx.quadraticCurveTo(center, 609, center + 92, 587);
  ctx.bezierCurveTo(center + 34, 572, center + 39, 543, center + 78, 520);
  ctx.closePath();
  ctx.fillStyle = stem;
  ctx.fill();
  rim(ctx, 532, 246, 31, 9, '#c2a1a2', '#5b4964');
  rim(ctx, 519, 253, 36, 11, '#edefe9', metal);
  rim(ctx, 508, 245, 35, 9, '#b7c8d9', '#817b97');
}

function cakeTier(
  ctx: CanvasRenderingContext2D,
  y: number,
  width: number,
  height: number,
  topHeight: number,
  tint: 'ivory' | 'rose',
) {
  const left = center - width / 2;
  const right = center + width / 2;
  const body = ctx.createLinearGradient(left, y, right, y);
  const rose = tint === 'rose';
  body.addColorStop(0, rose ? '#7d4b67' : '#a694a2');
  body.addColorStop(0.26, rose ? '#bc7d8c' : '#edc2a7');
  body.addColorStop(0.52, rose ? '#e6a292' : '#ffe4bd');
  body.addColorStop(0.81, rose ? '#ad6a81' : '#dba998');
  body.addColorStop(1, rose ? '#784765' : '#a68c9e');
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.quadraticCurveTo(center, y - topHeight, right, y);
  ctx.lineTo(right, y + height);
  ctx.quadraticCurveTo(center, y + height + topHeight, left, y + height);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();

  for (const [offset, shade] of [
    [0.67, rose ? '#8d526f' : '#bc8994'],
    [0.78, rose ? '#ffd3ad' : '#f9d499'],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(left + 2, y + height * offset);
    ctx.quadraticCurveTo(
      center,
      y + height * offset + topHeight,
      right - 2,
      y + height * offset,
    );
    ctx.strokeStyle = shade;
    ctx.lineWidth = offset === 0.78 ? 2 : 6;
    ctx.stroke();
  }

  const icing = ctx.createLinearGradient(left, y, right, y + 33);
  icing.addColorStop(0, '#c4b1b6');
  icing.addColorStop(0.3, '#f9e9ce');
  icing.addColorStop(0.56, '#fff3d6');
  icing.addColorStop(1, '#cfb2b8');
  ctx.beginPath();
  ctx.moveTo(left, y);
  const steps = 12;
  for (let i = 0; i < steps; i++) {
    const x = left + ((i + 0.5) / steps) * width;
    const edge = left + ((i + 1) / steps) * width;
    const lip = Math.sin(((i + 1) / steps) * Math.PI) * topHeight * 0.49;
    ctx.quadraticCurveTo(x, y + lip + (i % 3 === 0 ? 30 : 17), edge, y + lip);
  }
  ctx.quadraticCurveTo(center, y - topHeight, left, y);
  ctx.fillStyle = icing;
  ctx.fill();
  ellipse(ctx, center, y, width, topHeight, icing);
  ellipse(ctx, center, y - 3, width * 0.94, topHeight * 0.79, '#fff1d254');

  for (let i = 0; i < 9; i++) {
    const offset = ((i + 1) / 10 - 0.5) * width;
    const heightOffset =
      Math.cos((offset / width) * Math.PI) * topHeight * 0.41;
    const size = i % 3 === 0 ? 5.5 : 3;
    sparkle(
      ctx,
      center + offset,
      y + height * 0.49 + heightOffset,
      size,
      '#ffe2a9',
    );
  }
}

function drawCandle(
  ctx: CanvasRenderingContext2D,
  candle: (typeof candlePositions)[number],
  amount: number,
) {
  const { x, y, height, color } = candle;
  const top = y - height;
  ellipse(ctx, x + 7, y + 1, 37, 9, '#72586c66');
  const wax = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
  wax.addColorStop(0, '#806b82');
  wax.addColorStop(0.35, color);
  wax.addColorStop(0.62, '#f9edd2');
  wax.addColorStop(1, color);
  ctx.fillStyle = wax;
  ctx.fillRect(x - 7, top, 14, height);
  ellipse(ctx, x, y, 14, 5, color);
  ellipse(ctx, x, top, 14, 6, '#ffedca');

  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 7, top + 2, 14, height - 4);
  ctx.clip();
  ctx.strokeStyle = '#faf4e481';
  ctx.lineWidth = 3;
  for (let stripe = top + 15; stripe < y + 6; stripe += 13) {
    ctx.beginPath();
    ctx.moveTo(x - 9, stripe + 7);
    ctx.lineTo(x + 9, stripe - 5);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#69465c';
  ctx.fillRect(x - 1, top - 8, 2, 9);
  if (amount <= 0) return;

  const flame = ctx.createRadialGradient(x, top - 21, 0, x, top - 21, 58);
  flame.addColorStop(0, `rgba(255, 216, 156, ${0.55 * amount})`);
  flame.addColorStop(0.28, `rgba(253, 173, 105, ${0.22 * amount})`);
  flame.addColorStop(1, 'transparent');
  ellipse(ctx, x, top - 21, 116, 116, flame);

  ctx.save();
  ctx.globalAlpha = amount;
  ctx.beginPath();
  ctx.moveTo(x, top - 11);
  ctx.bezierCurveTo(x - 13, top - 14, x - 6, top - 26, x + 4, top - 40);
  ctx.bezierCurveTo(x + 7, top - 27, x + 14, top - 13, x, top - 11);
  ctx.fillStyle = '#ffc27e';
  ctx.fill();
  ellipse(ctx, x, top - 16, 7, 13, '#fff3b9');
  ctx.restore();
}

function flyingSparks(ctx: CanvasRenderingContext2D, progress: number) {
  if (progress <= 0 || progress >= 1) return;
  const opacity = Math.sin(progress * Math.PI) * 0.85;
  ctx.save();
  for (let spark = 0; spark < 46; spark++) {
    const angle = spark * 2.39996;
    const spread = progress * (89 + ((spark * 67) % 245));
    const x = center + Math.cos(angle) * spread;
    const y = 306 + Math.sin(angle) * spread * 0.47 - progress * 83;
    ctx.globalAlpha = opacity * (0.55 + (spark % 3) * 0.21);
    sparkle(
      ctx,
      x,
      y,
      1.7 + (spark % 4) * 0.82,
      spark % 5 === 0 ? '#f5a9a8' : '#ffe0a4',
    );
  }
  ctx.restore();
}

export function paintBirthdayStage(
  context: CanvasRenderingContext2D,
  pixelWidth: number,
  pixelHeight: number,
  frame: BirthdayStageFrame,
) {
  context.save();
  const scale = Math.max(pixelWidth / stageWidth, pixelHeight / stageHeight);
  context.setTransform(
    scale,
    0,
    0,
    scale,
    (pixelWidth - stageWidth * scale) / 2,
    (pixelHeight - stageHeight * scale) / 2,
  );
  sky(context, frame.glow);
  stageFloor(context);
  stand(context);
  cakeTier(context, 402, 440, 93, 71, 'rose');
  cakeTier(context, 320, 336, 85, 63, 'ivory');
  for (let index = 0; index < candlePositions.length; index++) {
    drawCandle(
      context,
      candlePositions[index],
      Math.max(0, Math.min(1, frame.candles - index)),
    );
  }
  flyingSparks(context, frame.sparks);
  context.restore();
}
