import { townMap, worldPlayfield } from '../world/townMap';
import { walkable } from '../world/walk';
import dialogueData from './dialogues.json';
import friendData from './friends.json';
import itemData from './items.json';
import propData from './props.json';
import questData from './quests.json';

export type IdleAnimation = 'blink' | 'still';

export interface FriendConfig {
  id: string;
  name: string;
  sceneId: string;
  x: number;
  y: number;
  sprite: string;
  portrait: string;
  idleAnimation: IdleAnimation;
  firstDialogueId: string;
  activeDialogueId: string;
  completedDialogueId: string;
  repeatDialogueId: string;
  questId: string;
  itemId: string;
  videoId: string;
}

export interface DialogueChoice {
  label: string;
  next: string;
}

export interface DialogueNode {
  text: string;
  next?: string;
  choices?: readonly DialogueChoice[];
}

export interface DialogueConfig {
  id: string;
  start: string;
  nodes: Readonly<Record<string, DialogueNode>>;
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

export interface QuestConfig {
  id: string;
  friendId: string;
  title: string;
  itemId: string;
  steps: readonly QuestStep[];
}

export interface ItemConfig {
  id: string;
  name: string;
  icon: string;
  iconAsset?: string;
  description: string;
  friendId: string;
  questId: string;
  videoId: string;
}

export interface TownPropConfig {
  id: string;
  label: string;
  sceneId: string;
  x: number;
  y: number;
  sprite?: string;
  palette?: string;
}

export interface WorldActor extends TownPropConfig {
  kind: 'npc' | 'prop';
  idleAnimation?: IdleAnimation;
}

interface TownContentSource {
  friends: unknown;
  quests: unknown;
  dialogues: unknown;
  items: unknown;
  props: unknown;
}

export interface TownCatalog {
  friendIds: readonly string[];
  friends: Readonly<Record<string, FriendConfig>>;
  quests: Readonly<Record<string, QuestConfig>>;
  dialogues: Readonly<Record<string, DialogueConfig>>;
  items: Readonly<Record<string, ItemConfig>>;
  props: Readonly<Record<string, TownPropConfig>>;
}

export const friendIds = [
  'friend-01',
  'friend-02',
  'friend-03',
  'friend-04',
  'friend-05',
  'friend-06',
  'friend-07',
  'friend-08',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(record: object, key: string) {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
}

function isAssetPath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^assets\/town\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:png|webp)$/i.test(value)
  );
}

function isArtReference(value: unknown): value is string {
  return (
    isAssetPath(value) ||
    (typeof value === 'string' && /^placeholder:[a-z0-9-]+$/.test(value))
  );
}

function hasPosition(row: Record<string, unknown>) {
  return (
    isId(row.sceneId) &&
    typeof row.x === 'number' &&
    Number.isFinite(row.x) &&
    row.x >= 0 &&
    typeof row.y === 'number' &&
    Number.isFinite(row.y) &&
    row.y >= 0
  );
}

function isFriend(value: unknown): value is FriendConfig {
  if (!isRecord(value)) return false;
  const referenceIds = [
    value.id,
    value.firstDialogueId,
    value.activeDialogueId,
    value.completedDialogueId,
    value.repeatDialogueId,
    value.questId,
    value.itemId,
    value.videoId,
  ];
  return (
    referenceIds.every(isId) &&
    isText(value.name) &&
    hasPosition(value) &&
    isArtReference(value.sprite) &&
    isArtReference(value.portrait) &&
    (value.idleAnimation === 'blink' || value.idleAnimation === 'still')
  );
}

function isItem(value: unknown): value is ItemConfig {
  return (
    isRecord(value) &&
    [value.id, value.friendId, value.questId, value.videoId].every(isId) &&
    [value.name, value.icon, value.description].every(isText) &&
    (value.iconAsset === undefined || isAssetPath(value.iconAsset))
  );
}

function isProp(value: unknown): value is TownPropConfig {
  return (
    isRecord(value) &&
    isId(value.id) &&
    isText(value.label) &&
    hasPosition(value) &&
    (value.sprite === undefined || isArtReference(value.sprite)) &&
    (value.palette === undefined || isText(value.palette))
  );
}

function isDialogueChoice(value: unknown): value is DialogueChoice {
  return isRecord(value) && isText(value.label) && isId(value.next);
}

