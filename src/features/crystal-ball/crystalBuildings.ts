export const crystalBuildings = [
  { id: 'inn', label: '暖灯旅馆' },
  { id: 'workshop', label: '礼物工坊' },
  { id: 'chapel', label: '雪地钟楼' },
] as const;

export type BuildingId = (typeof crystalBuildings)[number]['id'];
