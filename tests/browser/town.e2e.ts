import { mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type {
  DialogueConfig,
  FriendConfig,
  ItemConfig,
  QuestConfig,
  TownPropConfig,
} from '../../src/features/town/content';
import {
  TOWN_SAVE_KEY,
  type TownLocation,
  type TownSave,
} from '../../src/features/town/core';
import type { TownBuilding } from '../../src/features/town/world/townMap';
import { finishDeliveryJourney } from './helpers/delivery-journey';

function fixture<T>(path: string): T {
  return JSON.parse(
    readFileSync(
      new URL(`../../src/features/town/${path}.json`, import.meta.url),
      'utf8',
    ),
  ) as T;
}

function byId<T extends { id: string }>(entries: T[]) {
  return Object.fromEntries(entries.map((entry) => [entry.id, entry]));
}

const friends = fixture<FriendConfig[]>('content/friends');
const catalog = {
  friends: byId(friends),
  quests: byId(fixture<QuestConfig[]>('content/quests')),
  dialogues: byId(fixture<DialogueConfig[]>('content/dialogues')),
  items: byId(fixture<ItemConfig[]>('content/items')),
};
const worldActors = [...friends, ...fixture<TownPropConfig[]>('content/props')];
const layout = fixture<{
  spawn: TownLocation;
  gate: { x: number; y: number };
  room: { exitX: number; exitY: number };
  locations: Omit<TownBuilding, 'doorX' | 'doorY'>[];
}>('world/townMap');
const townMap = {
  ...layout,
  locations: layout.locations.map((room) => ({
    ...room,
    doorX: room.x + (room.doorOffsetX ?? 0),
    doorY: room.y + (room.doorOffsetY ?? 15),
  })),
};
const townSpawn = layout.spawn;

test('opens the core menu and keeps the device diagnostics reachable', async ({
  page,
}) => {
  await page.goto('./');
  await expect(
    page.getByRole('heading', { name: '第1217号礼物' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '开始新游戏' })).toBeEnabled();
  await page.getByRole('link', { name: '设备诊断' }).click();
  await expect(page.locator('#browser-checks')).toBeVisible();
});

const getStage = (page: Page) => page.getByTestId('town-stage');
const northLane = 241;
const southLane = 730;
const northPlazaEdge = 427;
const southPlazaEdge = 514;
const treeDetourX = 614;

async function gamePosition(page: Page) {
  return getStage(page).evaluate((node) => ({
    x: Number(node.dataset.playerX),
    y: Number(node.dataset.playerY),
  }));
}

async function walkAxis(page: Page, axis: 'x' | 'y', destination: number) {
  const position = await gamePosition(page);
  const from = position[axis];
  const tolerance = 4;
  if (Math.abs(from - destination) <= tolerance) return;
  const forward = from < destination;
  const key =
    axis === 'x'
      ? forward
        ? 'ArrowRight'
        : 'ArrowLeft'
      : forward
        ? 'ArrowDown'
        : 'ArrowUp';
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(
      ({ axis, destination, forward, tolerance }) => {
        const stage = document.querySelector<HTMLElement>(
          '[data-testid="town-stage"]',
        );
        const position = Number(
          axis === 'x' ? stage?.dataset.playerX : stage?.dataset.playerY,
        );
        return forward
          ? position >= destination - tolerance
          : position <= destination + tolerance;
      },
      { axis, destination, forward, tolerance },
      { timeout: 9000 },
    );
  } catch (cause) {
    throw new Error(
      `Could not move on ${axis} from (${position.x}, ${position.y}) to ${destination}. Actual: ${JSON.stringify(await gamePosition(page))}`,
      { cause },
    );
  } finally {
    await page.keyboard.up(key);
  }
}

