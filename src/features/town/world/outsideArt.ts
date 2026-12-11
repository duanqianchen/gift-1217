import {
  drawGift,
  ellipse,
  ink,
  polygon,
  randomFrom,
  shade,
  snowDrift,
  sparkle,
} from './pixelArt';
import { townMap } from './townMap';
import type { TownBuilding } from './townMap';
import type { OutdoorDecoration } from './fixtures';

export const houseSize = { width: 168, height: 132, anchor: 119 };
export const gateSize = { width: 192, height: 172, anchor: 153 };

function route(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  ink(ctx, '#8fa0b1', x - 3, y - 3, width + 6, height + 6);
  ink(ctx, '#8195aa', x + 1, y + 1, width + 3, height + 2);
  ink(ctx, '#a5b3bf', x, y, width, height);
}

export function paintTownGround(ctx: CanvasRenderingContext2D) {
  const { width, height } = townMap;
  const random = randomFrom(1217);
  ink(ctx, '#c6d2d7', 0, 0, width, height);
  for (let index = 0; index < 340; index += 1) {
    const x = Math.round(random() * width);
    const y = Math.round(random() * height);
    const radiusX = Math.round(11 + random() * 78);
    const radiusY = Math.round(3 + random() * 10);
    const color = ['#c1ced4', '#cbd7db', '#d5dfe0', '#bdccd4'][index % 4];
    ellipse(ctx, color, x, y, radiusX, radiusY);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(551, 203, 50, 594);
  ctx.rect(88, 225, 978, 49);
  ctx.rect(88, 700, 978, 50);
  ctx.rect(139, 252, 40, 454);
  ctx.rect(975, 252, 40, 454);
  ctx.rect(140, 440, 845, 60);
  for (const { x, y } of townMap.locations)
    ctx.rect(x - 23, y + 1, 46, y > 400 ? 40 : 30);
  ctx.clip();
  ink(ctx, '#a4b4c2', 0, 0, width, height);
  route(ctx, 552, 204, 48, 589);
  route(ctx, 91, 227, 972, 45);
  route(ctx, 91, 702, 972, 46);
  route(ctx, 141, 251, 36, 464);
  route(ctx, 977, 251, 36, 464);
  route(ctx, 140, 442, 845, 56);
  for (let y = 204; y < 805; y += 12) {
    for (let x = 84 + (y % 24 === 0 ? 9 : 0); x < 1070; x += 19) {
      const color = random() > 0.6 ? '#96a7b8' : '#adbbc5';
      ink(ctx, color, x, y, 15 + Math.round(random() * 4), 1);
      ink(ctx, '#9eafbe', x, y, 1, 5 + random() * 4);
    }
  }
  ctx.restore();

  ellipse(ctx, '#96a8b6', 576, 470, 117, 88);
  ellipse(ctx, '#899caf', 576, 470, 109, 80);
  ellipse(ctx, '#b4c1c7', 576, 470, 106, 76);
  ellipse(ctx, '#a5b4bf', 576, 470, 92, 66);
  ellipse(ctx, '#bcc8cb', 576, 470, 78, 55);
  for (let i = 0; i < 32; i += 1) {
    const angle = (i / 32) * Math.PI * 2;
    const x = Math.round(576 + Math.cos(angle) * 100);
    const y = Math.round(470 + Math.sin(angle) * 71);
    ink(ctx, i % 4 === 0 ? '#dcce9e' : '#cdd8d8', x - 2, y - 2, 5, 5);
  }
  ellipse(ctx, '#869eab', 576, 482, 42, 18);
  ellipse(ctx, '#d5dbe0', 576, 479, 42, 15);

  paintLake(ctx);
  paintGarden(ctx, 300, 432);
  paintGarden(ctx, 861, 411);

  for (let index = 0; index < 2300; index += 1) {
    const x = Math.floor(random() * width);
    const y = Math.floor(random() * height);
    const radius = random() > 0.94 ? 3 : 1;
    ink(ctx, index % 3 === 0 ? '#dce4e3' : '#b7c9d4', x, y, radius, 1);
  }
  for (const [x, y] of [
    [459, 693],
    [699, 681],
    [429, 259],
    [744, 276],
    [205, 401],
    [940, 387],
    [419, 588],
    [710, 554],
    [71, 675],
    [1085, 710],
    [119, 788],
    [1004, 796],
    [647, 768],
    [482, 777],
  ]) {
    snowDrift(ctx, x, y, 33 + random() * 29, 6 + random() * 6);
  }
  for (let index = 0; index < 29; index += 1) {
    const x = index * 41 + 10;
    ctx.save();
    ctx.translate(x, 81 + ((index * 17) % 35));
    paintPine(ctx, 0, 0, 65 + ((index * 31) % 28), false, true);
    ctx.restore();
    if (index % 2 === 0) {
      ctx.save();
      ctx.translate(x, 877 + ((index * 17) % 21));
      paintPine(ctx, 0, 0, 65, false, true);
      ctx.restore();
    }
  }
}

function paintLake(ctx: CanvasRenderingContext2D) {
  ellipse(ctx, '#9cacc0', 160, 428, 109, 78);
  ellipse(ctx, '#e0e7e8', 160, 421, 105, 74);
  ellipse(ctx, '#7194ac', 160, 425, 95, 64);
  ellipse(ctx, '#9dbccd', 160, 423, 87, 57);
  ellipse(ctx, '#abc9d0', 147, 415, 57, 32);
  const random = randomFrom(70);
  for (let index = 0; index < 28; index += 1) {
    const x = 93 + random() * 129;
    const y = 395 + random() * 57;
    ink(
      ctx,
      index % 4 === 0 ? '#d1e4de' : '#91b1c4',
      x,
      y,
      4 + random() * 19,
      1,
    );
  }
  sparkle(ctx, 175, 405, '#e2eee1', 5);
  sparkle(ctx, 127, 443, '#e2eee1', 3);
  sparkle(ctx, 210, 426, '#e5ece1', 3);
}

function paintGarden(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ellipse(ctx, '#b0c2cd', x, y, 43, 27);
  for (const [a, b, c] of [
    [-15, 0, 17],
    [5, -10, 20],
    [18, 3, 31],
    [5, 11, 69],
  ]) {
    const color = c % 2 ? '#7d959c' : '#8fa2a4';
    ellipse(ctx, color, x + a, y + b, 13, 6);
    ellipse(ctx, '#d3dede', x + a, y + b - 3, 10, 4);
  }
}

export function paintDecoration(
  ctx: CanvasRenderingContext2D,
  decoration: OutdoorDecoration,
) {
  const { kind, height } = decoration;
  if (kind === 'pine' || kind === 'tree') {
    paintPine(ctx, 72, 111, height ?? 60, kind === 'tree');
  } else if (kind === 'lamp') {
    paintLamp(ctx, 72, 111);
  } else {
    paintBench(ctx, 72, 111);
  }
}

export function paintPine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  decorated: boolean,
  dark = false,
) {
  const scale = height / 80;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ellipse(ctx, dark ? '#9faebc' : '#9fafbe', 5, 1, 28, 8);
  ink(ctx, '#494959', -5, -20, 10, 21);
  ink(ctx, '#76606b', -4, -14, 3, 14);
  const green = dark
    ? ['#4a6579', '#486475', '#475c74']
    : ['#466b76', '#3c6070', '#345365'];
  const snow = dark
    ? ['#879cae', '#93a8b6', '#a5b6c0']
    : ['#bdd0d8', '#c5d6da', '#e7ece8'];
  for (let tier = 0; tier < 3; tier += 1) {
    const top = -57 - tier * 11;
    const half = 31 - tier * 7;
    const bottom = -7 - tier * 22;
    polygon(ctx, '#45576b', [
      [0, top],
      [half + 2, bottom],
      [half - 4, bottom + 4],
      [-half + 2, bottom + 4],
      [-half - 2, bottom],
    ]);
    polygon(ctx, green[tier], [
      [0, top + 3],
      [half, bottom],
      [half - 4, bottom + 2],
      [-half + 4, bottom + 2],
      [-half, bottom],
    ]);
    polygon(ctx, snow[tier], [
      [0, top + 1],
      [half - 6, bottom - 8],
      [half - 10, bottom - 8],
      [half - 11, bottom - 6],
      [8, bottom - 10],
      [-6, bottom - 8],
      [-9, bottom - 11],
      [-half + 7, bottom - 6],
    ]);
    polygon(ctx, shadeGreen(green[tier]), [
      [2, top + 9],
      [half - 2, bottom],
      [half - 9, bottom + 2],
      [12, bottom],
    ]);
  }
  if (decorated) {
    for (const [a, b, c] of [
      [-21, -18, 0],
      [-11, -26, 1],
      [12, -25, 0],
      [23, -16, 2],
      [3, -39, 2],
      [-13, -49, 0],
      [14, -48, 1],
      [-3, -62, 1],
    ]) {
      const color = ['#ffe4a0', '#e7a2a4', '#a5dbd4'][c];
      ellipse(ctx, 'rgba(248,202,105,0.21)', a, b, 6, 5);
      ink(ctx, '#33384d', a - 2, b - 2, 5, 5);
      ink(ctx, color, a - 1, b - 1, 3, 3);
      ink(ctx, '#fff2bd', a - 1, b - 1, 1, 1);
    }
    ellipse(ctx, 'rgba(255,215,127,0.26)', 0, -80, 12, 11);
    sparkle(ctx, 0, -80, '#ffde83', 7);
    drawGift(ctx, -26, 1, '#926079');
    drawGift(ctx, 26, 3, '#66849a');
  }
  ctx.restore();
}

