import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicAssetUrl, resolveMediaUrl } from '../src/assets/media';

afterEach(() => vi.unstubAllEnvs());

describe('media URL resolution', () => {
  it('resolves public assets relative to both a repository subpath and root hosting', () => {
    vi.stubEnv('BASE_URL', '/gift-1217/');
    expect(publicAssetUrl('playback.mp4')).toBe(
      '/gift-1217/assets/demo/playback.mp4',
    );
    vi.stubEnv('BASE_URL', '/');
    expect(publicAssetUrl('playback.mp4')).toBe('/assets/demo/playback.mp4');
  });

  it.each([
    '../private.mp4',
    '/private.mp4',
    'https://example.com/file',
    '%2e%2e/private.mp4',
  ])('rejects unsafe public paths such as %s', (path) =>
    expect(() => publicAssetUrl(path)).toThrow(/relative/i),
  );

  it('does not resolve private assets without an explicitly supplied provider', async () => {
    await expect(
      resolveMediaUrl({ access: 'private', assetId: 'portrait-a' }),
    ).rejects.toThrow(/provider/i);
  });

  it('accepts an absolute HTTPS URL from an authorized provider', async () => {
    const resolve = vi.fn(
      async () => 'https://media.example.com/photo?temporary=1',
    );
    await expect(
      resolveMediaUrl(
        { access: 'private', assetId: 'portrait-a' },
        { resolve },
      ),
    ).resolves.toBe('https://media.example.com/photo?temporary=1');
    expect(resolve).toHaveBeenCalledWith('portrait-a');
  });

  it.each([
    'https:media.example.com/photo',
    'http://media.example.com/photo',
    '//media.example.com/photo',
    'https://name:password@example.com/photo',
  ])(
    'rejects insecure or credential-bearing provider URLs such as %s',
    async (url) => {
      await expect(
        resolveMediaUrl(
          { access: 'private', assetId: 'portrait-a' },
          { resolve: async () => url },
        ),
      ).rejects.toThrow(/HTTPS/i);
    },
  );
});
