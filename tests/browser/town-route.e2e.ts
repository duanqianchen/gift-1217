import { expect, test } from '@playwright/test';

test('offers recovery when the game code cannot load', async ({ page }) => {
  const townChunk = (url: URL) =>
    /\/TownGame(?:-[\w-]+\.js|\.tsx)$/.test(url.pathname);
  await page.route(townChunk, (route) => route.abort('failed'));
  await page.goto('./');
  await expect(page.getByTestId('town-route-error')).toBeVisible({
    timeout: 4_000,
  });
  await expect(page.getByRole('link', { name: '设备诊断' })).toBeVisible();
  await page.unroute(townChunk);
  await page.getByRole('button', { name: '刷新页面' }).click();
  await expect(page.getByRole('button', { name: '开始新游戏' })).toBeVisible();
});
