import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, expect, webkit } from '@playwright/test';

const readProjectJson = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

const quests = readProjectJson('../src/features/town/content/quests.json');
const items = readProjectJson('../src/features/town/content/items.json');
const { spawn } = readProjectJson('../src/features/town/world/townMap.json');
const fixtureVideo = 'video-friend-01';
const sampleBytes = readFileSync(
  new URL('../public/assets/demo/quality-avc.mp4', import.meta.url),
).subarray(0, 64);

const save = {
  version: 2,
  chapter: 'crystal-ball',
  location: spawn,
  quests: Object.fromEntries(
    quests.map(({ id, steps }) => [
      id,
      {
        status: 'completed',
        stepIndex: steps.length,
        completedStepIds: steps.map(({ id: stepId }) => stepId),
      },
    ]),
  ),
  items: Object.fromEntries(
    items.map(({ id, videoId }) => [
      id,
      { obtained: true, delivered: videoId === fixtureVideo },
    ]),
  ),
  giftHouseUnlocked: true,
  passwordVerified: true,
  settings: { sound: false, reducedMotion: true },
  chapter3: { videos: {}, celebrationCompleted: false, memorialMode: false },
};

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error('Missing ' + name);
  return value;
}

function config() {
  const address = new URL(required('GIFT_DELIVERY_ORIGIN'));
  if (
    address.protocol !== 'https:' ||
    address.username ||
    address.password ||
    address.href !== address.origin + '/'
  ) {
    throw new Error('GIFT_DELIVERY_ORIGIN must be an HTTPS origin');
  }
  const credentials = JSON.parse(
    readFileSync(required('GIFT_DELIVERY_TEST_CREDENTIALS_FILE'), 'utf8'),
  );
  if (
    typeof credentials.username !== 'string' ||
    !credentials.username ||
    typeof credentials.password !== 'string' ||
    !credentials.password
  ) {
    throw new Error('The test credential file needs a username and password');
  }
  const assetId = process.env.GIFT_DELIVERY_TEST_ASSET_ID ?? 'fixture-01';
  const deniedAssetId =
    process.env.GIFT_DELIVERY_TEST_DENIED_ASSET_ID ?? 'fixture-02';
  assert.notEqual(deniedAssetId, assetId);
  const engine = process.env.GIFT_DELIVERY_BROWSER ?? 'both';
  assert(['chromium', 'webkit', 'both'].includes(engine));
  return {
    origin: address.origin,
    credentials,
    assetId,
    deniedAssetId,
    rawObjectUrl: required('GIFT_DELIVERY_TEST_RAW_OBJECT_URL'),
    allowLocalCertificate: ['localhost', '127.0.0.1', '[::1]'].includes(
      address.hostname,
    ),
    engine,
  };
}

