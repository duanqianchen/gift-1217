import {
  drawGift,
  ellipse,
  ink,
  polygon,
  randomFrom,
  shade,
  sparkle,
} from './pixelArt';
import { paintEmblem, paintPine } from './outsideArt';
import type { TownBuilding } from './townMap';

export function paintRoom(
  ctx: CanvasRenderingContext2D,
  building: TownBuilding,
) {
  const { wall, roof, theme } = building;
  ink(ctx, '#19273b', 0, 0, 480, 336);
  ink(ctx, '#34445c', 21, 17, 438, 300);
  ink(ctx, '#6d687c', 26, 22, 428, 291);
  ink(ctx, '#46445c', 30, 26, 420, 282);
  ink(ctx, shade(wall, -20), 32, 28, 416, 57);
  for (let x = 34; x < 448; x += 22) {
    ink(ctx, shade(wall, -9), x, 30, 1, 41);
    ink(ctx, shade(wall, 11), x + 2, 31, 1, 41);
  }
  ink(ctx, '#867186', 34, 78, 412, 3);
  ink(ctx, '#3f4056', 34, 82, 412, 8);
  const random = randomFrom(439);
  const tones = ['#6c5c63', '#716166', '#756468', '#6f5b64', '#7a6869'];
  for (let y = 90; y < 312; y += 11) {
    const offset = (y % 33) * 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(32, 90, 416, 222);
    ctx.clip();
    for (let x = 29 - offset; x < 449; x += 53) {
      const tone = tones[Math.floor(random() * tones.length)];
      ink(ctx, tone, x, y, 52, 10);
      ink(ctx, shade(tone, 12), x + 7, y + 3, 29, 1);
      ink(ctx, shade(tone, -9), x + 16, y + 6, 23, 1);
    }
    ctx.restore();
  }
  for (const x of [32, 445]) {
    ink(ctx, '#4b4b61', x, 88, 3, 225);
  }
  ink(ctx, '#514d64', 31, 306, 418, 6);
  ink(ctx, '#9b8290', 33, 312, 414, 3);

  paintWindow(ctx, 185, 42, roof);
  paintWindow(ctx, 267, 42, roof);
  ink(ctx, '#624f65', 226, 43, 28, 27);
  ink(ctx, '#c0a883', 229, 45, 22, 22);
  ink(ctx, roof, 230, 46, 20, 19);
  paintEmblem(ctx, 240, 55, theme);
  for (const x of [153, 327]) paintWallLantern(ctx, x, 57);
  for (let index = 0; index < 14; index += 1) {
    const x = 75 + index * 25;
    const y = 33 + Math.round(Math.sin((index / 13) * Math.PI) * 6);
    ink(ctx, '#879586', x, y, 25, 1);
    const color = ['#f9d995', '#e4a2aa', '#b1d3c6'][index % 3];
    ink(ctx, color, x + 8, y, 3, 3);
  }

  paintRug(ctx, 154, 143, 172, 116, roof);
  paintDoorway(ctx);
  const upperDecor = [49, 344];
  for (let index = 0; index < upperDecor.length; index += 1) {
    const x = upperDecor[index];
    paintCabinet(ctx, x, 89, building, index);
  }
  paintTable(ctx, 62, 195, building, false);
  paintTable(ctx, 350, 195, building, true);
  for (const x of [53, 421]) {
    ctx.save();
    ctx.translate(x, 291);
    paintPine(ctx, 0, 0, 39, false);
    ctx.restore();
  }
  const stepColor = theme === 'lake' ? '#a5c5cc' : '#bba093';
  for (const x of [176, 288]) {
    ellipse(ctx, '#584759', x, 271, 18, 4);
    ink(ctx, stepColor, x - 9, 269, 18, 2);
    ink(ctx, '#efd1a7', x - 6, 270, 6, 1);
  }
}

function paintWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  roof: string,
) {
  ink(ctx, '#372e45', x - 2, y - 4, 31, 35);
  ink(ctx, '#ad8e88', x, y - 1, 27, 31);
  ink(ctx, '#334b61', x + 2, y + 1, 23, 25);
  ink(ctx, '#416880', x + 2, y + 15, 23, 11);
  polygon(ctx, '#b9c9d3', [
    [x + 2, y + 22],
    [x + 9, y + 19],
    [x + 16, y + 23],
    [x + 25, y + 18],
    [x + 25, y + 26],
    [x + 2, y + 26],
  ]);
  for (const [a, b] of [
    [6, 5],
    [11, 12],
    [19, 8],
    [7, 19],
    [22, 13],
  ])
    ink(ctx, '#dfe7df', x + a, y + b, 1, 1);
  ink(ctx, '#9f9292', x + 12, y + 1, 2, 25);
  ink(ctx, '#ac9b9b', x + 2, y + 12, 23, 2);
  ink(ctx, roof, x - 3, y - 2, 5, 25);
  ink(ctx, roof, x + 24, y - 2, 5, 25);
  ink(ctx, '#d4bca8', x - 3, y + 28, 33, 3);
}