async function enterGame(page: Page, continuing = false) {
  await page
    .getByRole('button', {
      name: continuing ? '继续游戏' : '开始新游戏',
      exact: true,
    })
    .click();
  if (!continuing) {
    await expect(getStage(page)).toHaveAttribute('data-scene', 'town');
  }
  await expect(getStage(page).locator('canvas')).toBeVisible();
  await expect(getStage(page)).toHaveAttribute('data-player-x', /^\d/);
  await expect(getStage(page)).toHaveAttribute('data-world-state', 'ready');
}

async function readProgress(page: Page): Promise<TownSave> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) throw new Error('Expected a persisted town save');
    return JSON.parse(raw) as TownSave;
  }, TOWN_SAVE_KEY);
}

async function outdoorApproach(
  page: Page,
  x: number,
  y: number,
  canCapture = false,
) {
  await expect(getStage(page)).toHaveAttribute('data-scene', 'town');
  const position = await gamePosition(page);
  const currentLane = position.y < 500 ? northLane : southLane;
  const nextLane = y < 500 ? northLane : southLane;
  await walkAxis(page, 'y', currentLane);
  if (currentLane !== nextLane) {
    const headingNorth = nextLane === northLane;
    // Follow the wide central road between lamps, then pass just east of the tree.
    await walkAxis(page, 'x', townSpawn.x);
    await walkAxis(page, 'y', headingNorth ? southPlazaEdge : northPlazaEdge);
    await walkAxis(page, 'x', treeDetourX);
    if (canCapture) await capture(page, '02-town-square');
    await walkAxis(page, 'y', headingNorth ? northPlazaEdge : southPlazaEdge);
    await walkAxis(page, 'x', townSpawn.x);
    await walkAxis(page, 'y', nextLane);
  }
  await walkAxis(page, 'x', x);
  await walkAxis(page, 'y', y);
}

async function openRoom(
  page: Page,
  room: (typeof townMap.locations)[number],
  interact = true,
) {
  await outdoorApproach(
    page,
    room.doorX,
    room.doorY + (room.y < 500 ? 16 : 17),
  );
  await expect(getStage(page)).toHaveAttribute('data-nearby', room.id);
  if (interact) {
    await page.keyboard.press('e');
    await expect(getStage(page)).toHaveAttribute('data-scene', room.id);
    await expect(getStage(page)).toHaveAttribute('data-world-state', 'ready');
  }
}

async function approachActor(page: Page, id: string) {
  const actor = worldActors.find((entry) => entry.id === id);
  if (!actor) throw new Error(`Missing authored actor ${id}`);
  await expect(getStage(page)).toHaveAttribute('data-scene', actor.sceneId);
  await walkAxis(page, 'y', 154);
  await walkAxis(page, 'x', actor.x);
  await expect(getStage(page)).toHaveAttribute('data-nearby', id);
}

async function leaveRoom(page: Page, roomId: string) {
  await walkAxis(page, 'y', 154);
  await walkAxis(page, 'x', townMap.room.exitX);
  await walkAxis(page, 'y', townMap.room.exitY - 13);
  await expect(getStage(page)).toHaveAttribute('data-nearby', `exit:${roomId}`);
  await page.keyboard.press('e');
  await expect(getStage(page)).toHaveAttribute('data-scene', 'town');
  await expect(getStage(page)).toHaveAttribute('data-world-state', 'ready');
}

async function talk(page: Page, dialogueId: string, captureName?: string) {
  const script = catalog.dialogues[dialogueId];
  const dialog = page.locator(`[data-dialogue-id="${dialogueId}"]`);
  await expect(dialog).toBeVisible();
  if (captureName) {
    const before = await gamePosition(page);
    await page.keyboard.down('ArrowRight');
    try {
      await page.waitForTimeout(240);
      await page.keyboard.press('e');
    } finally {
      await page.keyboard.up('ArrowRight');
    }
    expect(await gamePosition(page)).toEqual(before);
    await expect(dialog).toHaveCount(1);
  }
  let nodeId = script.start;
  for (let step = 0; step < Object.keys(script.nodes).length + 1; step += 1) {
    const node = script.nodes[nodeId];
    const reveal = dialog.locator('[data-dialogue-reveal]');
    if (await reveal.isVisible()) await reveal.click();
    if (captureName && step === 0) await capture(page, captureName);
    if (node.choices?.length) {
      await dialog.locator('[data-dialogue-option="0"]').click();
      nodeId = node.choices[0].next;
      continue;
    }
    await dialog.locator('[data-dialogue-next]').click();
    if (!node.next) {
      await expect(dialog).toHaveCount(0);
      return;
    }
    nodeId = node.next;
  }
  throw new Error(`Dialogue ${dialogueId} has no reachable ending during play`);
}