function isDialogueNode(value: unknown): value is DialogueNode {
  if (!isRecord(value) || !isText(value.text)) return false;
  if (value.choices !== undefined) {
    return (
      value.next === undefined &&
      Array.isArray(value.choices) &&
      value.choices.length >= 2 &&
      value.choices.every(isDialogueChoice)
    );
  }
  return value.next === undefined || isId(value.next);
}

function isDialogue(value: unknown): value is DialogueConfig {
  return (
    isRecord(value) &&
    isId(value.id) &&
    isId(value.start) &&
    isRecord(value.nodes) &&
    Object.entries(value.nodes).every(
      ([id, node]) => isId(id) && isDialogueNode(node),
    )
  );
}

function isOption(value: unknown): value is { id: string; label: string } {
  return isRecord(value) && isId(value.id) && isText(value.label);
}

function isStep(value: unknown): value is QuestStep {
  if (!isRecord(value) || !isId(value.id) || !isText(value.objective))
    return false;
  switch (value.kind) {
    case 'dialogue':
      return isId(value.dialogueId);
    case 'choice': {
      const { options, answerId } = value;
      return (
        isText(value.prompt) &&
        isText(value.hint) &&
        isId(answerId) &&
        Array.isArray(options) &&
        options.length >= 2 &&
        options.every(isOption) &&
        new Set(options.map(({ id }) => id)).size === options.length &&
        options.some(({ id }) => id === answerId)
      );
    }
    case 'riddle':
      return (
        isText(value.prompt) &&
        isText(value.hint) &&
        Array.isArray(value.answers) &&
        value.answers.length > 0 &&
        value.answers.every(isText)
      );
    case 'find':
    case 'visit':
      return isId(value.targetId);
    case 'custom':
      return (
        isId(value.handler) &&
        isText(value.prompt) &&
        (value.hint === undefined || isText(value.hint))
      );
    default:
      return false;
  }
}

function isQuest(value: unknown): value is QuestConfig {
  return (
    isRecord(value) &&
    [value.id, value.friendId, value.itemId].every(isId) &&
    isText(value.title) &&
    Array.isArray(value.steps) &&
    value.steps.length > 0 &&
    value.steps.every(isStep) &&
    new Set(value.steps.map(({ id }) => id)).size === value.steps.length
  );
}

function indexRows<T extends { id: string }>(
  raw: unknown,
  isRow: (value: unknown) => value is T,
  name: string,
): Readonly<Record<string, T>> {
  if (!Array.isArray(raw) || !raw.every(isRow))
    throw new Error('Invalid ' + name + ' configuration');
  const rows = Object.fromEntries(raw.map((row) => [row.id, row]));
  if (Object.keys(rows).length !== raw.length)
    throw new Error('Duplicate ' + name + ' ID');
  return rows;
}

function nextNodes(node: DialogueNode): readonly string[] {
  if (node.choices) return node.choices.map((choice) => choice.next);
  return node.next ? [node.next] : [];
}

function validateDialogue({ id, start, nodes }: DialogueConfig) {
  if (!hasOwn(nodes, start)) throw new Error('Missing dialogue start: ' + id);
  const predecessors = new Map<string, string[]>();
  const finishable = new Set<string>();
  const queue: string[] = [];
  for (const [nodeId, node] of Object.entries(nodes)) {
    const next = nextNodes(node);
    if (next.length === 0) {
      finishable.add(nodeId);
      queue.push(nodeId);
    }
    for (const target of next) {
      if (!hasOwn(nodes, target))
        throw new Error('Missing dialogue node: ' + id + '/' + target);
      const parents = predecessors.get(target) ?? [];
      parents.push(nodeId);
      predecessors.set(target, parents);
    }
  }
  for (const nodeId of queue) {
    for (const parent of predecessors.get(nodeId) ?? []) {
      if (finishable.has(parent)) continue;
      finishable.add(parent);
      queue.push(parent);
    }
  }
  if (finishable.size !== Object.keys(nodes).length)
    throw new Error('Dialogue has no way to finish: ' + id);
}