function paintWallLantern(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ellipse(ctx, 'rgba(255,205,135,0.2)', x, y, 14, 15);
  ellipse(ctx, 'rgba(244,181,116,0.32)', x, y, 9, 11);
  ink(ctx, '#44374d', x - 5, y - 8, 10, 14);
  ink(ctx, '#e4ae72', x - 3, y - 5, 6, 10);
  ink(ctx, '#fff0b4', x - 2, y - 4, 4, 7);
  ink(ctx, '#8d6a6b', x, y - 6, 1, 11);
  ink(ctx, '#946e73', x - 6, y - 8, 12, 2);
}

function paintRug(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  roof: string,
) {
  ink(ctx, '#4b4a62', x + 2, y + 4, width, height);
  ink(ctx, '#b79787', x, y, width, height);
  ink(ctx, roof, x + 3, y + 3, width - 6, height - 6);
  ink(ctx, shade(roof, -14), x + 10, y + 10, width - 20, height - 20);
  for (let offset = 14; offset < height - 8; offset += 8) {
    for (const position of [x + 5, x + width - 8]) {
      ink(ctx, '#d0a693', position, y + offset, 3, 3);
      ink(ctx, '#9f928e', position + 1, y + offset + 1, 1, 1);
    }
  }
  for (let offset = 7; offset < width - 6; offset += 5) {
    ink(ctx, '#b4a6a1', x + offset, y + height, 3, 3);
  }
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  polygon(ctx, '#b09a9d', [
    [centerX, centerY - 37],
    [centerX + 42, centerY],
    [centerX, centerY + 37],
    [centerX - 42, centerY],
  ]);
  polygon(ctx, roof, [
    [centerX, centerY - 30],
    [centerX + 34, centerY],
    [centerX, centerY + 30],
    [centerX - 34, centerY],
  ]);
  sparkle(ctx, centerX, centerY, '#c4aa9a', 12);
  for (const [a, b] of [
    [-23, -18],
    [23, -18],
    [-23, 18],
    [23, 18],
  ])
    sparkle(ctx, centerX + a, centerY + b, '#c6a893', 3);
}

function paintDoorway(ctx: CanvasRenderingContext2D) {
  ink(ctx, '#393d5a', 210, 301, 60, 31);
  ink(ctx, '#728095', 215, 302, 50, 24);
  ink(ctx, '#b0b5b9', 217, 303, 46, 7);
  ink(ctx, '#bcc8cb', 219, 310, 42, 4);
  ink(ctx, '#859aaf', 218, 320, 44, 4);
  for (const x of [211, 264]) ink(ctx, '#b2a3a5', x, 299, 5, 24);
  sparkle(ctx, 241, 314, '#f0d29d', 5);
}

function paintCabinet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  building: TownBuilding,
  variant: number,
) {
  ellipse(ctx, '#5a4a59', x + 46, y + 21, 47, 9);
  ink(ctx, '#474054', x, y - 18, 91, 39);
  ink(ctx, '#776170', x + 2, y - 16, 87, 34);
  ink(ctx, shade(building.wall, -16), x + 5, y - 13, 80, 25);
  ink(ctx, '#ad8a85', x, y - 17, 91, 3);
  ink(ctx, '#be9e91', x + 4, y + 3, 83, 3);
  for (const offset of [7, 35, 63]) {
    const emblem = variant
      ? building.theme
      : offset === 35
        ? building.theme
        : 'books';
    ink(ctx, '#535169', x + offset, y - 8, 17, 12);
    paintDisplay(ctx, x + offset + 8, y + 2, emblem);
    ink(ctx, '#b89182', x + offset + 5, y + 11, 7, 1);
  }
  for (const offset of [4, 83]) ink(ctx, '#5d4b64', x + offset, y + 12, 5, 7);
}

