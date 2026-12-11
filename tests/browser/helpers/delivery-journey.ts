import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { crystalChapterBuildings } from '../../../src/features/crystal-ball/crystalBuildings';
import { TOWN_SAVE_KEY, type TownSave } from '../../../src/features/town/core';

type Reward = { id: string; name: string; videoId: string };

async function readProgress(page: Page): Promise<TownSave> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) throw new Error('The full-journey save is missing');
    return JSON.parse(raw) as TownSave;
  }, TOWN_SAVE_KEY);
}

async function capture(page: Page, filename: string, fullPage = false) {
  const directory = process.env.GIFT_TOWN_SCREENSHOTS;
  if (
    !directory ||
    page.context().browser()?.browserType().name() !== 'chromium'
  )
    return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: join(directory, filename + '.png'),
    animations: 'disabled',
    fullPage,
  });
}

export async function finishDeliveryJourney(
  page: Page,
  itemsByFriendId: readonly Reward[],
) {
  const crystal = page.getByTestId('crystal-chapter');
  const globe = page.getByTestId('crystal-viewport');
  const count = page.getByTestId('crystal-delivered-count');
  const finale = page.getByTestId('final-celebration');
  const archive = page.getByTestId('memorial-archive');
  const dialog = page.getByTestId('crystal-blessing-dialog');
  const video = dialog.getByTestId('crystal-blessing-video');
  const status = dialog.getByTestId('crystal-blessing-status');
  const resume = () =>
    page.getByRole('button', { name: '继续游戏', exact: true }).click();

  let sampleRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('/quality-avc.mp4')) {
      sampleRequests++;
    }
  });

  await expect(globe).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  await expect(count).toHaveText('0 / 8');
  expect((await readProgress(page)).chapter3.videos).toEqual({});
  const webglVersion = await globe
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => {
      const gl = canvas.getContext('webgl2');
      return gl?.getParameter(gl.VERSION) as string | undefined;
    });
  expect(webglVersion).toContain('WebGL 2.0');

  expect(itemsByFriendId).toHaveLength(crystalChapterBuildings.length);
  const crystalStops = crystalChapterBuildings.map((building, index) => ({
    ...building,
    item: itemsByFriendId[index],
  }));

  for (const [
    index,
    { id: buildingId, label, item },
  ] of crystalStops.entries()) {
    await test.step(`交付 ${item.name} · ${label}`, async () => {
      const building = page.getByTestId('crystal-building-' + buildingId);
      await building.click();
      await page
        .getByRole('button', { name: '交付' + item.name, exact: true })
        .click();
      await expect(building).toHaveAttribute('data-lit', 'true', {
        timeout: 40_000,
      });
      await expect(count).toHaveText(`${index + 1} / 8`);
      const save = await readProgress(page);
      expect(save.items[item.id]).toEqual({ obtained: true, delivered: true });
      expect(save.chapter3.videos[item.videoId]).toMatchObject({
        unlocked: true,
        watched: false,
      });
      expect(Object.keys(save.chapter3.videos)).toHaveLength(index + 1);
    });
  }
  expect(sampleRequests).toBe(0);
  await expect(finale).toHaveCount(0);
  await globe.scrollIntoViewIfNeeded();
  await capture(page, '09-eight-deliveries');

  await page.reload();
  await resume();
  await expect(globe).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  await expect(count).toHaveText('8 / 8');

  for (const [
    index,
    { id: buildingId, label, item },
  ] of crystalStops.entries()) {
    await test.step(`正常播完 ${item.videoId} · ${label}`, async () => {
      await page.getByTestId('crystal-building-' + buildingId).click();
      const requestsBefore = sampleRequests;
      await page.getByRole('button', { name: '观看祝福', exact: true }).click();
      await expect(video).not.toHaveAttribute('src');
      expect(sampleRequests).toBe(requestsBefore);
      await dialog
        .getByRole('button', { name: '播放祝福视频', exact: true })
        .click();
      if (index === 0) {
        await expect(status).toHaveAttribute('data-phase', 'playing', {
          timeout: 40_000,
        });
        await capture(page, '10-native-video');
      }
      await expect(status).toHaveAttribute('data-phase', 'ended', {
        timeout: 40_000,
      });
      const playback = await video.evaluate((element: HTMLVideoElement) => ({
        ended: element.ended,
        width: element.videoWidth,
        height: element.videoHeight,
        rate: element.playbackRate,
        currentTime: element.currentTime,
        duration: element.duration,
      }));
      expect(playback).toEqual({
        ended: true,
        width: 1920,
        height: 1080,
        rate: 1,
        currentTime: 8,
        duration: 8,
      });
      const save = await readProgress(page);
      expect(save.chapter3.videos[item.videoId].watched).toBe(true);
      expect(
        Object.values(save.chapter3.videos).filter((entry) => entry.watched),
      ).toHaveLength(index + 1);
      expect(save.chapter3.celebrationCompleted).toBe(false);
      await expect(finale).toHaveCount(0);
      await dialog
        .getByRole('button', { name: '关闭祝福视频', exact: true })
        .click();
      if (index < 7) {
        await expect(crystal).toBeVisible();
        await expect(finale).toHaveCount(0);
      }
    });
  }

  await test.step('保存庆典并从原进度恢复纪念相册', async () => {
    await expect(finale).toHaveAttribute('data-phase', 'ready');
    await finale
      .getByRole('button', { name: '点亮生日烛光', exact: true })
      .click();
    await expect(finale).toHaveAttribute('data-phase', 'complete');
    await expect(finale.getByTestId('celebration-lights')).toHaveText('8 / 8');
    await capture(page, '11-celebration');
    await finale
      .getByRole('button', { name: '保存并进入纪念模式', exact: true })
      .click();
    await expect(archive).toBeVisible();
    await expect(archive.getByTestId(/^memorial-video-/)).toHaveCount(8);
    await capture(page, '12-memorial', true);
    const completed = await readProgress(page);
    expect(completed.chapter3).toMatchObject({
      celebrationCompleted: true,
      memorialMode: true,
    });

    await page.reload();
    await resume();
    await expect(archive).toBeVisible();
    await archive
      .getByRole('button', { name: '回访水晶球', exact: true })
      .click();
    await expect(globe).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    await expect(count).toHaveText('8 / 8');
    await crystal
      .getByRole('button', { name: '返回纪念模式', exact: true })
      .click();
    await expect(archive).toBeVisible();
    await archive
      .getByTestId('memorial-video-' + crystalStops[0].item.videoId)
      .click();
    await expect(video).not.toHaveAttribute('src');
    await dialog.getByRole('button', { name: '再看一次', exact: true }).click();
    await expect(status).toHaveAttribute('data-phase', 'ended', {
      timeout: 40_000,
    });
    await dialog
      .getByRole('button', { name: '关闭祝福视频', exact: true })
      .click();
    await expect(archive).toBeVisible();
    const revisited = await readProgress(page);
    expect(revisited.chapter3).toEqual(completed.chapter3);
    expect(revisited.items).toEqual(completed.items);
  });

  console.info(
    JSON.stringify({
      verdict: 'passed',
      browser: page.context().browser()?.version(),
      clearedAtStart: true,
      quests: Object.values((await readProgress(page)).quests).length,
      delivered: crystalStops.length,
      videosEndedAtNormalSpeed: crystalStops.length,
      memorialReplayEnded: true,
      webglVersion,
    }),
  );
}
