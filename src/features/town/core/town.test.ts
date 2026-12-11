import { describe, expect, it } from 'vitest';
import {
  advanceQuest,
  claimQuest,
  clearTownSave,
  giftHouseReady,
  newTownSave,
  questProgress,
  readTownSave,
  startQuest,
  TOWN_SAVE_KEY,
  unlockGiftHouse,
  writeTownSave,
  type QuestAttempt,
  type QuestDefinition,
  type TownLocation,
  type TownSaveSchema,
  type TownStorage,
} from './index';

const spawn: TownLocation = { sceneId: 'town', x: 560, y: 600 };
const quest: QuestDefinition = {
  id: 'cafe-quest',
  friendId: 'friend-01',
  itemId: 'cafe-cup',
  title: 'Coffee',
  steps: [
    {
      id: 'intro',
      objective: 'Talk',
      kind: 'dialogue',
      dialogueId: 'greeting',
    },
    {
      id: 'question',
      objective: 'Answer',
      kind: 'choice',
      prompt: 'Which?',
      options: [
        { id: 'snow', label: 'Snow' },
        { id: 'coffee', label: 'Coffee' },
      ],
      answerId: 'coffee',
      hint: 'Consider the café.',
    },
    {
      id: 'riddle',
      objective: 'Type',
      kind: 'riddle',
      prompt: 'Spell coffee',
      answers: ['COFFEE'],
      hint: 'Think about warm drinks.',
    },
    { id: 'find', objective: 'Collect', kind: 'find', targetId: 'cup' },
    { id: 'visit', objective: 'Use', kind: 'visit', targetId: 'counter' },
    {
      id: 'custom',
      objective: 'Play',
      kind: 'custom',
      handler: 'note',
      prompt: 'Play a note',
    },
  ],
};
const attempts: QuestAttempt[] = [
  { kind: 'dialogue', stepId: 'intro', dialogueId: 'greeting' },
  { kind: 'choice', stepId: 'question', optionId: 'coffee' },
  { kind: 'riddle', stepId: 'riddle', answer: '  Ｃｏｆｆｅｅ　' },
  { kind: 'find', stepId: 'find', targetId: 'cup' },
  { kind: 'visit', stepId: 'visit', targetId: 'counter' },
  { kind: 'custom', stepId: 'custom', value: 'A' },
];
const quests = Object.fromEntries(
  Array.from({ length: 8 }, (_, index) => {
    const definition = {
      ...quest,
      id: `quest-${index}`,
      itemId: `item-${index}`,
      steps: [quest.steps[0]],
    };
    return [definition.id, definition];
  }),
);
const itemIds = Object.values(quests).map(({ itemId }) => itemId);
const schema: TownSaveSchema = {
  spawn,
  quests,
  isLocationValid: ({ sceneId, x, y }) =>
    ['town', 'cafe'].includes(sceneId) && x <= 1200 && y <= 800,
};

function memoryStorage(): TownStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

function collect(order = Object.keys(quests).reverse()) {
  let save = newTownSave(spawn);
  for (const id of order) {
    const quest = quests[id];
    save = startQuest(save, quest);
    save = advanceQuest(save, quest, attempts[0]).save;
    save = claimQuest(save, quest, itemIds).save;
  }
  return save;
}

describe('quest progression', () => {
  it('progresses through each ordered step type without rewarding until it is ready and claimed', () => {
    let save = newTownSave(spawn);
    expect(questProgress(save, quest).status).toBe('not-started');
    expect(advanceQuest(save, quest, attempts[0]).save).toBe(save);
    const original = save;
    save = startQuest(save, quest);
    expect(startQuest(save, quest)).toBe(save);
    expect(original.quests).toEqual({});
    for (const [index, attempt] of attempts.entries()) {
      const result = advanceQuest(save, quest, attempt, {
        note: (_step, value) => value === 'A',
      });
      expect(result.outcome).toBe(
        index === attempts.length - 1 ? 'ready' : 'advanced',
      );
      save = result.save;
      expect(save.items).toEqual({});
    }
    expect(questProgress(save, quest).completedStepIds).toEqual(
      quest.steps.map(({ id }) => id),
    );
    const result = claimQuest(save, quest);
    expect(result.itemId).toBe(quest.itemId);
    expect(result.save.items[quest.itemId]).toEqual({
      obtained: true,
      delivered: false,
    });
    expect(questProgress(result.save, quest).status).toBe('completed');
    expect(claimQuest(result.save, quest)).toEqual({ save: result.save });
  });

  it('shows a hint, ignores stale actions, and permits a correct retry', () => {
    const active = advanceQuest(
      startQuest(newTownSave(spawn), quest),
      quest,
      attempts[0],
    ).save;
    expect(
      advanceQuest(active, quest, {
        kind: 'choice',
        stepId: 'question',
        optionId: 'snow',
      }),
    ).toMatchObject({
      outcome: 'wrong',
      save: active,
      hint: 'Consider the café.',
    });
    expect(advanceQuest(active, quest, attempts[0]).outcome).toBe('ignored');
    expect(
      advanceQuest(active, quest, { ...attempts[1], stepId: 'old-question' })
        .outcome,
    ).toBe('ignored');
    expect(advanceQuest(active, quest, attempts[1]).outcome).toBe('advanced');
    expect(claimQuest(active, quest)).toEqual({ save: active });
  });

  it('takes any quest order, uses both gate checks, and keeps every item for Phase 3', () => {
    const incomplete = collect(Object.keys(quests).slice(0, -1));
    expect(incomplete.giftHouseUnlocked).toBe(false);
    expect(unlockGiftHouse(incomplete, itemIds, '1217')).toEqual({
      save: incomplete,
      outcome: 'locked',
    });
    expect(
      giftHouseReady(incomplete, [...itemIds.slice(0, -1), itemIds[0]]),
    ).toBe(false);
    for (const order of [
      Object.keys(quests).reverse(),
      Object.keys(quests).sort(
        (a, b) => (Number(a.at(-1)) % 2) - (Number(b.at(-1)) % 2),
      ),
    ]) {
      const full = collect(order);
      expect(full.giftHouseUnlocked).toBe(true);
      expect(unlockGiftHouse(full, itemIds, '1234')).toEqual({
        save: full,
        outcome: 'wrong',
      });
      const cleared = unlockGiftHouse(full, itemIds, '1217');
      expect(cleared.outcome).toBe('unlocked');
      expect(cleared.transition).toEqual({ chapter: 'crystal-ball', itemIds });
      expect(cleared.save.items).toEqual(full.items);
      expect(
        unlockGiftHouse(cleared.save, itemIds, '1217').transition,
      ).toBeUndefined();
    }
  });
});