function validateActorPlacements(
  friends: TownCatalog['friends'],
  props: TownCatalog['props'],
) {
  const registeredRooms = new Set<string>();
  const roomByFriend = new Map<string, string>();
  const occupied = new Set<string>();

  function occupy(sceneId: string, x: number, y: number, label: string) {
    const position = sceneId + ':' + x + ':' + y;
    if (occupied.has(position))
      throw new Error('Duplicate actor position: ' + label);
    occupied.add(position);
  }

  for (const room of townMap.locations) {
    if (room.id === 'town' || registeredRooms.has(room.id)) {
      throw new Error('Duplicate town room registration: ' + room.id);
    }
    registeredRooms.add(room.id);
    occupy(room.id, townMap.room.exitX, townMap.room.exitY, 'room exit');
    occupy(room.id, townMap.room.spawnX, townMap.room.spawnY, 'room entrance');
    if (!hasOwn(friends, room.friendId)) continue;
    if (roomByFriend.has(room.friendId)) {
      throw new Error('Duplicate friend room registration: ' + room.friendId);
    }
    roomByFriend.set(room.friendId, room.id);
  }

  for (const friend of Object.values(friends)) {
    if (
      roomByFriend.get(friend.id) !== friend.sceneId ||
      !walkable(worldPlayfield(friend.sceneId), friend)
    ) {
      throw new Error('Invalid friend scene placement: ' + friend.id);
    }
    occupy(friend.sceneId, friend.x, friend.y, friend.id);
  }

  for (const prop of Object.values(props)) {
    if (
      !registeredRooms.has(prop.sceneId) ||
      !walkable(worldPlayfield(prop.sceneId), prop)
    ) {
      throw new Error('Invalid prop scene placement: ' + prop.id);
    }
    occupy(prop.sceneId, prop.x, prop.y, prop.id);
  }
}

export function parseTownCatalog(source: TownContentSource): TownCatalog {
  const friends = indexRows(source.friends, isFriend, 'friend');
  const items = indexRows(source.items, isItem, 'item');
  const quests = indexRows(source.quests, isQuest, 'quest');
  const dialogues = indexRows(source.dialogues, isDialogue, 'dialogue');
  const props = indexRows(source.props, isProp, 'prop');
  if (
    Object.keys(friends).length !== friendIds.length ||
    friendIds.some((id) => !hasOwn(friends, id))
  ) {
    throw new Error('Town requires friend-01 through friend-08');
  }
  if (
    Object.keys(items).length !== friendIds.length ||
    Object.keys(quests).length !== friendIds.length
  ) {
    throw new Error('Town requires exactly eight linked quests and items');
  }
  validateActorPlacements(friends, props);

  const videoIds = new Set<string>();
  for (const friendId of friendIds) {
    const friend = friends[friendId];
    const item = hasOwn(items, friend.itemId) && items[friend.itemId];
    const quest = hasOwn(quests, friend.questId) && quests[friend.questId];
    if (
      !item ||
      !quest ||
      item.friendId !== friendId ||
      quest.friendId !== friendId ||
      item.questId !== quest.id ||
      quest.itemId !== item.id ||
      item.videoId !== friend.videoId
    ) {
      throw new Error('Invalid quest and item linkage: ' + friendId);
    }
    if (videoIds.has(friend.videoId))
      throw new Error('Duplicate video linkage: ' + friendId);
    videoIds.add(friend.videoId);
    for (const dialogueId of [
      friend.firstDialogueId,
      friend.activeDialogueId,
      friend.completedDialogueId,
      friend.repeatDialogueId,
    ]) {
      if (!hasOwn(dialogues, dialogueId))
        throw new Error('Missing friend dialogue: ' + dialogueId);
    }
  }

  for (const quest of Object.values(quests)) {
    for (const step of quest.steps) {
      if (step.kind === 'dialogue' && !hasOwn(dialogues, step.dialogueId)) {
        throw new Error('Missing quest dialogue: ' + step.dialogueId);
      }
      if (
        (step.kind === 'find' || step.kind === 'visit') &&
        !hasOwn(props, step.targetId)
      ) {
        throw new Error('Missing world target: ' + step.targetId);
      }
    }
  }
  for (const dialogue of Object.values(dialogues)) validateDialogue(dialogue);

  return { friendIds, friends, items, quests, dialogues, props };
}

export const catalog = parseTownCatalog({
  friends: friendData,
  items: itemData,
  quests: questData,
  dialogues: dialogueData,
  props: propData,
});

export const worldActors: readonly WorldActor[] = [
  ...friendIds.map((id): WorldActor => {
    const { name, sceneId, x, y, sprite, idleAnimation } = catalog.friends[id];
    return {
      id,
      kind: 'npc',
      label: name,
      sceneId,
      x,
      y,
      sprite,
      idleAnimation,
    };
  }),
  ...Object.values(catalog.props).map((prop): WorldActor => ({
    ...prop,
    kind: 'prop',
  })),
];
