import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveMediaUrl, type MediaRef } from '../../../assets/media';
import items from '../../town/content/items.json';
import {
  blessingMediaFor,
  createBlessingProvider,
  validateBlessingMedia,
} from './blessingMedia';

const accessEndpoint = 'https://auth.example.test/api/blessing-access';
const signedUrl = 'https://media.example.test/video.mp4?signature=synthetic-a';
const privateBlessing: MediaRef = { access: 'private', assetId: 'blessing-01' };

describe('blessing media catalog', () => {
  it('finds an original synthetic sample for each of the eight earned video IDs', async () => {
    expect(new Set(items.map(({ videoId }) => videoId)).size).toBe(8);
    for (const { videoId } of items) {
      const media = blessingMediaFor(videoId);
      expect(media).toBeDefined();
      if (media) {
        await expect(resolveMediaUrl(media)).resolves.toBe(
          `${import.meta.env.BASE_URL}assets/demo/quality-avc.mp4`,
        );
      }
    }
    expect(blessingMediaFor('unknown-video')).toBeUndefined();
  });

  it('keeps private entries as opaque IDs and requires a provider', async () => {
    const catalog = validateBlessingMedia([
      { videoId: 'video-friend-01', ...privateBlessing },
    ]);
    const media = catalog.get('video-friend-01');
    if (!media) throw new Error('Missing private media');
    expect(media).toEqual(privateBlessing);
    await expect(resolveMediaUrl(media)).rejects.toThrow('authorized provider');
  });

  it('rejects duplicate video IDs, private URLs in configuration, and invalid demo paths', () => {
    const sample = {
      videoId: 'video-friend-01',
      access: 'public',
      path: 'quality-avc.mp4',
    };
    expect(() => validateBlessingMedia([sample, sample])).toThrow('duplicate');
    expect(() =>
      validateBlessingMedia([{ ...sample, path: '../private.mp4' }]),
    ).toThrow();
    expect(() =>
      validateBlessingMedia([
        {
          videoId: 'video-friend-01',
          access: 'private',
          assetId: 'https://media.example.test/relationship.mp4?token=demo',
        },
      ]),
    ).toThrow();
  });
});

describe('controlled blessing media provider', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the current viewer session and looks up a new URL on each playback request', async () => {
    const renewedUrl =
      'https://media.example.test/video.mp4?signature=synthetic-b';
    const fetchMedia = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ url: signedUrl }))
      .mockResolvedValueOnce(Response.json({ url: renewedUrl }));
    vi.stubGlobal('fetch', fetchMedia);
    const provider = createBlessingProvider(accessEndpoint);

    await expect(resolveMediaUrl(privateBlessing, provider)).resolves.toBe(
      signedUrl,
    );
    await expect(resolveMediaUrl(privateBlessing, provider)).resolves.toBe(
      renewedUrl,
    );
    expect(fetchMedia).toHaveBeenCalledTimes(2);
    for (const [input, init] of fetchMedia.mock.calls) {
      expect(String(input)).toBe(accessEndpoint);
      expect(init).toMatchObject({
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: privateBlessing.assetId }),
        cache: 'no-store',
        signal: expect.any(AbortSignal),
      });
    }
  });

  it.each([401, 403])(
    'denies a response with HTTP %s even if it contains a URL',
    async (status) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn<typeof fetch>()
          .mockResolvedValue(Response.json({ url: signedUrl }, { status })),
      );
      await expect(
        resolveMediaUrl(
          privateBlessing,
          createBlessingProvider(accessEndpoint),
        ),
      ).rejects.toThrow('Media authorization failed');
    },
  );

  it.each([
    { body: {}, error: /invalid media authorization response/i },
    { body: { url: 123 }, error: /invalid media authorization response/i },
    { body: { url: 'http://media.example.test/file' }, error: /HTTPS/i },
    {
      body: { url: 'https://user:passwd@media.example.test/file' },
      error: /HTTPS/i,
    },
  ])(
    'rejects malformed or unsafe authorization payload $body',
    async ({ body, error }) => {
      vi.stubGlobal(
        'fetch',
        vi.fn<typeof fetch>().mockResolvedValue(Response.json(body)),
      );
      await expect(
        resolveMediaUrl(
          privateBlessing,
          createBlessingProvider(accessEndpoint),
        ),
      ).rejects.toThrow(error);
    },
  );

  it.each([
    undefined,
    '/api/blessing-access',
    'http://auth.example.test/api/blessing-access',
    'https://user:passwd@auth.example.test/api/blessing-access',
  ])(
    'ignores unset, relative or unsafe endpoint %s without sending a request',
    (endpoint) => {
      const fetchMedia = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMedia);
      expect(createBlessingProvider(endpoint)).toBeUndefined();
      expect(fetchMedia).not.toHaveBeenCalled();
    },
  );
});
