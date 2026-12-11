import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  advanceQuest,
  claimQuest,
  newTownSave,
  startQuest,
  TOWN_SAVE_KEY,
  unlockGiftHouse,
  type QuestAttempt,
  type QuestDefinition,
  type QuestStep,
  type TownLocation,
  type TownSave,
} from '../../src/features/town/core';

function readFixture<T>(path: string): T {
  const url = new URL(`../../src/features/town/${path}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as T;
}

const quests = readFixture<QuestDefinition[]>('content/quests');
const { spawn } = readFixture<{ spawn: TownLocation }>('world/townMap');
const itemIds = quests.map(({ itemId }) => itemId);

function solveStep(step: QuestStep): QuestAttempt {
  switch (step.kind) {
    case 'dialogue':
      return { kind: 'dialogue', dialogueId: step.dialogueId };
    case 'choice':
      return { kind: 'choice', optionId: step.answerId };
    case 'riddle':
      return { kind: 'riddle', answer: step.answers[0] };
    case 'find':
      return { kind: 'find', targetId: step.targetId };
    case 'visit':
      return { kind: 'visit', targetId: step.targetId };
    case 'custom':
      throw new Error(`Provide an acceptance fixture for ${step.handler}`);
  }
}

function completedTownSave() {
  let save = newTownSave(spawn);
  for (const quest of quests) {
    save = startQuest(save, quest);
    for (const step of quest.steps) {
      save = advanceQuest(save, quest, solveStep(step)).save;
    }
    save = claimQuest(save, quest, itemIds).save;
  }
  const result = unlockGiftHouse(save, itemIds, '1217');
  if (result.outcome !== 'unlocked')
    throw new Error('The acceptance fixture must pass the original town gate');
  return result.save;
}

async function seedTownSave(page: Page) {
  await page.goto('./');
  await page.evaluate(
    ({ key, save }) => localStorage.setItem(key, JSON.stringify(save)),
    { key: TOWN_SAVE_KEY, save: completedTownSave() },
  );
  await page.reload();
}

async function continueChapter(page: Page) {
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await expect(page.getByTestId('crystal-chapter')).toBeVisible();
  const viewport = page.getByTestId('crystal-viewport');
  await expect(viewport).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  return viewport;
}

test('continues a genuine town save into the real WebGL2 chapter', async ({
  page,
}) => {
  await seedTownSave(page);
  const viewport = await continueChapter(page);
  const canvas = viewport.locator('canvas');
  await expect(canvas).toHaveCount(1);
  const version = await canvas.evaluate((element) => {
    const context = (element as HTMLCanvasElement).getContext('webgl2');
    return context?.getParameter(context.VERSION) as string | undefined;
  });
  expect(version).toContain('WebGL 2.0');
  await expect(viewport).toHaveAttribute('data-frames', /^[1-9]\d*$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => innerWidth),
  );
});

const stops = [
  ['cafe', '记忆咖啡杯'],
  ['library', '未寄出的信'],
  ['gift-shop', '金色铃铛'],
  ['bakery', '姜饼小人'],
  ['flower-shop', '冬日花束'],
  ['post-office', '神秘明信片'],
  ['music-house', '音乐盒'],
  ['ice-lake-cabin', '冬夜星辰'],
] as const;

async function capture(page: Page, label: string) {
  const directory = process.env.GIFT_CRYSTAL_SCREENSHOTS;
  if (
    !directory ||
    page.context().browser()?.browserType().name() !== 'chromium'
  )
    return;
  mkdirSync(directory, { recursive: true });
  await page.screenshot({
    path: join(directory, label + '.png'),
    animations: 'disabled',
  });
}

async function currentSave(page: Page) {
  return await page.evaluate((key) => {
    const value = localStorage.getItem(key);
    if (!value) throw new Error('Expected a stored chapter');
    return JSON.parse(value) as TownSave;
  }, TOWN_SAVE_KEY);
}

test('delivers eight gifts independently, reopens progress and resolves a single blessing on demand', async ({
  page,
  request,
}) => {
  test.setTimeout(150_000);
  let mediaRequests = 0;
  page.on('request', (outgoing) => {
    if (outgoing.url().includes('/quality-avc.mp4')) mediaRequests++;
  });
  await seedTownSave(page);
  const viewport = await continueChapter(page);
  const count = page.getByTestId('crystal-delivered-count');
  const watch = page.getByRole('button', { name: '观看祝福', exact: true });
  const wall = page.getByTestId('crystal-chapter');
  const lit = wall.locator('button[data-lit=true]');
  await expect(count).toHaveText('0 / 8');
  await expect(watch).toHaveCount(0);
  expect(mediaRequests).toBe(0);
  await capture(page, '01-crystal-globe');
  for (const [index, [id, gift]] of stops.entries()) {
    const building = page.getByTestId('crystal-building-' + id);
    await building.click();
    await page
      .getByRole('button', { name: '交付' + gift, exact: true })
      .click();
    await expect(building).toHaveAttribute('data-lit', 'true', {
      timeout: 30_000,
    });
    await expect(count).toHaveText(`${index + 1} / 8`);
    await expect(lit).toHaveCount(index + 1);
    expect(
      Object.values((await currentSave(page)).chapter3.videos),
    ).toHaveLength(index + 1);
    if (index === 3) {
      await page.reload();
      await continueChapter(page);
      await expect(lit).toHaveCount(4);
      await expect(
        page.getByTestId('crystal-building-flower-shop'),
      ).toHaveAttribute('data-lit', 'false');
    }
  }
  await expect(page.getByTestId('crystal-completion')).toBeVisible();
  expect(
    Object.values((await currentSave(page)).items).every(
      ({ obtained, delivered }) => obtained && delivered,
    ),
  ).toBe(true);
  expect(mediaRequests).toBe(0);

  await page.getByTestId('crystal-building-cafe').click();
  await watch.click();
  const dialog = page.getByTestId('crystal-blessing-dialog');
  const video = dialog.getByTestId('crystal-blessing-video');
  const status = dialog.getByTestId('crystal-blessing-status');
  await expect(dialog).toBeVisible();
  await expect(video).toHaveAttribute('preload', 'none');
  await expect(video).toHaveAttribute('playsinline', '');
  await expect(video).not.toHaveAttribute('src');
  expect(mediaRequests).toBe(0);
  await capture(page, '03-blessing-ready');

  await page.route('**/quality-avc.mp4', (route) => route.abort('failed'));
  await dialog.getByRole('button', { name: '播放祝福视频' }).click();
  await expect(status).toHaveAttribute('data-phase', 'error');
  await expect(video).not.toHaveAttribute('src');
  await page.unroute('**/quality-avc.mp4');
  const source = new URL('assets/demo/quality-avc.mp4', page.url());
  const range = await request.get(source.href, {
    headers: { Range: 'bytes=0-63' },
  });
  expect(range.status()).toBe(206);
  expect(range.headers()['content-range']).toMatch(/^bytes 0-63\/\d+$/);
  await dialog.getByRole('button', { name: '重试播放' }).click();
  await expect
    .poll(
      () => video.evaluate((element: HTMLVideoElement) => element.currentTime),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(1.6);
  const dimensions = await video.evaluate((element: HTMLVideoElement) => [
    element.videoWidth,
    element.videoHeight,
  ]);
  expect(dimensions).toEqual([1920, 1080]);
  await capture(page, '04-blessing-playing');
  await dialog.getByRole('button', { name: '关闭祝福视频' }).click();
  await expect(dialog).toHaveCount(0);
  expect(
    (await currentSave(page)).chapter3.videos['video-friend-01'].resumeSeconds,
  ).toBeGreaterThan(1);
  expect(
    (await currentSave(page)).chapter3.videos['video-friend-02'].resumeSeconds,
  ).toBe(0);
  await page.reload();
  await continueChapter(page);
  await expect(lit).toHaveCount(8);
  await viewport.scrollIntoViewIfNeeded();
  await capture(page, '02-all-buildings-lit');

  await page.getByTestId('crystal-building-cafe').click();
  await watch.click();
  await expect(video).not.toHaveAttribute('src');
  await dialog.getByRole('button', { name: '继续播放' }).click();
  await expect
    .poll(
      () => video.evaluate((element: HTMLVideoElement) => element.currentTime),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(1.6);
  await expect(status).toHaveAttribute('data-phase', 'ended', {
    timeout: 20_000,
  });
  const save = await currentSave(page);
  expect(save.chapter3.videos['video-friend-01']).toEqual({
    unlocked: true,
    watched: true,
    resumeSeconds: 0,
  });
  expect(save.chapter3.videos['video-friend-02']).toEqual({
    unlocked: true,
    watched: false,
    resumeSeconds: 0,
  });
  await dialog.getByRole('button', { name: '关闭祝福视频' }).click();
  await expect(page.getByTestId('crystal-building-cafe')).toContainText(
    '祝福已观看',
  );
});

test.describe('camera input in a software WebGL browser', () => {
  // Use a CSS-pixel framebuffer for this input case so software-renderer throughput
  // cannot dominate gesture timing. The chapter and playthrough tests use native DPR.
  test.use({ deviceScaleFactor: 1 });

  test('orbits with drag and auto camera, handles two-finger zoom and recovers a lost context', async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName !== 'chromium',
      'CDP touch injection is Chromium-specific.',
    );
    await seedTownSave(page);
    const viewport = await continueChapter(page);
    const canvas = viewport.locator('canvas');
    const angle = () => viewport.getAttribute('data-rotation').then(Number);
    const zoom = () => viewport.getAttribute('data-zoom').then(Number);
    const frameCount = () => viewport.getAttribute('data-frames').then(Number);
    const center = await canvas.boundingBox();
    if (!center) throw new Error('Expected the 3D canvas to be visible');
    const x = Math.round(center.x + center.width * 0.5);
    const y = Math.round(center.y + center.height * 0.48);
    const startAngle = await angle();
    await page.mouse.move(x - 50, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(async () => Math.abs((await angle()) - startAngle))
      .toBeGreaterThan(0.2);
    const auto = page.getByRole('button', { name: '自动运镜' });
    await auto.click();
    await expect(auto).toHaveAttribute('aria-pressed', 'true');
    const autoAngle = await angle();
    await expect
      .poll(async () => Math.abs((await angle()) - autoAngle))
      .toBeGreaterThan(0.08);
    await auto.click();
    await expect(auto).toHaveAttribute('aria-pressed', 'false');

    // Sample each step to unwrap the azimuth across the -π/π boundary.
    const turn = page.getByRole('button', { name: '旋转水晶球', exact: true });
    let previousAngle = await angle();
    let totalTurn = 0;
    for (let step = 0; step < 14 && totalTurn < 2 * Math.PI; step++) {
      await turn.click();
      const leftwardTurn = async () => {
        const difference = previousAngle - (await angle());
        return Math.atan2(Math.sin(difference), Math.cos(difference));
      };
      await expect.poll(leftwardTurn).toBeGreaterThan(0.49);
      totalTurn += await leftwardTurn();
      previousAngle = await angle();
    }
    expect(totalTurn).toBeGreaterThan(2 * Math.PI);

    await canvas.scrollIntoViewIfNeeded();
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error('Expected to pinch the visible canvas');
    const touchX = Math.round(bounds.x + bounds.width / 2);
    const touchY = Math.round(bounds.y + bounds.height / 2);
    const initialZoom = await zoom();
    const cdp = await page.context().newCDPSession(page);
    const points = (distance: number) => [
      { x: touchX - distance, y: touchY, id: 1 },
      { x: touchX + distance, y: touchY, id: 2 },
    ];
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points(25),
    });
    for (const spread of [35, 47, 60, 77]) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: points(spread),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect.poll(zoom).toBeLessThan(initialZoom - 0.2);
    await cdp.detach();

    const framesBeforeResize = await frameCount();
    await page.setViewportSize({ width: 740, height: 360 });
    await canvas.scrollIntoViewIfNeeded();
    await expect.poll(frameCount).toBeGreaterThan(framesBeforeResize);
    await expect
      .poll(() =>
        canvas.evaluate(
          (element: HTMLCanvasElement) =>
            element.width === element.clientWidth &&
            element.height === element.clientHeight &&
            element.clientHeight < 300,
        ),
      )
      .toBe(true);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(740);
    await canvas.evaluate((element: HTMLCanvasElement) => {
      element
        .getContext('webgl2')
        ?.getExtension('WEBGL_lose_context')
        ?.loseContext();
    });
    await expect(viewport).toHaveAttribute('data-state', 'context-lost');
    await page.getByRole('button', { name: '重新打开水晶球' }).click();
    await expect(viewport).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    await expect(canvas).toHaveCount(1);
    await page.getByRole('button', { name: '返回主菜单' }).click();
    await expect(page.getByTestId('town-menu')).toBeVisible();
    await expect(canvas).toHaveCount(0);
    await continueChapter(page);
    await expect(canvas).toHaveCount(1);
  });
});