function paintTable(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  building: TownBuilding,
  right: boolean,
) {
  ellipse(ctx, '#5a4a5d', x + 33, y + 27, 38, 8);
  ink(ctx, '#4b4055', x, y, 69, 27);
  ink(ctx, '#886771', x + 2, y + 4, 65, 16);
  ink(ctx, '#ad8881', x + 2, y + 2, 65, 6);
  for (const offset of [5, 58]) ink(ctx, '#584959', x + offset, y + 17, 6, 12);
  ink(ctx, building.roof, x + 27, y + 2, 17, 17);
  ink(ctx, '#bc9793', x + 27, y + 2, 17, 1);
  paintEmblem(ctx, x + 34, y + 4, building.theme);
  paintDisplay(ctx, x + 14, y + 4, building.theme);
  paintDisplay(ctx, x + 54, y + 5, right ? building.theme : 'candle');
}

function paintDisplay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  theme: string,
) {
  ellipse(ctx, '#63536b', x, y + 1, 8, 2);
  switch (theme) {
    case 'coffee':
      ink(ctx, '#cc9c91', x - 5, y - 6, 8, 6);
      ink(ctx, '#e6bfa8', x + 3, y - 5, 3, 3);
      ink(ctx, '#f5dbc1', x - 4, y - 7, 6, 2);
      ink(ctx, '#f7d7b9', x - 1, y - 10, 1, 2);
      break;
    case 'books':
      for (const [offset, color, height] of [
        [-6, '#bf8e91', 11],
        [-2, '#8aa5a5', 8],
        [2, '#b6a7ca', 9],
        [6, '#d9bb96', 6],
      ] as const) {
        ink(ctx, color, x + offset, y - height, 3, height);
        ink(ctx, '#d9c0aa', x + offset, y - height + 1, 3, 1);
      }
      break;
    case 'gifts':
      drawGift(ctx, x, y, '#926e87');
      break;
    case 'bread':
      ellipse(ctx, '#ab765a', x, y - 3, 8, 4);
      ellipse(ctx, '#ddb179', x, y - 4, 7, 3);
      for (const offset of [-4, 0, 4])
        ink(ctx, '#f6d8a0', x + offset, y - 6, 1, 3);
      break;
    case 'flowers':
      for (const [offset, top] of [
        [-5, 9],
        [0, 12],
        [5, 9],
      ]) {
        ink(ctx, '#91ab95', x + offset, y - top + 2, 1, top - 3);
        ellipse(
          ctx,
          offset === 0 ? '#f5d9aa' : '#dba3b8',
          x + offset,
          y - top,
          2,
          2,
        );
      }
      polygon(ctx, '#a187a4', [
        [x - 5, y - 4],
        [x + 5, y - 4],
        [x + 3, y],
        [x - 3, y],
      ]);
      break;
    case 'mail':
      ink(ctx, '#a5bdbd', x - 7, y - 8, 12, 7);
      ink(ctx, '#e0c3a5', x - 3, y - 5, 11, 6);
      polygon(ctx, '#b49088', [
        [x - 3, y - 5],
        [x + 2, y - 2],
        [x + 8, y - 5],
      ]);
      ink(ctx, '#b17285', x + 2, y - 2, 2, 2);
      break;
    case 'music':
      ellipse(ctx, '#44445f', x - 1, y - 5, 6, 5);
      ellipse(ctx, '#6c6a82', x - 1, y - 5, 4, 3);
      ink(ctx, '#e4bb87', x - 2, y - 6, 3, 2);
      ink(ctx, '#c7a688', x + 3, y - 3, 6, 1);
      break;
    case 'lake':
      polygon(ctx, '#8db5c4', [
        [x, y - 13],
        [x + 5, y - 7],
        [x + 3, y],
        [x - 4, y],
        [x - 6, y - 7],
      ]);
      polygon(ctx, '#d9e8e4', [
        [x, y - 11],
        [x + 2, y - 7],
        [x - 4, y - 4],
      ]);
      sparkle(ctx, x + 6, y - 9, '#e4f3e7', 2);
      break;
    default:
      ellipse(ctx, 'rgba(255,216,147,0.3)', x, y - 7, 7, 6);
      ink(ctx, '#e0c2a2', x - 2, y - 7, 4, 7);
      ink(ctx, '#ffe5a3', x, y - 11, 1, 4);
  }
}

export function paintProp(ctx: CanvasRenderingContext2D, theme: string) {
  ellipse(ctx, 'rgba(255,219,145,0.19)', 14, 16, 13, 11);
  ellipse(ctx, '#42506b', 14, 16, 9, 8);
  ellipse(ctx, '#c69e7c', 14, 15, 8, 7);
  ellipse(ctx, '#59556c', 14, 15, 6, 5);
  paintEmblem(ctx, 14, 15, theme);
  sparkle(ctx, 22, 9, '#fff2bb', 2);
}
