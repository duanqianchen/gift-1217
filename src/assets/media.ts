export type MediaRef =
  { access: 'public'; path: string } | { access: 'private'; assetId: string };

// The implementation must authenticate the viewer and authorize the asset on the server.
export interface PrivateMediaProvider {
  resolve(assetId: string): Promise<string>;
}

export function publicAssetUrl(path: string): string {
  if (!path.split('/').every((part) => /^[a-z\d][a-z\d._-]*$/i.test(part))) {
    throw new Error('Expected a relative demo asset path');
  }
  return `${import.meta.env.BASE_URL}assets/demo/${path}`;
}

export async function resolveMediaUrl(
  media: MediaRef,
  privateProvider?: PrivateMediaProvider,
): Promise<string> {
  if (media.access === 'public') return publicAssetUrl(media.path);
  if (!privateProvider)
    throw new Error('Private media requires an authorized provider');

  const url = await privateProvider.resolve(media.assetId);
  const message =
    'Private media requires an absolute HTTPS URL without embedded credentials';
  if (!/^https:\/\//i.test(url)) throw new Error(message);
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(message);
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error(message);
  }
  return url;
}
