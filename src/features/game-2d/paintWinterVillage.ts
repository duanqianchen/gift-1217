export const VILLAGE_WIDTH = 360;
export const VILLAGE_HEIGHT = 180;

type Point = readonly [number, number];

const houses = [
  { x: 89, y: 128, width: 33, height: 19, roof: '#663c42', wall: '#536469' },
  { x: 142, y: 126, width: 48, height: 26, roof: '#78474b', wall: '#695b54' },
  { x: 212, y: 125, width: 38, height: 22, roof: '#445958', wall: '#5c6c67' },
  { x: 270, y: 132, width: 29, height: 17, roof: '#65454a', wall: '#6b6359' },
];

function rect(
  context: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  context.fillStyle = color;
  context.fillRect(x, y, width, height);
}

function polygon(
  context: CanvasRenderingContext2D,
  color: string,
  points: readonly Point[],
) {
  context.fillStyle = color;
  context.beginPath();
  for (const [x, y] of points) context.lineTo(x, y);
  context.closePath();
  context.fill();
}

function pine(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  needles: string,
  snow?: string,
) {
  const unit = Math.max(1, Math.round(height / 10));
  rect(context, '#304c48', x - unit, y - 2 * unit, 2 * unit, 2 * unit);
  for (let tier = 0; tier < 3; tier += 1) {
    const top = y - height + tier * 2 * unit;
    const half = (tier + 3) * unit;
    polygon(context, needles, [
      [x, top],
      [x + half, top + 5 * unit],
      [x - half, top + 5 * unit],
    ]);
    if (snow) {
      polygon(context, snow, [
        [x, top],
        [x + 2 * unit, top + 3 * unit],
        [x - unit, top + 2 * unit],
        [x - 2 * unit, top + 3 * unit],
      ]);
    }
  }
}

function cottage(
  context: CanvasRenderingContext2D,
  { x, y, width, height, roof, wall }: (typeof houses)[number],
  lightsOn: boolean,
) {
  const left = x - Math.floor(width / 2);
  const roofTop = y - height - Math.floor(width / 3);
  const window = lightsOn ? '#ffd581' : '#253f44';
  const glow = lightsOn ? '#b28660' : '#485e61';

  rect(context, '#849e99', left - 4, y, width + 8, 3);
  rect(context, wall, left, y - height, width, height);
  rect(
    context,
    '#435050',
    x + 2,
    y - height,
    Math.floor(width / 2) - 2,
    height,
  );
  rect(context, '#3d4746', x + 5, roofTop + 1, 4, 10);
  rect(context, '#c9ded7', x + 4, roofTop, 6, 2);
  polygon(context, roof, [
    [x, roofTop],
    [left - 4, y - height + 3],
    [left + width + 4, y - height + 3],
  ]);
  polygon(context, '#c5d9d2', [
    [x, roofTop - 2],
    [left - 5, y - height + 2],
    [left - 1, y - height + 2],
    [x, roofTop + 2],
    [left + width + 1, y - height + 2],
    [left + width + 5, y - height + 2],
  ]);
  rect(context, '#304340', x - 3, y - 10, 6, 10);
  for (const windowX of [left + 5, left + width - 11]) {
    rect(context, glow, windowX - 1, y - height + 5, 8, 9);
    rect(context, window, windowX, y - height + 6, 6, 7);
    rect(context, '#52625a', windowX + 2, y - height + 6, 1, 7);
  }
}

export function paintWinterVillage(
  context: CanvasRenderingContext2D,
  lightsOn: boolean,
) {
  const sky = context.createLinearGradient(0, 0, 0, VILLAGE_HEIGHT);
  sky.addColorStop(0, '#142830');
  sky.addColorStop(1, '#608481');
  context.fillStyle = sky;
  context.fillRect(0, 0, VILLAGE_WIDTH, VILLAGE_HEIGHT);

  for (let index = 0; index < 34; index += 1) {
    const x = (index * 71 + 5) % VILLAGE_WIDTH;
    const y = (index * 37 + 11) % 84;
    const size = index % 6 === 0 ? 2 : 1;
    const color = index % 4 === 0 ? '#ddd4b0' : '#819fa1';
    rect(context, color, x, y, size, size);
  }

  context.save();
  context.beginPath();
  context.arc(256, 39, 13, 0, 2 * Math.PI);
  context.clip();
  context.fillStyle = '#efdfb5';
  context.fill();
  context.fillStyle = sky;
  context.beginPath();
  context.arc(262, 34, 13, 0, 2 * Math.PI);
  context.fill();
  context.restore();

  polygon(context, '#38595e', [
    [0, 92],
    [31, 72],
    [58, 93],
    [94, 66],
    [126, 83],
    [169, 58],
    [224, 89],
    [268, 63],
    [305, 87],
    [337, 73],
    [360, 86],
    [360, 138],
    [0, 138],
  ]);
  polygon(context, '#547775', [
    [0, 117],
    [47, 89],
    [83, 103],
    [109, 95],
    [153, 107],
    [201, 79],
    [236, 102],
    [284, 80],
    [324, 100],
    [360, 92],
    [360, 150],
    [0, 150],
  ]);

  for (let index = 0; index < 18; index += 1) {
    const x = index * 22 - 3;
    const y = 118 + ((index * 13) % 8);
    pine(context, x, y, 12 + ((index * 3) % 9), '#355954');
  }

  polygon(context, '#aec5be', [
    [0, 121],
    [59, 108],
    [112, 120],
    [164, 112],
    [204, 116],
    [258, 107],
    [305, 116],
    [360, 117],
    [360, 180],
    [0, 180],
  ]);
  polygon(context, '#8daaa5', [
    [0, 142],
    [69, 129],
    [124, 142],
    [183, 135],
    [237, 147],
    [288, 132],
    [360, 138],
    [360, 180],
    [0, 180],
  ]);
  polygon(context, '#c6d6c9', [
    [183, 130],
    [198, 136],
    [219, 147],
    [206, 155],
    [135, 168],
    [139, 180],
    [99, 180],
    [99, 167],
    [146, 154],
    [196, 146],
  ]);

  for (const house of houses) cottage(context, house, lightsOn);

  for (const [x, y, height] of [
    [14, 150, 47],
    [43, 163, 32],
    [71, 143, 22],
    [310, 151, 28],
    [343, 169, 51],
  ]) {
    pine(context, x, y, height, '#284c46', '#b9d1c4');
  }

  polygon(context, '#688d86', [
    [0, 164],
    [23, 161],
    [59, 169],
    [86, 180],
    [0, 180],
  ]);
  polygon(context, '#668b83', [
    [237, 180],
    [278, 168],
    [314, 164],
    [360, 172],
    [360, 180],
  ]);
  const lamp = lightsOn ? '#ffe2a2' : '#3d5956';
  for (const [x, y] of [
    [127, 152],
    [203, 147],
    [167, 166],
  ]) {
    rect(context, '#3d5751', x, y - 8, 2, 8);
    rect(context, lamp, x - 1, y - 10, 4, 3);
  }
}
