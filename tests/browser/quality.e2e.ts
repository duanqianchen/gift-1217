import { expect, test, type Page } from '@playwright/test';

function crystalStat(page: Page, name: string) {
  return page.locator(`[data-crystal-stat="${name}"]`);
}

async function readStat(page: Page, name: string) {
  const raw = await crystalStat(page, name).textContent();
  return Number.parseFloat(raw ?? '');
}

async function loadCrystal(page: Page) {
  const probe = page.locator('#crystal-ball');
  await probe.getByRole('button', { name: /加载 3D 水晶球/ }).tap();
  await expect(probe).toHaveAttribute('data-crystal-state', 'ready', {
    timeout: 25_000,
  });
  return probe;
}

test('activates a real WebGL2 scene and releases it across repeated opens', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('./?view=diagnostics');
  await expect(page.locator('#crystal-ball')).toHaveAttribute(
    'data-crystal-state',
    'idle',
  );
  await expect(page.locator('#media-quality-player')).not.toHaveAttribute(
    'src',
  );
  await expect(page.locator('main .winter-canvas canvas')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => innerWidth),
  );
  expect(
    requests.filter((url) =>
      /createCrystalScene.*\.js|quality-.*\.(?:mp4|webm)/i.test(url),
    ),
  ).toEqual([]);

  let stableGeometries: number | undefined;
  for (let cycle = 0; cycle < 3; cycle += 1) {
    const probe = await loadCrystal(page);
    const canvas = probe.locator('canvas');
    await expect(canvas).toHaveCount(1);
    const context = await canvas.evaluateHandle((node) =>
      (node as HTMLCanvasElement).getContext('webgl2'),
    );
    expect(
      await context.evaluate((gl) => gl?.getParameter(gl.VERSION)),
    ).toContain('WebGL 2.0');
    await expect.poll(() => readStat(page, 'frames')).toBeGreaterThan(0);
    await expect.poll(() => readStat(page, 'drawCalls')).toBeGreaterThan(0);
    await expect.poll(() => readStat(page, 'geometries')).toBeGreaterThan(0);
    const geometries = await readStat(page, 'geometries');
    stableGeometries ??= geometries;
    expect(geometries).toBe(stableGeometries);

    await probe.getByRole('button', { name: '释放 3D 资源' }).tap();
    await expect(probe).toHaveAttribute('data-crystal-state', 'released');
    await expect(canvas).toHaveCount(0);
    await expect
      .poll(() => context.evaluate((gl) => gl?.isContextLost()))
      .toBe(true);
    await context.dispose();
  }
  await expect(crystalStat(page, 'mounts')).toHaveText('3');
  await expect(crystalStat(page, 'releases')).toHaveText('3');
});

test('reports WebGL2 context loss and creates a working scene on retry', async ({
  page,
}) => {
  await page.goto('./?view=diagnostics');
  const probe = await loadCrystal(page);
  const canvas = probe.locator('canvas');
  const simulated = await canvas.evaluate((node) => {
    const extension = (node as HTMLCanvasElement)
      .getContext('webgl2')
      ?.getExtension('WEBGL_lose_context');
    extension?.loseContext();
    return Boolean(extension);
  });
  test.skip(
    !simulated,
    'This browser does not expose the WebGL context-loss test extension.',
  );
  await expect(probe).toHaveAttribute('data-crystal-state', 'context-lost');
  await expect(canvas).toHaveCount(0);
  await loadCrystal(page);
  await expect(canvas).toHaveCount(1);
  await expect.poll(() => readStat(page, 'drawCalls')).toBeGreaterThan(0);
});

test('supports camera controls, building lights and delivery', async ({
  page,
}) => {
  await page.goto('./?view=diagnostics');
  const probe = await loadCrystal(page);
  const start = await readStat(page, 'rotation');
  await probe.getByRole('button', { name: '向右旋转' }).press('Space');
  await expect.poll(() => readStat(page, 'rotation')).not.toBe(start);
  const distance = await readStat(page, 'zoom');
  await probe.getByRole('button', { name: '放大', exact: true }).tap();
  await expect.poll(() => readStat(page, 'zoom')).not.toBe(distance);

  const auto = probe.getByRole('button', { name: '自动运镜' });
  await auto.tap();
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  const beforeOrbit = await readStat(page, 'rotation');
  await expect.poll(() => readStat(page, 'rotation')).not.toBe(beforeOrbit);
  await auto.tap();
  await expect(auto).toHaveAttribute('aria-pressed', 'false');

  const inn = probe.locator('[data-crystal-building="inn"]');
  const workshop = probe.locator('[data-crystal-building="workshop"]');
  const workshopBefore = await workshop.getAttribute('aria-pressed');
  const innBefore = await inn.getAttribute('aria-pressed');
  await inn.tap();
  await expect(inn).toHaveAttribute(
    'aria-pressed',
    innBefore === 'true' ? 'false' : 'true',
  );
  expect(await workshop.getAttribute('aria-pressed')).toBe(workshopBefore);

  // A slow renderer must still advance delivery by elapsed time.
  await page.evaluate(() => {
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(() => callback(performance.now()), 350);
    window.cancelAnimationFrame = (frame) => window.clearTimeout(frame);
  });
  await probe.getByRole('button', { name: '交付道具' }).tap();
  await expect(probe.locator('[data-crystal-delivery="done"]')).toBeVisible({
    timeout: 5_000,
  });
});