function shadeGreen(color: string) {
  return shade(color, -12);
}

function paintLamp(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ellipse(ctx, 'rgba(255,225,162,0.4)', x, y, 25, 12);
  ellipse(ctx, 'rgba(255,240,185,0.45)', x, y, 17, 8);
  ellipse(ctx, '#8b9db1', x + 5, y + 1, 8, 4);
  ink(ctx, '#35465e', x - 3, y - 34, 6, 36);
  ink(ctx, '#69798b', x - 2, y - 31, 2, 31);
  ink(ctx, '#475970', x - 6, y - 2, 12, 4);
  ellipse(ctx, 'rgba(255,214,127,0.22)', x, y - 37, 18, 15);
  ellipse(ctx, 'rgba(255,233,164,0.36)', x, y - 37, 12, 10);
  polygon(ctx, '#3a4157', [
    [x - 10, y - 45],
    [x, y - 52],
    [x + 10, y - 45],
    [x + 7, y - 30],
    [x - 7, y - 30],
  ]);
  ink(ctx, '#e7d28f', x - 6, y - 43, 12, 10);
  ink(ctx, '#ffe9a7', x - 4, y - 42, 8, 7);
  ink(ctx, '#e4d9b5', x - 9, y - 47, 18, 2);
  ink(ctx, '#bd935e', x - 1, y - 43, 2, 11);
}

