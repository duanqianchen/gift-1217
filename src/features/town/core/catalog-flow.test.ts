import { describe, expect, it } from 'vitest';
import { catalog } from '../content';
import { townSpawn } from '../world/townMap';
import {
  advanceQuest,
  claimQuest,
  newTownSave,
  questProgress,
  readTownSave,
  startQuest,
  unlockGiftHouse,
  writeTownSave,
  type QuestAttempt,
  type QuestStep,
  type TownStorage,
} from './index';

function correctAttempt(step: QuestStep): QuestAttempt {
  const stepId = step.id;
  switch (step.kind) {
    case 'dialogue':
      return { kind: step.kind, stepId, dialogueId: step.dialogueId };
    case 'choice':
      return { kind: step.kind, stepId, optionId: step.answerId };
    case 'riddle':
      return { kind: step.kind, stepId, answer: step.answers[0] };
    case 'find':
      return { kind: step.kind, stepId, targetId: step.targetId };
    case 'visit':
      return { kind: step.kind, stepId, targetId: step.targetId };
    case 'custom':
      throw new Error(`Phase 2 needs a test handler for ${step.handler}`);
  }
}

describe('authored town campaign', () => {
  const quests = Object.values(catalog.quests);
  const rewardIds = Object.keys(catalog.items);
  const schema = { spawn: townSpawn, quests: catalog.quests };

  it.each([
    ['as authored', quests],
    ['in reverse', [...quests].reverse()],
    [
      'interleaved',
      quests
        .filter((_, index) => index % 2 === 0)
        .concat(quests.filter((_, index) => index % 2 === 1)),
    ],
  ])(
    'completes all eight playable quests %s with resumed intermediate steps',
    (_order, order) => {
      let document = '';
      const storage: TownStorage = {
        getItem: () => document,
        setItem: (_key, value) => {
          document = value;
        },
        removeItem: () => {
          document = '';
        },
      };
      let game = newTownSave(townSpawn);
      expect(unlockGiftHouse(game, rewardIds, '1217').outcome).toBe('locked');
      for (const quest of order) {
        game = startQuest(game, quest);
        for (const step of quest.steps) {
          expect(quest.steps[questProgress(game, quest).stepIndex].id).toBe(
            step.id,
          );
          if (step.kind === 'choice') {
            const wrong = step.options.find(({ id }) => id !== step.answerId);
            expect(wrong).toBeDefined();
            if (wrong) {
              expect(
                advanceQuest(game, quest, {
                  kind: 'choice',
                  stepId: step.id,
                  optionId: wrong.id,
                }),
              ).toEqual({ save: game, outcome: 'wrong', hint: step.hint });
            }
          }
          if (step.kind === 'riddle') {
            expect(
              advanceQuest(game, quest, {
                kind: 'riddle',
                stepId: step.id,
                answer: '答案尚未找到',
              }),
            ).toEqual({ save: game, outcome: 'wrong', hint: step.hint });
          }
          const advance = advanceQuest(game, quest, correctAttempt(step));
          expect(advance.outcome).toMatch(/^advanced|ready$/);
          writeTownSave(storage, advance.save);
          const restored = readTownSave(storage, schema);
          if (restored.status !== 'ready')
            throw new Error(`Could not resume ${quest.id} at ${step.id}`);
          game = restored.save;
        }
        expect(questProgress(game, quest).status).toBe('ready');
        const result = claimQuest(game, quest, rewardIds);
        expect(result.itemId).toBe(quest.itemId);
        game = result.save;
        expect(claimQuest(game, quest, rewardIds)).toEqual({ save: game });
      }
      expect(Object.keys(game.items).sort()).toEqual([...rewardIds].sort());
      expect(unlockGiftHouse(game, rewardIds, '1216').outcome).toBe('wrong');
      const transition = unlockGiftHouse(game, rewardIds, '１２１７');
      expect(transition.transition).toEqual({
        chapter: 'crystal-ball',
        itemIds: rewardIds,
      });
      expect(transition.save.items).toEqual(game.items);
      expect(
        Object.values(transition.save.items).every(
          ({ delivered }) => !delivered,
        ),
      ).toBe(true);
    },
  );
});