async function capture(page: Page, name: string) {
  const directory = process.env.GIFT_TOWN_SCREENSHOTS;
  if (
    !directory ||
    page.context().browser()?.browserType().name() !== 'chromium'
  )
    return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: join(directory, `${name}.png`),
    animations: 'disabled',
  });
}

test('plays all eight quests from a fresh start, retries choices, resumes, and opens the chapter gate', async ({
  page,
}) => {
  const fullJourney = process.env.GIFT_FULL_DELIVERY_JOURNEY === '1';
  test.setTimeout(fullJourney ? 600_000 : 360_000);
  await page.goto('./');
  await expect(page.getByTestId('town-menu')).toBeVisible();
  if (fullJourney) {
    await expect(
      page.getByRole('button', { name: '继续游戏', exact: true }),
    ).toHaveCount(0);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), TOWN_SAVE_KEY),
    ).toBeNull();
  }
  await capture(page, '01-menu');
  await enterGame(page);
  const stage = getStage(page);
  const gate = page.getByRole('dialog', { name: '神秘礼物屋' });
  const password = page.getByLabel('四位数字密码');

  await outdoorApproach(page, townMap.gate.x, townMap.gate.y + 31, true);
  await expect(stage).toHaveAttribute('data-nearby', 'gift-house');
  const beforeWall = await gamePosition(page);
  await page.keyboard.down('ArrowUp');
  try {
    // Give the player time to reach the building from its doorstep and push against it.
    await page.waitForTimeout(700);
  } finally {
    await page.keyboard.up('ArrowUp');
  }
  const wall = await gamePosition(page);
  expect(wall.y).toBeLessThan(beforeWall.y);
  expect(wall.y).toBeGreaterThan(townMap.gate.y);
  await page.keyboard.press('e');
  await expect(gate).toBeVisible();
  await expect(gate).toContainText('0 / 8');
  await expect(password).toBeHidden();
  await page.getByRole('button', { name: '关闭窗口' }).click();

  const order = [2, 0, 7, 5, 1, 3, 4, 6];
  for (const [index, roomIndex] of order.entries()) {
    const room = townMap.locations[roomIndex];
    const friend = catalog.friends[room.friendId];
    const quest = catalog.quests[friend.questId];
    await openRoom(page, room);
    if (index === 0) await capture(page, '08-interior');
    for (const [stepIndex, step] of quest.steps.entries()) {
      if (step.kind === 'find' || step.kind === 'visit') {
        await approachActor(page, step.targetId);
        await page.keyboard.press('e');
      } else {
        await approachActor(page, friend.id);
        await page.keyboard.press('e');
        if (step.kind === 'dialogue') {
          await talk(
            page,
            step.dialogueId,
            index === 0 && stepIndex === 0 ? '03-npc-dialogue' : undefined,
          );
        } else if (step.kind === 'choice') {
          const prompt = page.locator(`[data-quest-step="${step.id}"]`);
          await expect(prompt).toBeVisible();
          const wrong = step.options.find(
            (option) => option.id !== step.answerId,
          );
          if (!wrong)
            throw new Error(`${quest.id} needs a wrong-answer branch`);
          await prompt.locator(`[data-answer="${wrong.id}"]`).click();
          await expect(prompt).toContainText(step.hint);
          await prompt.locator(`[data-answer="${step.answerId}"]`).click();
          await expect(prompt).toHaveCount(0);
        } else if (step.kind === 'riddle') {
          const prompt = page.locator(`[data-quest-step="${step.id}"]`);
          await expect(prompt).toBeVisible();
          const answer = page.getByLabel('你的答案');
          const submit = page.getByRole('button', { name: '提交答案' });
          await answer.fill('还没找到');
          await submit.click();
          await expect(prompt).toContainText(step.hint);
          await answer.fill(step.answers[0]);
          await submit.click();
          await expect(prompt).toHaveCount(0);
        } else {
          throw new Error(
            `Provide a harmless test action for custom mission step ${step.id}`,
          );
        }
      }
      await expect
        .poll(
          async () => (await readProgress(page)).quests[quest.id]?.stepIndex,
        )
        .toBe(stepIndex + 1);
      if (index === 0 && stepIndex === 0) {
        await page.reload();
        await enterGame(page, true);
        await expect(stage).toHaveAttribute('data-scene', room.id);
        expect(
          (await readProgress(page)).quests[quest.id].completedStepIds,
        ).toEqual([step.id]);
      }
    }

    await approachActor(page, friend.id);
    await page.keyboard.press('e');
    await talk(page, friend.completedDialogueId);
    await expect(page.getByTestId('town-count')).toContainText(
      `${index + 1} / 8`,
    );
    const withGift = await readProgress(page);
    expect(withGift.items[friend.itemId]).toEqual({
      obtained: true,
      delivered: false,
    });
    expect(withGift.quests[quest.id].status).toBe('completed');
    if (index === 0) {
      await expect(stage).toHaveAttribute('data-nearby', friend.id);
      await page.keyboard.press('e');
      await talk(page, friend.repeatDialogueId);
      expect((await readProgress(page)).items).toEqual(withGift.items);
    }
    await leaveRoom(page, room.id);
  }

  await page.getByRole('button', { name: '背包', exact: true }).click();
  await expect(page.locator('[data-item][data-obtained="true"]')).toHaveCount(
    8,
  );
  const firstItem = Object.values(catalog.items)[0];
  await page.locator(`[data-item="${firstItem.id}"]`).click();
  await expect(page.getByRole('dialog', { name: '背包' })).toContainText(
    firstItem.description,
  );
  await capture(page, '04-inventory');
  await page.getByRole('button', { name: '关闭窗口' }).click();

  await outdoorApproach(page, townMap.gate.x, townMap.gate.y + 31);
  await expect(stage).toHaveAttribute('data-nearby', 'gift-house');
  await page.keyboard.press('e');
  await expect(password).toBeVisible();
  await capture(page, '05-password');
  const verify = page.getByRole('button', { name: '验证密码' });
  await password.fill('1216');
  await verify.click();
  await expect(gate).toBeVisible();
  await expect(gate.getByRole('status')).toBeVisible();
  expect((await readProgress(page)).passwordVerified).toBe(false);
  await page.evaluate(() => {
    window.addEventListener(
      'gift1217:chapter-change',
      (event) => {
        document.documentElement.dataset.townTransition = JSON.stringify(
          (event as CustomEvent).detail,
        );
      },
      { once: true },
    );
  });
  await password.fill('1217');
  await verify.click();
  const transition = page.getByTestId('crystal-chapter');
  await expect(transition).toBeVisible();
  expect(
    await page.evaluate(() =>
      JSON.parse(document.documentElement.dataset.townTransition ?? 'null'),
    ),
  ).toEqual({ chapter: 'crystal-ball', itemIds: Object.keys(catalog.items) });
  expect(await readProgress(page)).toMatchObject({
    chapter: 'crystal-ball',
    giftHouseUnlocked: true,
    passwordVerified: true,
  });
  expect(
    Object.values((await readProgress(page)).items).every(
      ({ delivered }) => !delivered,
    ),
  ).toBe(true);
  await capture(page, '06-chapter-transition');
  await page.reload();
  await page.getByRole('button', { name: '继续游戏', exact: true }).click();
  await expect(transition).toBeVisible();
  if (fullJourney) {
    const orderedItems = [...friends]
      .sort((left, right) => left.id.localeCompare(right.id))
      .map((friend) => catalog.items[friend.itemId]);
    await finishDeliveryJourney(page, orderedItems);
  }
});

