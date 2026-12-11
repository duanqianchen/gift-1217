import { describe, expect, it } from 'vitest';
import {
  resolveMediaUrl,
  type PrivateMediaProvider,
} from '../../../assets/media';
import items from '../../town/content/items.json';
import { blessingMediaFor, validateBlessingMedia } from './blessingMedia';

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

  it('keeps private entries as opaque IDs and resolves fresh HTTPS URLs on request', async () => {
    const catalog = validateBlessingMedia([
      { videoId: 'video-friend-01', access: 'private', assetId: 'blessing-01' },
    ]);
    const media = catalog.get('video-friend-01');
    if (!media) throw new Error('Missing private media');
    await expect(resolveMediaUrl(media)).rejects.toThrow('authorized provider');
    const signedUrls = [
      'https://media.example.test/original.mp4?ticket=first',
      'https://media.example.test/original.mp4?ticket=second',
    ];
    const provider: PrivateMediaProvider = {
      resolve(assetId) {
        expect(assetId).toBe('blessing-01');
        return Promise.resolve(signedUrls.shift() ?? '');
      },
    };
    await expect(resolveMediaUrl(media, provider)).resolves.toBe(
      'https://media.example.test/original.mp4?ticket=first',
    );
    await expect(resolveMediaUrl(media, provider)).resolves.toBe(
      'https://media.example.test/original.mp4?ticket=second',
    );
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
