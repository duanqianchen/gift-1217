import layout from './townMap.json';
import {
  decorFootprint,
  footprint,
  lakeBounds,
  outdoorDecorations,
  roomObstacles,
} from './fixtures';
import { walkable, type Playfield } from './walk';

export interface WorldLocation {
  sceneId: string;
  x: number;
  y: number;
}

interface TargetLabel {
  id: string;
  label: string;
}

export type WorldTarget = TargetLabel &
  (
    | { kind: 'portal'; destination: WorldLocation }
    | { kind: 'npc' | 'prop' | 'gate' }
  );

export interface WorldActor {
  sceneId: string;
  id: string;
  label: string;
  x: number;
  y: number;
  kind: 'npc' | 'prop';
  sprite?: string;
  palette?: string;
  idleAnimation?: 'blink' | 'still';
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

type BuildingLayout = (typeof layout.locations)[number] & {
  facade?: string;
  interior?: string;
  doorOffsetX?: number;
  doorOffsetY?: number;
};

type GateLayout = typeof layout.gate & { facade?: string; openFacade?: string };

export const townMap = {
  ...layout,
  gate: layout.gate as GateLayout,
  locations: (layout.locations as BuildingLayout[]).map((location) => ({
    ...location,
    doorX: location.x + (location.doorOffsetX ?? 0),
    doorY: location.y + (location.doorOffsetY ?? 15),
  })),
};

export type TownBuilding = (typeof townMap.locations)[number];
export const townSpawn: WorldLocation = townMap.spawn;
export const sceneNames: Record<string, string> = Object.fromEntries([
  ['town', '冬日小镇'],
  ...townMap.locations.map(({ id, label }) => [id, label]),
]);

const outdoorField: Playfield = {
  bounds: {
    x: 17,
    y: 94,
    width: townMap.width - 34,
    height: townMap.height - 105,
  },
  obstacles: [
    ...townMap.locations.map(({ x, y }) => footprint(x, y)),
    footprint(townMap.gate.x, townMap.gate.y, true),
    ...outdoorDecorations.map(decorFootprint),
    lakeBounds,
  ],
};

const indoorField: Playfield = {
  bounds: {
    x: 33,
    y: 89,
    width: townMap.room.width - 66,
    height: townMap.room.height - 107,
  },
  obstacles: roomObstacles,
};

export function worldPlayfield(sceneId: string) {
  return sceneId === 'town' ? outdoorField : indoorField;
}

export function roomSpawn(sceneId: string): WorldLocation {
  return { sceneId, x: townMap.room.spawnX, y: townMap.room.spawnY };
}

export function townReturn(building: TownBuilding): WorldLocation {
  return { sceneId: 'town', x: building.doorX, y: building.doorY + 17 };
}

export function normalizeLocation(location: WorldLocation): WorldLocation {
  if (
    location.sceneId !== 'town' &&
    !townMap.locations.some(({ id }) => id === location.sceneId)
  )
    return { ...townSpawn };
  if (walkable(worldPlayfield(location.sceneId), location))
    return { ...location };
  return location.sceneId === 'town'
    ? { ...townSpawn }
    : roomSpawn(location.sceneId);
}