test('a real touch joystick moves, releases on cancellation, and a second touch can open a door', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Multi-touch event injection uses Chromium DevTools.',
  );
  await page.goto('./');
  await enterGame(page);
  const stick = page.getByTestId('town-joystick');
  const center = async () => {
    const box = await stick.boundingBox();
    if (!box) throw new Error('Touch joystick is outside the viewport');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 0 };
  };
  await stick.scrollIntoViewIfNeeded();
  const first = await center();
  const client = await page.context().newCDPSession(page);
  try {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...first, x: first.x - 25 }],
    });
    await expect
      .poll(async () => (await gamePosition(page)).x)
      .toBeLessThan(townSpawn.x - 25);
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchCancel',
      touchPoints: [],
    });
    await page.waitForTimeout(120);
    const cancelled = await gamePosition(page);
    await page.waitForTimeout(200);
    expect(await gamePosition(page)).toEqual(cancelled);

    const room = townMap.locations[5];
    await openRoom(page, room, false);
    const interact = page.getByRole('button', { name: '互动', exact: true });
    await expect(interact).toBeEnabled();
    const box = await interact.boundingBox();
    if (!box) throw new Error('Interaction button is outside the viewport');
    const primary = await center();
    const secondary = {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      id: 1,
    };
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [primary],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [primary, secondary],
    });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(getStage(page)).toHaveAttribute('data-scene', room.id);
  } finally {
    await client.detach();
  }
});

