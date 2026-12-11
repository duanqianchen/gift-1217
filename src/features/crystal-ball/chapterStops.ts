import { catalog, friendIds } from '../town/content';
import { crystalChapterBuildings } from './crystalBuildings';

export const crystalStops = crystalChapterBuildings.map((building, index) => {
  const friend = catalog.friends[friendIds[index]];
  return { ...building, friend, item: catalog.items[friend.itemId] };
});

export type CrystalStop = (typeof crystalStops)[number];
