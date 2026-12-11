import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  advanceQuest,
  claimQuest,
  deliverCrystalGift,
  newTownSave,
  recordCrystalVideo,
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
const items =
  readFixture<Array<{ id: string; videoId: string }>>('content/items');
const { spawn } = readFixture<{ spawn: TownLocation }>('world/townMap');
const itemIds = items.map(({ id }) => id);
const routes = Object.fromEntries(
  items.map(({ id, videoId }) => [id, videoId]),
);
const lastVideo = 'video-friend-08';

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

function prepareSave(watched: number): TownSave {
  let save = newTownSave(spawn);
  for (const quest of quests) {
    save = startQuest(save, quest);
    for (const step of quest.steps)
      save = advanceQuest(save, quest, solveStep(step)).save;
    save = claimQuest(save, quest, itemIds).save;
  }
  const chapter = unlockGiftHouse(save, itemIds, '1217');
  if (chapter.outcome !== 'unlocked')
    throw new Error('The acceptance fixture must enter the crystal chapter');
  save = chapter.save;
  for (const item of items) save = deliverCrystalGift(save, routes, item.id);
  for (const item of items.slice(0, watched)) {
    save = recordCrystalVideo(save, routes, item.videoId, { watched: true });
  }
  return save;
}

async function seed(page: Page, save: TownSave) {
  await page.goto('./');
  await page.evaluate(
    ({ key, save }) => localStorage.setItem(key, JSON.stringify(save)),
    { key: TOWN_SAVE_KEY, save },
  );
  await page.reload();
}

async function continueGame(page: Page) {
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
}

async function currentSave(page: Page) {
  return await page.evaluate((key) => {
    const value = localStorage.getItem(key);
    if (!value) throw new Error('Expected a stored chapter');
    return JSON.parse(value) as TownSave;
  }, TOWN_SAVE_KEY);
}

async function capture(page: Page, label: string, fullPage = false) {
  const directory = process.env.GIFT_FINALE_SCREENSHOTS;
  if (
    !directory ||
    page.context().browser()?.browserType().name() !== 'chromium'
  )
    return;
  mkdirSync(directory, { recursive: true });
  await page.screenshot({
    path: join(directory, label + '.png'),
    animations: 'disabled',
    fullPage,
  });
}

test('enters the finale from an eligible Phase 3 save without granting completion early', async ({
  page,
}) => {
  const phaseThreeSave = prepareSave(8);
  expect(phaseThreeSave.version).toBe(2);
  phaseThreeSave.settings.reducedMotion = true;
  await page.setViewportSize({ width: 320, height: 568 });
  await seed(page, phaseThreeSave);
  await continueGame(page);
  const finale = page.getByTestId('final-celebration');
  await expect(finale).toHaveAttribute('data-phase', 'ready');
  await finale
    .getByRole('button', { name: '点亮生日烛光', exact: true })
    .click();
  await expect(finale).toHaveAttribute('data-phase', 'complete');
  await expect(finale.getByTestId('celebration-lights')).toHaveText('8 / 8');
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBe(0);
  expect((await currentSave(page)).chapter3).toMatchObject({
    celebrationCompleted: false,
    memorialMode: false,
  });
});

