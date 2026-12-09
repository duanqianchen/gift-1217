import friendData from './friends.json';

export interface FriendConfig {
  id: string;
  name: string;
  portraitAssetId: string | null;
}

function isFriend(record: unknown): record is FriendConfig {
  return (
    typeof record === 'object' &&
    record !== null &&
    'id' in record &&
    typeof record.id === 'string' &&
    record.id.trim().length > 0 &&
    'name' in record &&
    typeof record.name === 'string' &&
    record.name.trim().length > 0 &&
    'portraitAssetId' in record &&
    (record.portraitAssetId === null ||
      (typeof record.portraitAssetId === 'string' &&
        record.portraitAssetId.trim().length > 0))
  );
}

export function parseFriends(data: unknown): readonly FriendConfig[] {
  if (!Array.isArray(data) || data.length !== 8) {
    throw new Error('Expected eight friend records');
  }
  if (!data.every(isFriend)) {
    throw new Error('Invalid friend record');
  }
  if (new Set(data.map(({ id }) => id)).size !== data.length) {
    throw new Error('Friend IDs must be unique');
  }
  return data;
}

export const friends = parseFriends(friendData);