function paintBench(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ellipse(ctx, '#a1aebc', x + 3, y + 2, 27, 6);
  ink(ctx, '#414a60', x - 22, y - 15, 44, 14);
  ink(ctx, '#796273', x - 19, y - 14, 38, 9);
  ink(ctx, '#9f7b7f', x - 19, y - 10, 38, 2);
  ink(ctx, '#526178', x - 21, y - 3, 5, 5);
  ink(ctx, '#526178', x + 16, y - 3, 5, 5);
  snowDrift(ctx, x - 21, y - 19, 39, 7);
}

export function paintHouse(
  ctx: CanvasRenderingContext2D,
  building: Pick<TownBuilding, 'theme' | 'wall' | 'roof'>,
  gate = false,
  ready = false,
) {
  const { width, anchor } = gate ? gateSize : houseSize;
  const center = width / 2;
  const wallWidth = gate ? 134 : 124;
  const wallLeft = center - wallWidth / 2;
  const top = gate ? 75 : 63;
  const facadeY = anchor - 45;
  const wall = building.wall;
  const roof = building.roof;
  const frame = '#3b4560';
  ellipse(ctx, 'rgba(62,77,100,0.24)', center + 8, anchor + 3, 77, 9);
  ink(ctx, '#687c95', wallLeft - 5, anchor - 2, wallWidth + 10, 5);
  ink(ctx, '#d0dde1', wallLeft - 5, anchor - 3, wallWidth + 10, 2);
  ink(ctx, '#45536a', wallLeft - 1, facadeY - 7, wallWidth + 2, 47);
  ink(ctx, wall, wallLeft, facadeY - 4, wallWidth, 44);
  ink(ctx, shade(wall, -13), wallLeft + 10, facadeY, wallWidth - 20, 39);
  for (let y = facadeY; y < anchor - 7; y += 6) {
    ink(ctx, shade(wall, -9), wallLeft + 2, y, wallWidth - 4, 1);
    ink(ctx, shade(wall, 7), wallLeft + 8, y + 1, wallWidth / 2 - 8, 1);
  }
  for (const x of [wallLeft + 4, wallLeft + wallWidth - 8]) {
    ink(ctx, frame, x, facadeY - 2, 4, 42);
    ink(ctx, '#95a7af', x, facadeY + 1, 1, 37);
  }

  const chimneyX = center + (gate ? 41 : 35);
  ink(ctx, '#596475', chimneyX, top - 48, 13, 37);
  ink(ctx, '#6e5a6f', chimneyX + 3, top - 47, 8, 40);
  for (let y = top - 45; y < top - 15; y += 4)
    ink(ctx, '#8a7183', chimneyX + 1, y, 11, 1);
  ink(ctx, '#c0cccf', chimneyX - 2, top - 51, 17, 4);
  ink(ctx, '#dfe9e8', chimneyX + 1, top - 53, 10, 2);

  const peak = gate ? 11 : 19;
  const half = wallWidth / 2 + 10;
  const outline = [
    [center, peak],
    [center + half + 1, top + 8],
    [center + half + 2, top + 13],
    [center - half - 2, top + 13],
    [center - half - 1, top + 8],
  ] as const;
  polygon(ctx, frame, outline);
  polygon(ctx, roof, [
    [center, peak + 2],
    [center + half - 1, top + 9],
    [center - half + 1, top + 9],
  ]);
  for (let y = peak + 10; y < top + 10; y += 5) {
    const span = Math.round(((half - 1) * (y - peak)) / (top + 9 - peak));
    ink(ctx, shade(roof, -18), center - span + 3, y, span * 2 - 6, 1);
    for (let x = center - span + 8 + (y % 7); x < center + span - 5; x += 9)
      ink(ctx, shade(roof, 13), x, y + 1, 1, 3);
  }
  polygon(ctx, '#b6c9d2', [
    [center, peak],
    [center + half - 1, top + 6],
    [center + half - 2, top + 9],
    [center + half - 8, top + 8],
    [center + 18, peak + 20],
    [center + 14, peak + 18],
    [center, peak + 5],
    [center - 15, peak + 16],
    [center - 18, peak + 20],
    [center - half + 3, top + 10],
    [center - half, top + 7],
  ]);
  polygon(ctx, '#e0ebeb', [
    [center, peak - 1],
    [center + half, top + 7],
    [center + half - 5, top + 6],
    [center, peak + 3],
    [center - half + 4, top + 6],
    [center - half, top + 7],
  ]);
  ink(ctx, '#dce4e3', wallLeft - 7, top + 10, wallWidth + 14, 3);
  for (let x = wallLeft - 3; x < wallLeft + wallWidth; x += 7) {
    const icicle = x % 5;
    ink(ctx, '#d0e0e3', x, top + 13, 2, 1 + icicle);
    if (x % 2 === 0) ink(ctx, '#f0d49b', x + 3, top + 15, 2, 2);
  }

  const windowY = anchor - 30;
  lightWindow(ctx, center - 45, windowY, gate && !ready);
  lightWindow(ctx, center + 26, windowY, gate && !ready);
  const doorY = anchor - 31;
  ink(ctx, '#41435c', center - 12, doorY, 24, 31);
  ink(ctx, '#586479', center - 10, doorY + 1, 20, 30);
  ink(ctx, '#454458', center - 8, doorY + 4, 16, 27);
  ink(ctx, '#63596b', center - 7, doorY + 7, 14, 22);
  ink(ctx, '#9e7d6a', center + 4, doorY + 18, 2, 3);
  ink(ctx, '#ccaa8b', center + 4, doorY + 18, 1, 1);
  ink(ctx, '#c2ced1', center - 15, anchor - 1, 30, 3);
  ink(ctx, '#9caeba', center - 19, anchor + 2, 38, 3);

  if (gate) {
    const trim = ready ? '#ffe3a2' : '#8f9ab6';
    ellipse(
      ctx,
      ready ? 'rgba(255,205,112,0.35)' : '#536782',
      center,
      56,
      23,
      20,
    );
    ellipse(ctx, '#354460', center, 55, 18, 15);
    ellipse(ctx, trim, center - 2, 54, 9, 9);
    ellipse(ctx, '#354460', center + 2, 51, 7, 8);
    sparkle(ctx, center + 8, 51, trim, 3);
    sparkle(ctx, center - 12, 64, trim, 3);
    if (ready) {
      ellipse(ctx, 'rgba(255,224,155,0.42)', center, anchor + 7, 30, 12);
      ink(ctx, '#f3c980', center - 7, doorY + 7, 14, 21);
      ink(ctx, '#ffe4a4', center - 5, doorY + 8, 10, 17);
    }
    return;
  }
  ink(ctx, '#444d65', center - 13, facadeY - 1, 26, 15);
  ink(ctx, '#9c806f', center - 11, facadeY + 1, 22, 11);
  paintEmblem(ctx, center, facadeY + 7, building.theme);
  for (const x of [wallLeft + 12, wallLeft + wallWidth - 23]) {
    ink(ctx, '#718394', x, anchor - 7, 12, 6);
    ink(ctx, '#547075', x + 2, anchor - 11, 8, 7);
    ink(ctx, '#d8e4de', x, anchor - 11, 10, 2);
  }
}

function lightWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cold: boolean,
) {
  ellipse(
    ctx,
    cold ? 'rgba(175,191,230,0.15)' : 'rgba(255,206,135,0.22)',
    x + 9,
    y + 9,
    18,
    14,
  );
  ink(ctx, '#4a4b60', x - 2, y - 1, 23, 22);
  ink(ctx, cold ? '#778da4' : '#c39b65', x, y, 19, 19);
  ink(ctx, cold ? '#a6b7cc' : '#ffe5a1', x + 2, y + 2, 15, 15);
  ink(ctx, cold ? '#8ca2bd' : '#ebc286', x + 3, y + 4, 13, 2);
  ink(ctx, '#7f7181', x + 9, y + 1, 2, 17);
  ink(ctx, '#7f7181', x + 1, y + 9, 16, 2);
  ink(ctx, '#d0dada', x - 2, y + 19, 23, 3);
}

export function paintEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  theme: string,
) {
  const gold = '#ffe3a2';
  switch (theme) {
    case 'coffee':
      ink(ctx, gold, x - 4, y - 2, 7, 5);
      ink(ctx, gold, x + 4, y - 1, 2, 3);
      ink(ctx, '#fff1c7', x - 1, y - 5, 1, 2);
      break;
    case 'books':
      ink(ctx, gold, x - 6, y - 3, 13, 7);
      ink(ctx, '#ad7e6c', x, y - 3, 1, 7);
      break;
    case 'mail':
      ink(ctx, gold, x - 6, y - 3, 13, 7);
      polygon(ctx, '#a8766f', [
        [x - 6, y - 3],
        [x, y + 1],
        [x + 7, y - 3],
      ]);
      break;
    case 'bread':
      ellipse(ctx, gold, x, y, 6, 3);
      ink(ctx, '#a7756c', x - 2, y - 2, 1, 4);
      ink(ctx, '#a7756c', x + 2, y - 2, 1, 4);
      break;
    case 'flowers':
      ellipse(ctx, gold, x, y - 2, 3, 3);
      ink(ctx, '#eabacc', x - 1, y - 3, 3, 3);
      ink(ctx, '#9dc5b6', x, y + 1, 1, 4);
      break;
    case 'music':
      ink(ctx, gold, x + 1, y - 5, 2, 8);
      ink(ctx, gold, x + 2, y - 5, 4, 2);
      ellipse(ctx, gold, x - 1, y + 2, 3, 2);
      break;
    case 'lake':
      sparkle(ctx, x, y, '#dbedf3', 4);
      break;
    default:
      ink(ctx, gold, x - 5, y - 2, 11, 6);
      ink(ctx, '#b88479', x, y - 2, 2, 6);
      ink(ctx, gold, x - 1, y - 5, 4, 2);
  }
}
