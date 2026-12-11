import { giftHouseReady } from './progress';
import type { TownSave, VideoProgress } from './types';

export type CrystalVideoRoutes = Readonly<Record<string, string>>;

export function deliverCrystalGift(
  save: TownSave,
  routes: CrystalVideoRoutes,
  itemId: string,
): TownSave {
  const item = save.items[itemId];
  const videoId = Object.hasOwn(routes, itemId) ? routes[itemId] : undefined;
  if (
    save.chapter !== 'crystal-ball' ||
    !save.passwordVerified ||
    !videoId ||
    !item?.obtained ||
    item.delivered
  )
    return save;

  return {
    ...save,
    items: { ...save.items, [itemId]: { ...item, delivered: true } },
    chapter3: {
      ...save.chapter3,
      videos: {
        ...save.chapter3.videos,
        [videoId]: { unlocked: true, watched: false, resumeSeconds: 0 },
      },
    },
  };
}

export function recordCrystalVideo(
  save: TownSave,
  routes: CrystalVideoRoutes,
  videoId: string,
  progress: { seconds: number } | { watched: true },
): TownSave {
  const current = save.chapter3.videos[videoId];
  const delivered = Object.entries(routes).some(
    ([itemId, id]) => id === videoId && save.items[itemId]?.delivered,
  );
  if (
    save.chapter !== 'crystal-ball' ||
    !save.passwordVerified ||
    !delivered ||
    !current?.unlocked
  )
    return save;

  const next: VideoProgress = { ...current };
  if ('watched' in progress) {
    next.watched = true;
    next.resumeSeconds = 0;
  } else {
    if (!Number.isFinite(progress.seconds) || progress.seconds < 0) return save;
    next.resumeSeconds = progress.seconds;
  }
  if (
    next.watched === current.watched &&
    next.resumeSeconds === current.resumeSeconds
  )
    return save;
  return {
    ...save,
    chapter3: {
      ...save.chapter3,
      videos: { ...save.chapter3.videos, [videoId]: next },
    },
  };
}

export function canCelebrate(
  save: TownSave,
  routes: CrystalVideoRoutes,
): boolean {
  if (
    save.chapter !== 'crystal-ball' ||
    !save.passwordVerified ||
    !giftHouseReady(save, Object.keys(routes))
  )
    return false;

  const entries = Object.entries(routes);
  const videoIds = new Set(entries.map(([, videoId]) => videoId));
  return (
    videoIds.size === entries.length &&
    entries.every(([itemId, videoId]) => {
      const video = save.chapter3.videos[videoId];
      return save.items[itemId].delivered && video?.unlocked && video.watched;
    })
  );
}

export function finishCelebration(
  save: TownSave,
  routes: CrystalVideoRoutes,
): TownSave {
  if (
    (save.chapter3.celebrationCompleted && save.chapter3.memorialMode) ||
    !canCelebrate(save, routes)
  )
    return save;

  return {
    ...save,
    chapter3: {
      ...save.chapter3,
      celebrationCompleted: true,
      memorialMode: true,
    },
  };
}