test('requires the final blessing to end, saves the finale, and revisits the globe and blessings', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const initial = prepareSave(7);
  await seed(page, initial);
  await continueGame(page);

  const crystal = page.getByTestId('crystal-chapter');
  const viewport = page.getByTestId('crystal-viewport');
  const finale = page.getByTestId('final-celebration');
  const memorial = page.getByTestId('memorial-archive');
  await expect(crystal).toBeVisible();
  await expect(viewport).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  await expect(page.getByTestId('crystal-delivered-count')).toHaveText('8 / 8');
  await expect(finale).toHaveCount(0);
  await expect(memorial).toHaveCount(0);

  await page.getByTestId('crystal-building-ice-lake-cabin').click();
  const watch = page.getByRole('button', { name: '观看祝福', exact: true });
  const dialog = page.getByTestId('crystal-blessing-dialog');
  const video = dialog.getByTestId('crystal-blessing-video');
  const status = dialog.getByTestId('crystal-blessing-status');

  await watch.click();
  await expect(video).not.toHaveAttribute('src');
  await video.evaluate((element: HTMLVideoElement) => {
    function pauseEarly() {
      if (element.currentTime < 0.5) return;
      element.removeEventListener('timeupdate', pauseEarly);
      element.pause();
    }
    element.addEventListener('timeupdate', pauseEarly);
  });
  await dialog
    .getByRole('button', { name: '播放祝福视频', exact: true })
    .click();
  await expect(status).toHaveAttribute('data-phase', 'paused', {
    timeout: 25_000,
  });
  expect(
    await video.evaluate((element: HTMLVideoElement) => element.ended),
  ).toBe(false);
  await dialog
    .getByRole('button', { name: '关闭祝福视频', exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(finale).toHaveCount(0);
  expect((await currentSave(page)).chapter3.videos[lastVideo]).toMatchObject({
    watched: false,
  });
  const checkpoint =
    (await currentSave(page)).chapter3.videos[lastVideo].resumeSeconds ?? 0;
  expect(checkpoint).toBeGreaterThan(0);

  await watch.click();
  await video.evaluate((element: HTMLVideoElement) => {
    element.addEventListener(
      'playing',
      () => {
        element.dataset.resumedAt = String(element.currentTime);
      },
      { once: true },
    );
  });
  await dialog.getByRole('button', { name: '继续播放', exact: true }).click();
  await expect(video).toHaveAttribute('data-resumed-at', /^\d/);
  const resumedAt = Number(await video.getAttribute('data-resumed-at'));
  expect(Math.abs(resumedAt - checkpoint)).toBeLessThan(0.35);
  await expect(status).toHaveAttribute('data-phase', 'ended', {
    timeout: 25_000,
  });
  expect(
    await video.evaluate((element: HTMLVideoElement) => element.ended),
  ).toBe(true);
  const afterLastVideo = await currentSave(page);
  expect(
    Object.values(afterLastVideo.chapter3.videos).every(
      ({ watched }) => watched,
    ),
  ).toBe(true);
  expect(afterLastVideo.chapter3.celebrationCompleted).toBe(false);
  await dialog
    .getByRole('button', { name: '关闭祝福视频', exact: true })
    .click();
  await expect(finale).toBeVisible();
  await expect(memorial).toHaveCount(0);

  await page.reload();
  await continueGame(page);
  await expect(finale).toBeVisible();
  const beforeFinishing = await currentSave(page);
  expect(beforeFinishing.chapter3.celebrationCompleted).toBe(false);
  expect(beforeFinishing.chapter3.memorialMode).toBe(false);

  const finish = finale.getByRole('button', {
    name: '保存并进入纪念模式',
    exact: true,
  });
  await expect(finish).toHaveCount(0);
  await expect(finale).toHaveAttribute('data-phase', 'ready');
  await expect(finale.getByTestId('celebration-lights')).toHaveText('0 / 8');
  await finale
    .getByRole('button', { name: '点亮生日烛光', exact: true })
    .click();
  await expect(finale).toHaveAttribute('data-phase', 'lighting');
  await expect(finish).toHaveCount(0);
  await expect(finale).toHaveAttribute('data-phase', 'complete');
  await expect(finale.getByTestId('celebration-lights')).toHaveText('8 / 8');
  await expect(finish).toBeEnabled();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBe(0);
  await capture(page, '01-celebration');
  await finish.click();
  await expect(memorial).toBeVisible();
  await expect(memorial.getByTestId(/^memorial-video-/)).toHaveCount(8);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBe(0);
  await capture(page, '02-memorial', true);

  const completed = await currentSave(page);
  expect(completed.chapter3).toMatchObject({
    celebrationCompleted: true,
    memorialMode: true,
  });
  expect(completed.chapter3.videos).toEqual(afterLastVideo.chapter3.videos);
  expect(completed.items).toEqual(initial.items);

  await page.reload();
  await continueGame(page);
  await expect(memorial).toBeVisible();
  await memorial
    .getByRole('button', { name: '回访水晶球', exact: true })
    .click();
  await expect(viewport).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  const version = await viewport
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => {
      const gl = canvas.getContext('webgl2');
      return gl?.getParameter(gl.VERSION) as string | undefined;
    });
  expect(version).toContain('WebGL 2.0');
  await expect(page.getByTestId('crystal-delivered-count')).toHaveText('8 / 8');
  await capture(page, '03-returned-globe');
  await crystal
    .getByRole('button', { name: '返回纪念模式', exact: true })
    .click();
  await expect(memorial).toBeVisible();

  await memorial.getByTestId('memorial-video-video-friend-01').click();
  await expect(video).not.toHaveAttribute('src');
  await dialog.getByRole('button', { name: '再看一次', exact: true }).click();
  await expect(status).toHaveAttribute('data-phase', 'playing', {
    timeout: 25_000,
  });
  await expect
    .poll(() =>
      video.evaluate((element: HTMLVideoElement) => element.currentTime),
    )
    .toBeGreaterThan(0.2);
  await capture(page, '04-replayed-blessing');
  await expect(status).toHaveAttribute('data-phase', 'ended', {
    timeout: 25_000,
  });
  await dialog
    .getByRole('button', { name: '关闭祝福视频', exact: true })
    .click();
  await expect(memorial).toBeVisible();
  const revisited = await currentSave(page);
  expect(revisited.chapter3).toEqual(completed.chapter3);
  expect(revisited.items).toEqual(completed.items);
  await expect(finale).toHaveCount(0);
});

test('does not accept a completed memorial flag without the required blessings', async ({
  page,
}) => {
  const forged = prepareSave(0);
  forged.chapter3.celebrationCompleted = true;
  forged.chapter3.memorialMode = true;
  await seed(page, forged);
  await continueGame(page);
  await expect(page.getByTestId('crystal-chapter')).toBeVisible();
  await expect(page.getByTestId('crystal-delivered-count')).toHaveText('8 / 8');
  await expect(page.getByTestId('final-celebration')).toHaveCount(0);
  await expect(page.getByTestId('memorial-archive')).toHaveCount(0);
  expect((await currentSave(page)).chapter3).toMatchObject({
    celebrationCompleted: false,
    memorialMode: false,
  });
});
