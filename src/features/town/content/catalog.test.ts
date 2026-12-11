import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import dialogues from './dialogues.json';
import friends from './friends.json';
import items from './items.json';
import props from './props.json';
import quests from './quests.json';
import { catalog, friendIds, parseTownCatalog, worldActors } from './index';

const source = { dialogues, friends, items, props, quests };

describe('Phase 2 town catalog', () => {
  it('assembles all eight distinct friend, scene, quest, item and video chains', () => {
    expect(Object.keys(catalog.friends)).toEqual(friendIds);
    expect(friendIds).toHaveLength(8);
    expect(
      new Set(friendIds.map((id) => catalog.friends[id].sceneId)).size,
    ).toBe(8);
    expect(
      new Set(friendIds.map((id) => catalog.friends[id].videoId)).size,
    ).toBe(8);
    for (const id of friendIds) {
      const friend = catalog.friends[id];
      const quest = catalog.quests[friend.questId];
      const item = catalog.items[friend.itemId];
      expect(quest.friendId).toBe(id);
      expect(quest.steps[0]).toMatchObject({
        kind: 'dialogue',
        dialogueId: friend.firstDialogueId,
      });
      expect(item).toMatchObject({
        friendId: id,
        questId: quest.id,
        videoId: friend.videoId,
      });
      expect(item.iconAsset).toMatch(/^assets\/town\/icons\/.*\.png$/);
      expect(worldActors).toContainEqual(
        expect.objectContaining({ id, sceneId: friend.sceneId, kind: 'npc' }),
      );
    }
  });

  it('offers all five authored objective types and resolves each scene marker', () => {
    const kinds = new Set<string>();
    for (const quest of Object.values(catalog.quests)) {
      expect(quest.steps.length).toBeGreaterThan(1);
      for (const step of quest.steps) {
        kinds.add(step.kind);
        if (step.kind === 'find' || step.kind === 'visit') {
          expect(worldActors).toContainEqual(
            expect.objectContaining({ id: step.targetId, kind: 'prop' }),
          );
        }
      }
    }
    expect([...kinds].sort()).toEqual([
      'choice',
      'dialogue',
      'find',
      'riddle',
      'visit',
    ]);
  });

  it('rejects a broken reward association', () => {
    const replacement = structuredClone(source);
    replacement.items[0].friendId = 'friend-08';
    expect(() => parseTownCatalog(replacement)).toThrow(
      'Invalid quest and item linkage',
    );
  });

  it.each(['items', 'quests'] as const)(
    'rejects an extra unlinked %s entry that would block the gift house',
    (collection) => {
      const rows = source[collection];
      const replacement = {
        ...source,
        [collection]: [...rows, { ...rows[0], id: 'extra-unlinked' }],
      };
      expect(() => parseTownCatalog(replacement)).toThrow(
        'Town requires exactly eight linked quests and items',
      );
    },
  );

  it.each(['town', 'library', 'missing-room'])(
    'rejects an NPC assigned to %s instead of its registered room',
    (sceneId) => {
      const replacement = structuredClone(source);
      replacement.friends[0].sceneId = sceneId;
      expect(() => parseTownCatalog(replacement)).toThrow(
        'Invalid friend scene placement',
      );
    },
  );

  it('rejects an NPC or prop position behind a solid room obstacle', () => {
    const blocked = { x: 80, y: 208 };
    const replacement = structuredClone(source);
    Object.assign(replacement.friends[0], blocked);
    expect(() => parseTownCatalog(replacement)).toThrow(
      'Invalid friend scene placement',
    );
    const withProp = structuredClone(source);
    Object.assign(withProp.props[0], blocked);
    expect(() => parseTownCatalog(withProp)).toThrow(
      'Invalid prop scene placement',
    );
  });

  it.each(['town', 'missing-room'])(
    'rejects a prop in %s because the scene has no registered room',
    (sceneId) => {
      const replacement = structuredClone(source);
      replacement.props[0].sceneId = sceneId;
      expect(() => parseTownCatalog(replacement)).toThrow(
        'Invalid prop scene placement',
      );
    },
  );

  it('rejects overlapping prop and NPC points that mask an interaction', () => {
    const replacement = structuredClone(source);
    replacement.props[0].x = replacement.friends[0].x;
    replacement.props[0].y = replacement.friends[0].y;
    expect(() => parseTownCatalog(replacement)).toThrow(
      'Duplicate actor position',
    );
  });

  it('keeps a quest reference to a prop in a different registered room valid', () => {
    const replacement = structuredClone(source);
    replacement.props[0].sceneId = 'library';
    replacement.props[0].x = 175;
    expect(parseTownCatalog(replacement).props[props[0].id].sceneId).toBe(
      'library',
    );
  });

  it('ships the authored PNG portrait and inventory icon for each friend', () => {
    function assertPng(path: string, size: number) {
      const png = readFileSync(
        new URL('../../../../public/' + path, import.meta.url),
      );
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect([png.readUInt32BE(16), png.readUInt32BE(20), png[25]]).toEqual([
        size,
        size,
        6,
      ]);
    }

    for (const id of friendIds) {
      const friend = catalog.friends[id];
      assertPng(friend.portrait, 24);
      assertPng(catalog.items[friend.itemId].iconAsset ?? '', 16);
    }
  });

  it('rejects dialogue paths that trap the player in a loop', () => {
    const replacement = {
      ...source,
      dialogues: dialogues.map((dialogue, index) =>
        index === 0
          ? {
              ...dialogue,
              nodes: {
                [dialogue.start]: { text: '继续', next: dialogue.start },
              },
            }
          : dialogue,
      ),
    };
    expect(() => parseTownCatalog(replacement)).toThrow(
      'Dialogue has no way to finish',
    );
  });

  it('rejects a world prop target that is missing from the authored rooms', () => {
    const replacement = { ...source, props: props.slice(1) };
    expect(() => parseTownCatalog(replacement)).toThrow('Missing world target');
  });
});
