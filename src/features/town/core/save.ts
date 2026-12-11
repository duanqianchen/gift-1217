import { finishCelebration, type CrystalVideoRoutes } from './crystalProgress';
import { giftHouseReady } from './progress';
import type {
  QuestDefinition,
  QuestProgress,
  TownLocation,
  TownSave,
  VideoProgress,
} from './types';

export const TOWN_SAVE_KEY = 'gift-1217:town-save';
export const TOWN_SAVE_VERSION = 2;

export type TownStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface TownSaveSchema {
  spawn: TownLocation;
  quests: Readonly<Record<string, QuestDefinition>>;
  videoIdsByItem?: CrystalVideoRoutes;
  isLocationValid?(location: TownLocation): boolean;
}

export type TownSaveRead =
  | { status: 'ready'; save: TownSave; migrated: boolean }
  | { status: 'missing' | 'invalid' | 'unavailable' };

export function newTownSave(spawn: TownLocation): TownSave {
  return {
    version: TOWN_SAVE_VERSION,
    chapter: 'town',
    location: { ...spawn },
    quests: {},
    items: {},
    giftHouseUnlocked: false,
    passwordVerified: false,
    settings: { sound: true, reducedMotion: false },
    chapter3: { videos: {}, celebrationCompleted: false, memorialMode: false },
    updatedAt: Date.now(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function readLocation(value: unknown, schema: TownSaveSchema): TownLocation {
  if (
    isRecord(value) &&
    typeof value.sceneId === 'string' &&
    value.sceneId &&
    nonnegative(value.x) &&
    nonnegative(value.y)
  ) {
    const location = { sceneId: value.sceneId, x: value.x, y: value.y };
    if (!schema.isLocationValid || schema.isLocationValid(location))
      return location;
  }
  return { ...schema.spawn };
}

function restoreProgress(
  value: unknown,
  quest: QuestDefinition,
  legacy: boolean,
): QuestProgress | undefined {
  if (!isRecord(value) || !quest.steps.length) return;
  if (
    value.status !== 'active' &&
    value.status !== 'ready' &&
    value.status !== 'completed'
  )
    return;

  // v1 tracked an ordered cursor. v2 preserves completed step IDs across changes to the data.
  const storedIds =
    legacy && nonnegative(value.stepIndex)
      ? quest.steps.slice(0, Math.floor(value.stepIndex)).map(({ id }) => id)
      : Array.isArray(value.completedStepIds)
        ? value.completedStepIds
        : [];
  const completed = new Set(storedIds);
  const completedStepIds: string[] = [];
  for (const step of quest.steps) {
    if (!completed.has(step.id)) break;
    completedStepIds.push(step.id);
  }
  const stepIndex = completedStepIds.length;
  return {
    status:
      stepIndex !== quest.steps.length
        ? 'active'
        : value.status === 'completed'
          ? 'completed'
          : 'ready',
    stepIndex,
    completedStepIds,
  };
}

function restoreVideos(
  value: unknown,
  save: TownSave,
  routes: CrystalVideoRoutes,
): Record<string, VideoProgress> {
  const videos: Array<[string, VideoProgress]> = [];
  for (const [itemId, videoId] of Object.entries(routes)) {
    if (!save.items[itemId]?.delivered) continue;
    const previous =
      isRecord(value) && Object.hasOwn(value, videoId)
        ? value[videoId]
        : undefined;
    videos.push([
      videoId,
      {
        unlocked: true,
        watched: isRecord(previous) && previous.watched === true,
        resumeSeconds:
          isRecord(previous) && nonnegative(previous.resumeSeconds)
            ? previous.resumeSeconds
            : 0,
      },
    ]);
  }
  return Object.fromEntries(videos);
}

function restoreSave(value: unknown, schema: TownSaveSchema): TownSaveRead {
  if (!isRecord(value) || !isRecord(value.quests)) return { status: 'invalid' };
  const migrated = value.version === 1;
  if (
    (!migrated && value.version !== TOWN_SAVE_VERSION) ||
    (migrated &&
      (!isRecord(value.player) || !Array.isArray(value.inventory))) ||
    (!migrated && !isRecord(value.items))
  ) {
    return { status: 'invalid' };
  }

  const save = newTownSave(schema.spawn);
  save.location = readLocation(
    migrated ? value.player : value.location,
    schema,
  );
  const quests: Array<[string, QuestProgress]> = [];
  const items: Array<[string, TownSave['items'][string]]> = [];
  const storedItems = isRecord(value.items) ? value.items : {};
  const allQuests = Object.values(schema.quests);
  for (const quest of allQuests) {
    const raw = Object.prototype.hasOwnProperty.call(value.quests, quest.id)
      ? value.quests[quest.id]
      : undefined;
    const progress = restoreProgress(raw, quest, migrated);
    if (!progress) continue;
    quests.push([quest.id, progress]);
    if (progress.status === 'completed') {
      // A completed quest and its reward form one transaction.
      const previous = storedItems[quest.itemId];
      items.push([
        quest.itemId,
        {
          obtained: true,
          delivered:
            value.chapter === 'crystal-ball' &&
            value.passwordVerified === true &&
            isRecord(previous) &&
            previous.delivered === true,
        },
      ]);
    }
  }
  save.quests = Object.fromEntries(quests);
  save.items = Object.fromEntries(items);
  save.giftHouseUnlocked = giftHouseReady(
    save,
    allQuests.map(({ itemId }) => itemId),
  );
  save.passwordVerified =
    save.giftHouseUnlocked && value.passwordVerified === true;
  if (save.passwordVerified && value.chapter === 'crystal-ball')
    save.chapter = 'crystal-ball';
  if (isRecord(value.settings)) {
    if (typeof value.settings.sound === 'boolean')
      save.settings.sound = value.settings.sound;
    if (typeof value.settings.reducedMotion === 'boolean')
      save.settings.reducedMotion = value.settings.reducedMotion;
  }
  if (nonnegative(value.updatedAt)) save.updatedAt = value.updatedAt;
  if (save.chapter === 'crystal-ball') {
    const chapter3 = isRecord(value.chapter3) ? value.chapter3 : {};
    const routes = schema.videoIdsByItem ?? {};
    save.chapter3.videos = restoreVideos(chapter3.videos, save, routes);
    if (chapter3.celebrationCompleted === true) {
      return {
        status: 'ready',
        save: finishCelebration(save, routes),
        migrated,
      };
    }
  } else {
    for (const item of Object.values(save.items)) item.delivered = false;
  }
  return { status: 'ready', save, migrated };
}

export function readTownSave(
  storage: TownStorage | null | undefined,
  schema: TownSaveSchema,
): TownSaveRead {
  if (!storage) return { status: 'unavailable' };
  let raw: string | null;
  try {
    raw = storage.getItem(TOWN_SAVE_KEY);
  } catch {
    return { status: 'unavailable' };
  }
  if (raw === null) return { status: 'missing' };
  try {
    return restoreSave(JSON.parse(raw) as unknown, schema);
  } catch {
    return { status: 'invalid' };
  }
}

export function writeTownSave(
  storage: TownStorage | null | undefined,
  save: TownSave,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      TOWN_SAVE_KEY,
      JSON.stringify({ ...save, updatedAt: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearTownSave(
  storage: TownStorage | null | undefined,
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(TOWN_SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
