import { describe, expect, it } from 'vitest';
import { friends, parseFriends } from '../src/config/friends';

describe('friend configuration', () => {
  it('reads all eight synthetic friends from JSON with unique IDs', () => {
    expect(friends.map(({ id }) => id)).toEqual([
      'friend-a',
      'friend-b',
      'friend-c',
      'friend-d',
      'friend-e',
      'friend-f',
      'friend-g',
      'friend-h',
    ]);
    expect(
      friends.every(
        ({ name, portraitAssetId }) => name && portraitAssetId === null,
      ),
    ).toBe(true);
  });

  it('rejects an incomplete roster', () => {
    expect(() => parseFriends(friends.slice(1))).toThrow(/eight/i);
  });

  it('rejects duplicate friend IDs', () => {
    expect(() => parseFriends([...friends.slice(1), friends[1]])).toThrow(
      /unique/i,
    );
  });

  it('rejects an incomplete record', () => {
    expect(() =>
      parseFriends([...friends.slice(1), { id: 'invalid' }]),
    ).toThrow(/record/i);
  });
});