function redactedMessage(error, credentials) {
  let message = error instanceof Error ? error.message : 'Test failed';
  for (const secret of Object.values(credentials ?? {})) {
    if (typeof secret !== 'string' || !secret) continue;
    message = message.replaceAll(secret, '[credential]');
    message = message.replaceAll(encodeURIComponent(secret), '[credential]');
  }
  return message
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[url]')
    .replace(/([?&](?:signature|ticket)=)[^&\s"'<>]+/gi, '$1[redacted]');
}

async function authenticate(page, credentials) {
  await page.getByLabel('账号', { exact: true }).fill(credentials.username);
  await page.getByLabel('密码', { exact: true }).fill(credentials.password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByTestId('town-menu').waitFor();
}

function validateSignedUrl(value, origin) {
  const url = new URL(value);
  assert(url.origin === origin && url.pathname.startsWith('/media/'));
  assert(url.searchParams.has('signature'));
  assert(Number(url.searchParams.get('expires')) > Date.now() / 1000);
  return url;
}

async function expireNextPlaybackGrant(page, assetId, marker) {
  await page.evaluate(
    ({ asset, elementMarker }) => {
      const fetchOriginal = window.fetch;
      window.fetch = async (...arguments_) => {
        const response = await fetchOriginal(...arguments_);
        const options = arguments_[1];
        const input = arguments_[0];
        const url = new URL(
          typeof input === 'string' || input instanceof URL ? input : input.url,
          location.href,
        );
        if (
          url.origin !== location.origin ||
          url.pathname !== '/api/blessings' ||
          !response.ok ||
          typeof options?.body !== 'string' ||
          JSON.parse(options.body).assetId !== asset
        )
          return response;

        window.fetch = fetchOriginal;
        const { url: granted } = await response.clone().json();
        const expiry =
          Number(new URL(granted).searchParams.get('expires')) * 1000;
        const delay = expiry + 250 - Date.now();
        if (!Number.isFinite(delay) || delay < 0 || delay > 8500) {
          throw new Error('Use a short signature lifetime for the smoke test');
        }
        // Hold the real response until its signature expires. The native player and
        // API still make their normal network requests against the running services.
        document.querySelector(elementMarker).dataset.expiredGrant = granted;
        await new Promise((finish) => setTimeout(finish, delay));
        return response;
      };
    },
    { asset: assetId, elementMarker: marker },
  );
}

async function check(engine, options, settings) {
  const { origin, credentials, assetId, deniedAssetId, rawObjectUrl } =
    settings;
  const browser = await engine.launch(options);
  try {
    const contextOptions = {
      baseURL: origin,
      ignoreHTTPSErrors: settings.allowLocalCertificate,
      viewport: { width: 1100, height: 780 },
    };
    const viewer = await browser.newContext(contextOptions);
    const otherViewer = await browser.newContext(contextOptions);
    const anonymous = await browser.newContext(contextOptions);
    const page = await viewer.newPage();
    const anonymousHttp = anonymous.request;
    const viewerHttp = viewer.request;
    const identityHeaders = { origin };
    const byteHeaders = { range: 'bytes=0-63' };
    const statuses = {};
    let playbackGrants = 0;
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        new URL(request.url()).pathname === '/api/blessings'
      )
        playbackGrants++;
    });

    async function status(client, method, url, options) {
      return (
        await client[method](url, { maxRedirects: 0, ...options })
      ).status();
    }

    statuses.anonymousRoot = await status(anonymousHttp, 'get', '/');
    assert([302, 303, 401].includes(statuses.anonymousRoot));
    statuses.rawStorage = await status(anonymousHttp, 'get', rawObjectUrl, {
      headers: byteHeaders,
    });
    assert([401, 403].includes(statuses.rawStorage));

    statuses.anonymousGrant = await status(
      anonymousHttp,
      'post',
      '/api/blessings',
      { headers: identityHeaders, data: { assetId } },
    );
    assert.equal(statuses.anonymousGrant, 401);

    statuses.invalidLogin = await status(anonymousHttp, 'post', '/login', {
      headers: identityHeaders,
      form: {
        username: credentials.username,
        password: credentials.password + '-invalid',
      },
    });
    assert.equal(statuses.invalidLogin, 401);

    await page.goto('/');
    await authenticate(page, credentials);
    await expect(page.getByRole('link', { name: '退出登录' })).toHaveAttribute(
      'href',
      '/logout',
    );
    await expect(
      page.getByRole('link', { name: '公开设备诊断' }),
    ).toHaveAttribute(
      'href',
      'https://duanqianchen.github.io/gift-1217/?view=diagnostics',
    );
    const session = (await viewer.cookies()).find((cookie) =>
      cookie.name.startsWith('__Host-'),
    );
    assert(session?.httpOnly && session.secure && session.path === '/');
    assert(['Lax', 'Strict'].includes(session.sameSite));

    const html = await viewerHttp.get('/');
    assert.equal(html.status(), 200);
    assert.match(html.headers()['cache-control'] ?? '', /no-store/);
    const script = (await html.text()).match(
      /\bsrc="(\/assets\/[^"]+\.js)"/,
    )?.[1];
    assert(script, 'Could not find the protected entry script');
    statuses.anonymousScript = await status(anonymousHttp, 'get', script);
    assert.equal(statuses.anonymousScript, 401);
    statuses.anonymousPortrait = await status(
      anonymousHttp,
      'get',
      '/assets/town/portraits/friend-01.png',
    );
    assert.equal(statuses.anonymousPortrait, 401);
    statuses.deniedAsset = await status(viewerHttp, 'post', '/api/blessings', {
      headers: identityHeaders,
      data: { assetId: deniedAssetId },
    });
    assert.equal(statuses.deniedAsset, 403);
    statuses.foreignOrigin = await status(
      viewerHttp,
      'post',
      '/api/blessings',
      {
        headers: { origin: 'https://other.example.test' },
        data: { assetId },
      },
    );
    assert.equal(statuses.foreignOrigin, 403);

    const otherPage = await otherViewer.newPage();
    await otherPage.goto('/');
    await authenticate(otherPage, credentials);

    const granted = await viewerHttp.post('/api/blessings', {
      headers: identityHeaders,
      data: { assetId },
    });
    assert.equal(granted.status(), 200);
    assert.match(granted.headers()['cache-control'] ?? '', /no-store/);
    const signed = validateSignedUrl((await granted.json()).url, origin);
    const wrong = new URL(signed);
    const originalSignature = wrong.searchParams.get('signature');
    wrong.searchParams.set(
      'signature',
      originalSignature.slice(0, -1) +
        (originalSignature.endsWith('0') ? '1' : '0'),
    );
    const [part, mismatchedSession, noSession, tampered] = await Promise.all([
      viewerHttp.get(signed.href, { headers: byteHeaders }),
      status(otherViewer.request, 'get', signed.href, { headers: byteHeaders }),
      status(anonymousHttp, 'get', signed.href, { headers: byteHeaders }),
      status(viewerHttp, 'get', wrong.href, { headers: byteHeaders }),
    ]);
    statuses.part = part.status();
    statuses.mismatchedSession = mismatchedSession;
    statuses.noSession = noSession;
    statuses.tampered = tampered;
    assert.equal(statuses.part, 206);
    assert.equal(statuses.mismatchedSession, 403);
    assert.equal(statuses.noSession, 401);
    assert.equal(statuses.tampered, 403);
    assert.match(part.headers()['content-range'] ?? '', /^bytes 0-63\/\d+$/);
    assert.equal(part.headers()['content-type'], 'video/mp4');
    assert((await part.body()).equals(sampleBytes));

    await page.evaluate((state) => {
      localStorage.setItem('gift-1217:town-save', JSON.stringify(state));
    }, save);
    await page.reload();
    await page.getByRole('button', { name: '继续游戏', exact: true }).click();
    const globe = page.getByTestId('crystal-viewport');
    await expect(globe).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    await page.getByTestId('crystal-building-cafe').click();

    const watch = page.getByRole('button', { name: '观看祝福', exact: true });
    const dialog = page.getByTestId('crystal-blessing-dialog');
    const player = page.getByTestId('crystal-blessing-video');
    const phase = page.getByTestId('crystal-blessing-status');
    const click = (name) =>
      dialog.getByRole('button', { name, exact: true }).click();
    const progress = () =>
      page.evaluate((id) => {
        const state = JSON.parse(localStorage.getItem('gift-1217:town-save'));
        return state.chapter3.videos[id];
      }, fixtureVideo);

    await watch.click();
    await expect(player).not.toHaveAttribute('src');
    assert.equal(playbackGrants, 0);
    await click('播放祝福视频');
    await expect(phase).toHaveAttribute('data-phase', 'playing', {
      timeout: 35_000,
    });
    await page.waitForFunction(
      () => document.querySelector('video').currentTime > 2,
    );
    const nativeUrl = validateSignedUrl(
      await player.getAttribute('src'),
      origin,
    );
    await player.evaluate((element) => element.pause());
    await click('关闭祝福视频');
    const saved = (await progress()).resumeSeconds;
    assert(saved > 2 && saved < 5);
    await page.reload();
    await page.getByRole('button', { name: '继续游戏', exact: true }).click();
    await expect(globe).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    await page.getByTestId('crystal-building-cafe').click();
    assert.equal((await progress()).resumeSeconds, saved);

    await watch.click();
    await expect(player).not.toHaveAttribute('src');
    assert.equal(playbackGrants, 1);
    await expireNextPlaybackGrant(
      page,
      assetId,
      '[data-testid="crystal-blessing-video"]',
    );
    await click('继续播放');
    await expect(phase).toHaveAttribute('data-phase', /^(error|paused)$/, {
      timeout: 30_000,
    });
    if ((await phase.getAttribute('data-phase')) === 'paused') {
      await click('继续播放');
    }
    await expect(phase).toHaveAttribute('data-phase', 'error', {
      timeout: 30_000,
    });
    const expiredGrant = await player.evaluate((element) => {
      const value = element.dataset.expiredGrant;
      delete element.dataset.expiredGrant;
      return value;
    });
    assert(expiredGrant);
    assert(
      Number(new URL(expiredGrant).searchParams.get('expires')) <=
        Date.now() / 1000,
    );
    statuses.expired = await status(viewerHttp, 'get', expiredGrant, {
      headers: byteHeaders,
    });
    assert.equal(statuses.expired, 403);
    assert.equal((await progress()).resumeSeconds, saved);
    assert.equal(playbackGrants, 2);

    await player.evaluate((element) => {
      element.addEventListener(
        'playing',
        () => {
          element.dataset.firstPlayback = String(element.currentTime);
        },
        { once: true },
      );
    });
    await click('重试播放');
    await expect(phase).toHaveAttribute('data-phase', 'playing', {
      timeout: 35_000,
    });
    const firstPlayback = Number(
      await player.getAttribute('data-first-playback'),
    );
    assert(Math.abs(firstPlayback - saved) <= 0.25);
    assert.equal(await player.evaluate((element) => element.videoWidth), 1920);
    const replacement = validateSignedUrl(
      await player.getAttribute('src'),
      origin,
    );
    assert(
      replacement.href !== expiredGrant && replacement.href !== nativeUrl.href,
    );
    assert.equal(playbackGrants, 3);
    await expect(phase).toHaveAttribute('data-phase', 'ended', {
      timeout: 35_000,
    });
    assert.deepEqual(await progress(), {
      unlocked: true,
      watched: true,
      resumeSeconds: 0,
    });
    assert.equal(
      await page.evaluate(() =>
        /[?&]signature=/.test(JSON.stringify(localStorage)),
      ),
      false,
    );

    statuses.logout = await status(viewerHttp, 'post', '/logout', {
      headers: identityHeaders,
    });
    assert.equal(statuses.logout, 303);
    statuses.afterLogoutMedia = await status(
      viewerHttp,
      'get',
      replacement.href,
      {
        headers: byteHeaders,
      },
    );
    assert.equal(statuses.afterLogoutMedia, 401);
    statuses.afterLogoutScript = await status(viewerHttp, 'get', script);
    assert.equal(statuses.afterLogoutScript, 401);

    console.log(
      JSON.stringify({
        engine: engine.name(),
        browser: browser.version(),
        statuses,
        secureSession: true,
        originalPrefix: true,
        widths: [1920, 1080],
        savedSeconds: saved,
        resumedSeconds: firstPlayback,
        watchedToEnd: true,
        playbackGrants,
        signedAddressPersisted: false,
      }),
    );
  } finally {
    await browser.close();
  }
}

let settings;
try {
  settings = config();
  if (settings.engine !== 'webkit') {
    await check(chromium, { channel: 'chrome' }, settings);
  }
  if (settings.engine !== 'chromium') await check(webkit, undefined, settings);
} catch (error) {
  console.error(redactedMessage(error, settings?.credentials));
  process.exitCode = 1;
}
