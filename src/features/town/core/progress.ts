import type {
  QuestAttempt,
  QuestDefinition,
  QuestProgress,
  QuestStep,
  TownChapterTransition,
  TownSave,
} from './types';

export type CustomQuestHandlers = Readonly<
  Record<
    string,
    (
      step: Extract<QuestStep, { kind: 'custom' }>,
      value: unknown,
      save: Readonly<TownSave>,
    ) => boolean
  >
>;

export interface QuestAdvance {
  save: TownSave;
  outcome: 'advanced' | 'ready' | 'wrong' | 'ignored';
  hint?: string;
}

export interface QuestClaim {
  save: TownSave;
  itemId?: string;
}

export interface GiftHouseUnlock {
  save: TownSave;
  outcome: 'locked' | 'wrong' | 'unlocked';
  transition?: TownChapterTransition;
}

export function questProgress(
  save: TownSave,
  quest: QuestDefinition,
): QuestProgress {
  return Object.prototype.hasOwnProperty.call(save.quests, quest.id)
    ? save.quests[quest.id]
    : { status: 'not-started', stepIndex: 0, completedStepIds: [] };
}

function withProgress(
  save: TownSave,
  questId: string,
  progress: QuestProgress,
): TownSave {
  return { ...save, quests: { ...save.quests, [questId]: progress } };
}

export function startQuest(save: TownSave, quest: QuestDefinition): TownSave {
  const progress = questProgress(save, quest);
  if (progress.status !== 'not-started' || !quest.steps.length) return save;
  return withProgress(save, quest.id, { ...progress, status: 'active' });
}

function normalizeAnswer(answer: string) {
  return answer.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}

function matchesStep(
  step: QuestStep,
  attempt: QuestAttempt,
  save: TownSave,
  custom?: CustomQuestHandlers,
) {
  switch (step.kind) {
    case 'dialogue':
      return (
        attempt.kind === 'dialogue' && step.dialogueId === attempt.dialogueId
      );
    case 'choice':
      return attempt.kind === 'choice' && step.answerId === attempt.optionId;
    case 'riddle':
      return (
        attempt.kind === 'riddle' &&
        step.answers.some(
          (answer) =>
            normalizeAnswer(answer) === normalizeAnswer(attempt.answer),
        )
      );
    case 'find':
    case 'visit':
      return attempt.kind === step.kind && step.targetId === attempt.targetId;
    case 'custom':
      return (
        attempt.kind === 'custom' &&
        !!custom &&
        Object.prototype.hasOwnProperty.call(custom, step.handler) &&
        custom[step.handler](step, attempt.value, save)
      );
  }
}

export function advanceQuest(
  save: TownSave,
  quest: QuestDefinition,
  attempt: QuestAttempt,
  custom?: CustomQuestHandlers,
): QuestAdvance {
  const progress = questProgress(save, quest);
  const step = quest.steps[progress.stepIndex];
  if (
    progress.status !== 'active' ||
    !step ||
    step.kind !== attempt.kind ||
    (attempt.stepId && step.id !== attempt.stepId)
  ) {
    return { save, outcome: 'ignored' };
  }
  if (!matchesStep(step, attempt, save, custom)) {
    return {
      save,
      outcome: 'wrong',
      hint: 'hint' in step ? step.hint : undefined,
    };
  }
  const stepIndex = progress.stepIndex + 1;
  const ready = stepIndex === quest.steps.length;
  return {
    save: withProgress(save, quest.id, {
      status: ready ? 'ready' : 'active',
      stepIndex,
      completedStepIds: [...progress.completedStepIds, step.id],
    }),
    outcome: ready ? 'ready' : 'advanced',
  };
}

export function giftHouseReady(
  save: TownSave,
  requiredItemIds: readonly string[],
): boolean {
  return (
    requiredItemIds.length === 8 &&
    new Set(requiredItemIds).size === 8 &&
    requiredItemIds.every(
      (id) =>
        Object.prototype.hasOwnProperty.call(save.items, id) &&
        save.items[id].obtained,
    )
  );
}

export function claimQuest(
  save: TownSave,
  quest: QuestDefinition,
  requiredItemIds?: readonly string[],
): QuestClaim {
  const progress = questProgress(save, quest);
  if (progress.status !== 'ready' || progress.stepIndex !== quest.steps.length)
    return { save };
  const next = withProgress(save, quest.id, {
    ...progress,
    status: 'completed',
  });
  const alreadyObtained =
    Object.prototype.hasOwnProperty.call(save.items, quest.itemId) &&
    save.items[quest.itemId].obtained;
  if (!alreadyObtained) {
    next.items = {
      ...save.items,
      [quest.itemId]: { obtained: true, delivered: false },
    };
  }
  if (requiredItemIds)
    next.giftHouseUnlocked = giftHouseReady(next, requiredItemIds);
  return alreadyObtained
    ? { save: next }
    : { save: next, itemId: quest.itemId };
}

export function unlockGiftHouse(
  save: TownSave,
  requiredItemIds: readonly string[],
  code: string,
): GiftHouseUnlock {
  if (!giftHouseReady(save, requiredItemIds))
    return { save, outcome: 'locked' };
  if (code.normalize('NFKC').trim() !== '1217')
    return { save, outcome: 'wrong' };
  if (save.chapter === 'crystal-ball' && save.passwordVerified)
    return { save, outcome: 'unlocked' };
  return {
    save: {
      ...save,
      chapter: 'crystal-ball',
      passwordVerified: true,
      giftHouseUnlocked: true,
    },
    outcome: 'unlocked',
    transition: { chapter: 'crystal-ball', itemIds: [...requiredItemIds] },
  };
}
