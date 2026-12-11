import {
  publicAssetUrl,
  type MediaRef,
  type PrivateMediaProvider,
} from '../../../assets/media';
import items from '../../town/content/items.json';
import configuration from './blessings.json';

const identifier = /^[a-z0-9][a-z0-9_-]*$/i;

export function validateBlessingMedia(
  value: unknown,
): ReadonlyMap<string, MediaRef> {
  if (!Array.isArray(value)) throw new Error('Invalid blessing media catalog');
  const catalog = new Map<string, MediaRef>();
  for (const entry of value as unknown[]) {
    if (!entry || typeof entry !== 'object')
      throw new Error('Invalid media entry');
    const record = entry as Record<string, unknown>;
    const { videoId, access, path, assetId } = record;
    if (typeof videoId !== 'string' || !identifier.test(videoId))
      throw new Error('Invalid video ID');
    if (catalog.has(videoId))
      throw new Error('Found duplicate blessing video ID');
    if (access === 'public' && typeof path === 'string') {
      publicAssetUrl(path);
      catalog.set(videoId, { access, path });
    } else if (
      access === 'private' &&
      typeof assetId === 'string' &&
      identifier.test(assetId)
    ) {
      catalog.set(videoId, { access, assetId });
    } else {
      throw new Error('Invalid media source');
    }
  }
  return catalog;
}

let entries: ReadonlyMap<string, MediaRef>;
try {
  entries = validateBlessingMedia(configuration);
  if (
    entries.size !== items.length ||
    items.some(({ videoId }) => !entries.has(videoId))
  ) {
    throw new Error('Blessing media IDs must match the town rewards');
  }
} catch {
  // A disabled video catalog should never block the playable three-dimensional chapter.
  entries = new Map();
}

export function blessingMediaFor(videoId: string): MediaRef | undefined {
  return entries.get(videoId);
}

export function createBlessingProvider(
  endpoint: string | undefined,
): PrivateMediaProvider | undefined {
  if (!endpoint) return;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return;
  return {
    async resolve(assetId) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 12_000);
      try {
        const response = await fetch(url, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ assetId }),
          cache: 'no-store',
          signal: abort.signal,
        });
        if (!response.ok) throw new Error('Media authorization failed');
        const body: unknown = await response.json();
        if (
          !body ||
          typeof body !== 'object' ||
          !('url' in body) ||
          typeof body.url !== 'string'
        ) {
          throw new Error('Invalid media authorization response');
        }
        return body.url;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