test('handles a one-finger drag and two-finger pinch in mobile Chromium', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Multi-touch event injection is available through the Chromium DevTools protocol.',
  );
  await page.goto('./?view=diagnostics');
  const probe = await loadCrystal(page);
  const canvas = probe.locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Crystal canvas is outside the viewport');
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  const client = await page.context().newCDPSession(page);

  const start = await readStat(page, 'rotation');
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 0 }],
  });
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: x + 65, y, id: 0 }],
  });
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await expect.poll(() => readStat(page, 'rotation')).not.toBe(start);

  const zoom = await readStat(page, 'zoom');
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: x - 20, y, id: 0 },
      { x: x + 20, y, id: 1 },
    ],
  });
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: x - 55, y, id: 0 },
      { x: x + 55, y, id: 1 },
    ],
  });
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await expect.poll(() => readStat(page, 'zoom')).not.toBe(zoom);
  await client.detach();
});

test('plays selected high-bitrate media, reads a byte range and resumes after reload', async ({
  page,
  request,
}) => {
  const partial = await request.get('assets/demo/quality-avc.mp4', {
    headers: { Range: 'bytes=0-63' },
  });
  expect(partial.status()).toBe(206);
  expect(partial.headers()['content-range']).toMatch(/^bytes 0-63\/\d+$/);
  expect((await partial.body()).byteLength).toBe(64);

  await page.goto('./?view=diagnostics');
  const player = page.locator('#media-quality-player');
  const play = page.locator('#media-quality-play');
  await expect(player).not.toHaveAttribute('src');
  await play.tap();
  await expect
    .poll(() => player.evaluate((el) => (el as HTMLVideoElement).currentTime))
    .toBeGreaterThan(0.2);
  const info = await player.evaluate((el) => {
    const video = el as HTMLVideoElement;
    return {
      width: video.videoWidth,
      height: video.videoHeight,
      inline: video.playsInline,
      buffered: video.buffered.length,
    };
  });
  expect(info).toMatchObject({ width: 1920, height: 1080, inline: true });
  expect(info.buffered).toBeGreaterThan(0);
  await player.evaluate((el) => {
    const video = el as HTMLVideoElement;
    video.pause();
    video.currentTime = 2.4;
  });
  await expect
    .poll(() => player.evaluate((el) => (el as HTMLVideoElement).seeking))
    .toBe(false);
  await expect(page.locator('#media-quality-checkpoint')).toContainText(
    '2.4 秒',
  );
  await page.reload();
  await expect(player).not.toHaveAttribute('src');
  await player.evaluate((el) => {
    const video = el as HTMLVideoElement;
    video.addEventListener(
      'playing',
      () => {
        video.dataset.firstPlayingPosition = String(video.currentTime);
      },
      { once: true },
    );
  });
  await play.tap();
  await expect
    .poll(async () =>
      Number(await player.getAttribute('data-first-playing-position')),
    )
    .toBeGreaterThan(2.25);
  await expect(page.locator('#media-quality-status')).toHaveAttribute(
    'data-state',
    'ended',
    { timeout: 25_000 },
  );
});

test('reports media network failure and plays successfully on an explicit retry', async ({
  page,
}) => {
  const fixture = '**/assets/demo/quality-avc.mp4';
  await page.route(fixture, (route) => route.abort('failed'));
  await page.goto('./?view=diagnostics');
  await page.locator('#media-quality-play').tap();
  const status = page.locator('#media-quality-status');
  await expect(status).toHaveAttribute('data-state', 'error', {
    timeout: 25_000,
  });
  await page.unroute(fixture);
  await page.locator('#media-quality-play').tap();
  await expect
    .poll(() =>
      page
        .locator('#media-quality-player')
        .evaluate((el) => (el as HTMLVideoElement).currentTime),
    )
    .toBeGreaterThan(0.2);
});

test('keeps the quick playback fixture detached until the user starts it', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('./?view=diagnostics');
  await expect(page.locator('#test-video')).not.toHaveAttribute('src');
  expect(
    requests.some((url) => /\/assets\/demo\/playback\.mp4$/.test(url)),
  ).toBe(false);
  await page.getByRole('button', { name: '播放测试视频', exact: true }).tap();
  await expect
    .poll(() =>
      page
        .locator('#test-video')
        .evaluate((el) => (el as HTMLVideoElement).currentTime),
    )
    .toBeGreaterThan(0.1);
});
