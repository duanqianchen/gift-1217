export interface TownLocation {
  sceneId: string;
  x: number;
  y: number;
}

interface StepBase {
  id: string;
  objective: string;
}

export type QuestStep = StepBase &
  (
    | { kind: 'dialogue'; dialogueId: string }
    | {
        kind: 'choice';
        prompt: string;
        options: readonly { id: string; label: string }[];
        answerId: string;
        hint: string;
      }
    | {
        kind: 'riddle';
        prompt: string;
        answers: readonly string[];
        hint: string;
      }
    | { kind: 'find'; targetId: string }
    | { kind: 'visit'; targetId: string }
    | {
        kind: 'custom';
        handler: string;
        prompt: string;
        hint?: string;
        data?: unknown;
      }
  );

export interface QuestDefinition {
  id: string;
  friendId: string;
  itemId: string;
  title: string;
  steps: readonly QuestStep[];
}

export type QuestAttempt = { stepId?: string } & (
  | { kind: 'dialogue'; dialogueId: string }
  | { kind: 'choice'; optionId: string }
  | { kind: 'riddle'; answer: string }
  | { kind: 'find'; targetId: string }
  | { kind: 'visit'; targetId: string }
  | { kind: 'custom'; value: unknown }
);

export interface QuestProgress {
  status: 'not-started' | 'active' | 'ready' | 'completed';
  stepIndex: number;
  completedStepIds: string[];
}

export interface TownSettings {
  sound: boolean;
  reducedMotion: boolean;
}

export interface ItemProgress {
  obtained: true;
  delivered: boolean;
}

export interface VideoProgress {
  unlocked: boolean;
  watched: boolean;
  resumeSeconds?: number;
}

export interface TownSave {
  version: 2;
  chapter: 'town' | 'crystal-ball';
  location: TownLocation;
  quests: Record<string, QuestProgress>;
  items: Record<string, ItemProgress>;
  giftHouseUnlocked: boolean;
  passwordVerified: boolean;
  settings: TownSettings;
  chapter3: {
    videos: Record<string, VideoProgress>;
    celebrationCompleted: boolean;
    memorialMode: boolean;
  };
  updatedAt: number;
}

export interface TownChapterTransition {
  chapter: 'crystal-ball';
  itemIds: string[];
}