describe('versioned saves', () => {
  it('round-trips position, settings, progression and transition, without touching Phase 1', () => {
    const storage = memoryStorage();
    storage.setItem('gift-1217:phase-1:storage', 'original');
    const saved = unlockGiftHouse(collect(), itemIds, '1217').save;
    const game = {
      ...saved,
      location: { sceneId: 'cafe', x: 92, y: 145 },
      settings: { sound: false, reducedMotion: true },
    };
    expect(writeTownSave(storage, game)).toBe(true);
    const read = readTownSave(storage, schema);
    expect(read).toMatchObject({
      status: 'ready',
      save: { ...game, updatedAt: expect.any(Number) },
    });
    expect(clearTownSave(storage)).toBe(true);
    expect(readTownSave(storage, schema).status).toBe('missing');
    expect(storage.getItem('gift-1217:phase-1:storage')).toBe('original');
  });

  it('preserves a quest ready to claim and safely replaces unreadable coordinates', () => {
    const storage = memoryStorage();
    const current = quests['quest-0'];
    const original = advanceQuest(
      startQuest(newTownSave(spawn), current),
      current,
      attempts[0],
    ).save;
    const unstable = {
      ...original,
      location: { sceneId: 'missing', x: -50, y: 4 },
    };
    expect(writeTownSave(storage, unstable)).toBe(true);
    const result = readTownSave(storage, schema);
    expect(result).toMatchObject({
      status: 'ready',
      save: { location: spawn, quests: original.quests, items: {} },
    });
  });

  it('migrates a version-one player location, quest cursor and legally earned item', () => {
    const storage = memoryStorage();
    storage.setItem(
      TOWN_SAVE_KEY,
      JSON.stringify({
        version: 1,
        player: { sceneId: 'cafe', x: 40, y: 55 },
        quests: { 'quest-0': { status: 'completed', stepIndex: 1 } },
        inventory: ['item-0'],
        settings: { sound: false },
      }),
    );
    expect(readTownSave(storage, schema)).toMatchObject({
      status: 'ready',
      migrated: true,
      save: {
        version: 2,
        location: { sceneId: 'cafe', x: 40, y: 55 },
        quests: {
          'quest-0': {
            status: 'completed',
            stepIndex: 1,
            completedStepIds: ['intro'],
          },
        },
        items: { 'item-0': { obtained: true, delivered: false } },
        settings: { sound: false, reducedMotion: false },
      },
    });
  });

  it('treats malformed, missing, future and inaccessible storage explicitly and rejects a forged unlock flag', () => {
    const storage = memoryStorage();
    expect(readTownSave(storage, schema).status).toBe('missing');
    for (const raw of ['{', '[]', '{"version":99}', '{"version":2}']) {
      storage.setItem(TOWN_SAVE_KEY, raw);
      expect(readTownSave(storage, schema).status).toBe('invalid');
    }
    expect(readTownSave(null, schema).status).toBe('unavailable');
    expect(writeTownSave(null, newTownSave(spawn))).toBe(false);
    const forged = {
      ...newTownSave(spawn),
      chapter: 'crystal-ball' as const,
      giftHouseUnlocked: true,
      passwordVerified: true,
    };
    writeTownSave(storage, forged);
    expect(readTownSave(storage, schema)).toMatchObject({
      status: 'ready',
      save: {
        chapter: 'town',
        giftHouseUnlocked: false,
        passwordVerified: false,
      },
    });
  });
});
