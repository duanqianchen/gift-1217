import { describe, expect, it } from 'vitest';
import * as state from './index';
import type { QuestDefinition, TownSave, TownStorage } from './index';

const location = { sceneId: 'town', x: 20, y: 50 };
const labels = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const routes = Object.fromEntries(
  labels.map((id) => [`gift-${id}`, `video-${id}`]),
);
const quests: Record<string, QuestDefinition> = Object.fromEntries(
  labels.map((id) => [
    id,
    {
      id,
      friendId: id,
      itemId: `gift-${id}`,
      title: id,
      steps: [
        { id: `meet-${id}`, kind: 'dialogue', dialogueId: id, objective: id },
      ],
    },
  ]),
);

function game() {
  let save = state.newTownSave(location);
  for (const quest of Object.values(quests)) {
    save = state.startQuest(save, quest);
    save = state.advanceQuest(save, quest, {
      kind: 'dialogue',
      dialogueId: quest.friendId,
    }).save;
    save = state.claimQuest(save, quest, Object.keys(routes)).save;
  }
  return state.unlockGiftHouse(save, Object.keys(routes), '1217').save;
}

function reread(save: TownSave) {
  const storage: TownStorage = {
    getItem: () => JSON.stringify(save),
    setItem() {},
    removeItem() {},
  };
  const result = state.readTownSave(storage, {
    spawn: location,
    quests,
    videoIdsByItem: routes,
  });
  if (result.status !== 'ready') throw new Error('Could not read save');
  return result.save;
}

describe('crystal chapter progression', () => {
  it('unlocks only the video for the gift delivered and preserves the gift', () => {
    const ready = game();
    const next = state.deliverCrystalGift(ready, routes, 'gift-b');
    expect(next.items).toMatchObject({
      'gift-a': { obtained: true, delivered: false },
      'gift-b': { obtained: true, delivered: true },
    });
    expect(next.chapter3.videos).toEqual({
      'video-b': { unlocked: true, watched: false, resumeSeconds: 0 },
    });
    expect(state.deliverCrystalGift(next, routes, 'gift-b')).toBe(next);
    expect(state.deliverCrystalGift(next, routes, 'unknown')).toBe(next);
    expect(state.deliverCrystalGift(ready, routes, '__proto__')).toBe(ready);
    const town = { ...ready, chapter: 'town' as const };
    expect(state.deliverCrystalGift(town, routes, 'gift-a')).toBe(town);
  });

  it('restores timepoints and only marks unlocked videos watched', () => {
    const delivered = state.deliverCrystalGift(game(), routes, 'gift-a');
    expect(
      state.recordCrystalVideo(delivered, routes, 'video-b', { watched: true }),
    ).toBe(delivered);
    expect(
      state.recordCrystalVideo(delivered, routes, 'video-a', {
        seconds: Infinity,
      }),
    ).toBe(delivered);
    const bookmarked = state.recordCrystalVideo(delivered, routes, 'video-a', {
      seconds: 2.7,
    });
    expect(reread(bookmarked).chapter3.videos['video-a']).toEqual({
      unlocked: true,
      watched: false,
      resumeSeconds: 2.7,
    });
    const completed = state.recordCrystalVideo(bookmarked, routes, 'video-a', {
      watched: true,
    });
    expect(reread(completed).chapter3.videos['video-a']).toEqual({
      unlocked: true,
      watched: true,
      resumeSeconds: 0,
    });
    expect(
      state.recordCrystalVideo(completed, routes, 'video-a', { seconds: 2.5 })
        .chapter3.videos['video-a'],
    ).toEqual({ unlocked: true, watched: true, resumeSeconds: 2.5 });
  });

  it('derives video unlocks on restore without accepting unrelated video or town delivery flags', () => {
    const save = game();
    save.items['gift-a'].delivered = true;
    save.chapter3.videos = { 'video-b': { unlocked: true, watched: true } };
    expect(reread(save).chapter3.videos).toEqual({
      'video-a': { unlocked: true, watched: false, resumeSeconds: 0 },
    });
    save.chapter = 'town';
    expect(reread(save).items['gift-a'].delivered).toBe(false);
    expect(reread(save).chapter3.videos).toEqual({});
  });
});

describe('birthday finale progress', () => {
  function fullDelivery() {
    return Object.keys(routes).reduce(
      (save, id) => state.deliverCrystalGift(save, routes, id),
      game(),
    );
  }

  function watch(save: TownSave, ids: string[]) {
    return ids.reduce(
      (current, id) =>
        state.recordCrystalVideo(current, routes, id, { watched: true }),
      save,
    );
  }

  it('requires every configured delivery and watched blessing before finishing', () => {
    const delivered = fullDelivery();
    const ids = Object.values(routes);
    const seven = watch(delivered, ids.slice(0, 7));
    expect(state.canCelebrate(delivered, routes)).toBe(false);
    expect(state.canCelebrate(seven, routes)).toBe(false);
    expect(state.finishCelebration(seven, routes)).toBe(seven);
    const ready = watch(seven, ids.slice(7));
    expect(state.canCelebrate(ready, routes)).toBe(true);
    expect(ready.chapter3.memorialMode).toBe(false);
    const undelivered = {
      ...ready,
      items: {
        ...ready.items,
        'gift-b': { obtained: true as const, delivered: false },
      },
    };
    expect(state.canCelebrate(undelivered, routes)).toBe(false);
    expect(state.canCelebrate(ready, { ...routes, 'gift-b': 'video-a' })).toBe(
      false,
    );
    expect(state.canCelebrate(ready, {})).toBe(false);
  });

  it('commits both flags atomically, idempotently and retains the collection on replay', () => {
    const ready = watch(fullDelivery(), Object.values(routes));
    const completed = state.finishCelebration(ready, routes);
    expect(completed.items).toBe(ready.items);
    expect(completed.chapter3.videos).toBe(ready.chapter3.videos);
    expect(state.finishCelebration(completed, routes)).toBe(completed);
    const rewatched = state.recordCrystalVideo(completed, routes, 'video-b', {
      seconds: 1.5,
    });
    const resumed = reread(rewatched);
    expect(resumed.chapter3).toMatchObject({
      celebrationCompleted: true,
      memorialMode: true,
      videos: {
        'video-a': { watched: true, resumeSeconds: 0 },
        'video-b': { watched: true, resumeSeconds: 1.5 },
      },
    });
  });

  it('repairs old v2 finale flags only when shared prerequisites are valid', () => {
    const incomplete = fullDelivery();
    incomplete.chapter3.celebrationCompleted = true;
    incomplete.chapter3.memorialMode = true;
    expect(reread(incomplete).chapter3).toMatchObject({
      celebrationCompleted: false,
      memorialMode: false,
    });
    const watched = watch(fullDelivery(), Object.values(routes));
    watched.chapter3.memorialMode = true;
    expect(reread(watched).chapter3.memorialMode).toBe(false);
    watched.chapter3.celebrationCompleted = true;
    watched.chapter3.memorialMode = false;
    expect(reread(watched).chapter3).toMatchObject({
      celebrationCompleted: true,
      memorialMode: true,
    });
  });
});