test('starts a fresh desktop game and replaces a broken save safely', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
  });
  try {
    const page = await context.newPage();
    await page.addInitScript((key) => {
      if (sessionStorage.getItem('broken-test-save')) return;
      sessionStorage.setItem('broken-test-save', '1');
      localStorage.setItem(key, '{broken');
    }, TOWN_SAVE_KEY);
    await page.goto('./');
    await expect(
      page.getByRole('button', { name: '继续游戏', exact: true }),
    ).toHaveCount(0);
    await enterGame(page);
    await expect.poll(async () => (await readProgress(page)).version).toBe(2);
    await page.keyboard.down('d');
    try {
      await expect
        .poll(async () => (await gamePosition(page)).x)
        .toBeGreaterThan(townSpawn.x + 22);
    } finally {
      await page.keyboard.up('d');
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(1440);
    expect(
      await page.evaluate(() => ({
        touchPoints: navigator.maxTouchPoints,
        pixelRatio: window.devicePixelRatio,
        finePointer: matchMedia('(pointer: fine)').matches,
      })),
    ).toEqual({ touchPoints: 0, pixelRatio: 1, finePointer: true });
    await capture(page, '07-desktop-town');
    await page.reload();
    await expect(
      page.getByRole('button', { name: '继续游戏', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: '开始新游戏', exact: true }).click();
    await expect(
      page.getByRole('dialog', { name: '开始新的寻访？' }),
    ).toBeVisible();
    await page.getByRole('button', { name: '取消', exact: true }).click();
    await enterGame(page, true);
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page.getByRole('button', { name: '重置存档', exact: true }).click();
    await expect(
      page.getByRole('dialog', { name: '确认重置存档' }),
    ).toBeVisible();
    expect((await readProgress(page)).version).toBe(2);
    await page
      .getByRole('button', { name: '清除并回到菜单', exact: true })
      .click();
    await expect(
      page.getByRole('button', { name: '开始新游戏', exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate((key) => localStorage.getItem(key), TOWN_SAVE_KEY),
    ).toBeNull();
  } finally {
    await context.close();
  }
});
