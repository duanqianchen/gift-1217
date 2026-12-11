export const crystalBuildings = [
  { id: 'inn', label: '暖灯旅馆' },
  { id: 'workshop', label: '礼物工坊' },
  { id: 'chapel', label: '雪地钟楼' },
] as const;

export const crystalChapterBuildings = [
  { id: 'cafe', label: '咖啡馆' },
  { id: 'library', label: '图书馆' },
  { id: 'gift-shop', label: '礼品店' },
  { id: 'bakery', label: '面包房' },
  { id: 'flower-shop', label: '花店' },
  { id: 'post-office', label: '邮局' },
  { id: 'music-house', label: '音乐屋' },
  { id: 'ice-lake-cabin', label: '冰湖小屋' },
] as const;

export type DiagnosticBuildingId = (typeof crystalBuildings)[number]['id'];
export type ChapterBuildingId = (typeof crystalChapterBuildings)[number]['id'];
export type BuildingId = DiagnosticBuildingId | ChapterBuildingId;
export type CrystalVariant = 'diagnostic' | 'chapter';
