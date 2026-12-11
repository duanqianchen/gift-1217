import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { catalog, type FriendConfig, type QuestStep } from '../content';
import {
  advanceQuest,
  canCelebrate,
  claimQuest,
  clearTownSave,
  finishCelebration,
  giftHouseReady,
  newTownSave,
  questProgress,
  readTownSave,
  startQuest,
  unlockGiftHouse,
  writeTownSave,
  type QuestAttempt,
  type TownSave,
} from '../core';
import {
  sceneNames,
  townMap,
  townSpawn,
  type WorldLocation,
  type WorldTarget,
} from '../world/townMap';
import type { createTownGame } from '../world/createTownGame';
import { TownControls, useTownInput } from './TownControls';
import { TownLobby } from './TownLobby';
import {
  TownDialogue,
  TownGate,
  TownInventory,
  TownItemIcon,
  TownJournal,
  TownMapPanel,
  TownModal,
  TownQuestPrompt,
} from './TownPanels';
import { useTownAudio } from './townAudio';
import './Town.css';

const CrystalChapter = lazy(() => import('../../crystal-ball/CrystalChapter'));
const FinalCelebration = lazy(
  () => import('../../celebration/FinalCelebration'),
);
const MemorialArchive = lazy(() => import('../../celebration/MemorialArchive'));
const videoIdsByItem = Object.fromEntries(
  Object.values(catalog.items).map(({ id, videoId }) => [id, videoId]),
);

export const TOWN_CHAPTER_EVENT = 'gift1217:chapter-change';
const requiredItems = Object.keys(catalog.items);
const sceneLoadTimeout = 20_000;
const saveSchema = {
  spawn: townSpawn,
  quests: catalog.quests,
  videoIdsByItem,
  isLocationValid(location: WorldLocation) {
    if (!Object.prototype.hasOwnProperty.call(sceneNames, location.sceneId))
      return false;
    const bounds = location.sceneId === 'town' ? townMap : townMap.room;
    return (
      location.x >= 0 &&
      location.y >= 0 &&
      location.x <= bounds.width &&
      location.y <= bounds.height
    );
  },
};

function townStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function freshGame() {
  const save = newTownSave(townSpawn);
  save.settings.reducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  return save;
}

const unavailable = '自动存档不可用，可继续游玩本次会话。';
const invalidSave = '读取存档失败，可以开始新的寻访。';

export default function TownGame() {
  const [saved, setSaved] = useState(() =>
    readTownSave(townStorage(), saveSchema),
  );
  const [playing, setPlaying] = useState<TownSave | null>(null);
  const [newConfirm, setNewConfirm] = useState(false);
  const [menuNotice, setMenuNotice] = useState('');
  const audio = useTownAudio();

  function begin(save: TownSave) {
    audio.activate(save.settings.sound);
    const stored = writeTownSave(townStorage(), save);
    setMenuNotice(stored ? '' : unavailable);
    setNewConfirm(false);
    setPlaying(save);
  }

  function home(current: TownSave) {
    const stored = writeTownSave(townStorage(), current);
    setSaved({ status: 'ready', save: current, migrated: false });
    setMenuNotice(stored ? '' : unavailable);
    setPlaying(null);
  }

  function reset() {
    const cleared = clearTownSave(townStorage());
    setSaved({ status: 'missing' });
    setPlaying(null);
    setMenuNotice(
      cleared ? '进度已清除。' : '无法清除浏览器里的存档。可开始新的临时会话。',
    );
  }

  if (playing)
    return (
      <TownPlay
        initial={playing}
        initialStorageFailed={menuNotice === unavailable}
        audio={audio}
        home={home}
        reset={reset}
      />
    );
  const notice =
    menuNotice ||
    (saved.status === 'invalid'
      ? invalidSave
      : saved.status === 'unavailable'
        ? unavailable
        : saved.status === 'ready' && saved.save.chapter3.memorialMode
          ? '继续游戏可打开生日纪念册。'
          : saved.status === 'ready' && saved.migrated
            ? '旧版进度已迁移，可以继续。'
            : '');
  return (
    <>
      <div inert={newConfirm}>
        <TownLobby
          canContinue={saved.status === 'ready'}
          message={notice}
          onContinue={() => {
            if (saved.status === 'ready') begin(saved.save);
          }}
          onNew={() => {
            if (saved.status === 'ready') setNewConfirm(true);
            else begin(freshGame());
          }}
        />
      </div>
      {newConfirm && (
        <TownModal title="开始新的寻访？" close={() => setNewConfirm(false)}>
          <p className="town-panel-copy">确认后会用新游戏覆盖现有进度。</p>
          <div className="town-modal__actions">
            <button
              className="town-button"
              type="button"
              onClick={() => setNewConfirm(false)}
            >
              取消
            </button>
            <button
              className="town-button town-button--primary"
              type="button"
              onClick={() => begin(freshGame())}
            >
              确认开始新游戏
            </button>
          </div>
        </TownModal>
      )}
    </>
  );
}

type PromptStep = Extract<QuestStep, { kind: 'choice' | 'riddle' | 'custom' }>;
type Panel =
  | { kind: 'inventory' | 'journal' | 'map' | 'settings' | 'reset' | 'gate' }
  | {
      kind: 'dialogue';
      friend: FriendConfig;
      dialogueId: string;
      stepId?: string;
      claim?: boolean;
    }
  | { kind: 'prompt'; friend: FriendConfig; step: PromptStep };

type PostTownView = 'crystal' | 'celebration' | 'memorial';

const chapterNames: Record<PostTownView, string> = {
  crystal: '冬日记忆水晶球',
  celebration: '生日庆典',
  memorial: '生日纪念册',
};

function TownPlay({
  initial,
  initialStorageFailed,
  audio,
  home,
  reset,
}: {
  initial: TownSave;
  initialStorageFailed: boolean;
  audio: ReturnType<typeof useTownAudio>;
  home: (save: TownSave) => void;
  reset: () => void;
}) {
  const [save, setSave] = useState(initial);
  const [postTownView, setPostTownView] = useState<PostTownView>(() => {
    if (initial.chapter3.memorialMode) return 'memorial';
    return canCelebrate(initial, videoIdsByItem) ? 'celebration' : 'crystal';
  });
  const liveSave = useRef(initial);
  const position = useRef(initial.location);
  const [sceneId, setSceneId] = useState(initial.location.sceneId);
  const [worldState, setWorldState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [worldAttempt, retryWorld] = useState(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [nearby, setNearby] = useState<WorldTarget | null>(null);
  const [mapLocation, setMapLocation] = useState(initial.location);
  const nearTarget = useRef<WorldTarget | null>(null);
  const gamePaused = useRef(true);
  const sceneChanging = useRef(false);
  const transitionTimeout = useRef<number | undefined>(undefined);
  const [notice, setNotice] = useState('循着路灯，到任意一家还亮着灯的小店。');
  const [saveState, setSaveState] = useState<'ok' | 'error'>(
    initialStorageFailed ? 'error' : 'ok',
  );
  const [reward, setReward] = useState<{ id: string; key: number } | null>(
    null,
  );
  const stage = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createTownGame> | null>(null);
  const lastWrite = useRef(0);
  const lastStep = useRef(0);
  const playable = worldState === 'ready' && !panel && save.chapter === 'town';
  const { getAxis, knob, stickHandlers } = useTownInput(playable, interact);
  const collected = requiredItems.filter(
    (id) => save.items[id]?.obtained,
  ).length;
  const roomFriend = Object.values(catalog.friends).find(
    (friend) => friend.sceneId === sceneId,
  );
  const roomQuest = roomFriend && catalog.quests[roomFriend.questId];
  const roomProgress = roomQuest && questProgress(save, roomQuest);
  const objective =
    roomQuest && roomProgress?.status === 'active'
      ? roomQuest.steps[roomProgress.stepIndex]?.objective
      : roomProgress?.status === 'ready' && roomFriend
        ? `找${roomFriend.name}领取礼物。`
        : undefined;

  useEffect(() => {
    gamePaused.current = !playable;
  }, [playable]);

  useEffect(() => {
    if (!reward) return;
    const timer = window.setTimeout(() => setReward(null), 2900);
    return () => window.clearTimeout(timer);
  }, [reward]);

  function persist(progress = liveSave.current, notify = true) {
    const next = {
      ...progress,
      location: { ...position.current },
      updatedAt: Date.now(),
    };
    liveSave.current = next;
    lastWrite.current = performance.now();
    const stored = writeTownSave(townStorage(), next);
    if (notify) setSaveState(stored ? 'ok' : 'error');
    return next;
  }

  function commit(next: TownSave) {
    setSave(persist(next));
  }

  const pageSave = useEffectEvent(() => {
    persist(liveSave.current, false);
  });
  const saveScene = useEffectEvent(() => {
    persist();
  });
  const updatePosition = useEffectEvent((location: WorldLocation) => {
    const previous = position.current;
    position.current = location;
    if (stage.current) {
      stage.current.dataset.scene = location.sceneId;
      stage.current.dataset.playerX = String(location.x);
      stage.current.dataset.playerY = String(location.y);
    }
    const moved =
      Math.hypot(previous.x - location.x, previous.y - location.y) > 0.4;
    const time = performance.now();
    if (previous.sceneId !== location.sceneId || sceneChanging.current) {
      window.clearTimeout(transitionTimeout.current);
      setSceneId(location.sceneId);
      sceneChanging.current = false;
      setWorldState('ready');
      persist();
    } else if (moved && time - lastWrite.current > 1200) {
      persist();
    }
    if (moved && !gamePaused.current && time - lastStep.current > 320) {
      lastStep.current = time;
      audio.play('step', liveSave.current.settings.sound);
    }
  });

  useEffect(() => {
    const onPageHide = () => {
      pageSave();
    };
    const onHidden = () => {
      if (document.hidden) pageSave();
    };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);

  useEffect(() => {
    if (save.chapter !== 'town') return;
    const host = stage.current;
    if (!host) return;
    let active = true;
    let ready = false;
    const timeout = window.setTimeout(() => {
      if (!active || ready) return;
      active = false;
      scene.current?.destroy();
      scene.current = null;
      setWorldState('error');
    }, sceneLoadTimeout);

    void import('../world/createTownGame')
      .then(({ createTownGame: mount }) => {
        if (!active) return;
        scene.current = mount(host, {
          initial: position.current,
          getAxis,
          isPaused: () => gamePaused.current,
          getReducedMotion: () => liveSave.current.settings.reducedMotion,
          isGateReady: () => giftHouseReady(liveSave.current, requiredItems),
          onNearby(target) {
            if (!active) return;
            nearTarget.current = target;
            host.dataset.nearby = target?.id ?? '';
            setNearby(target);
          },
          onPosition(location) {
            if (active) updatePosition(location);
          },
          onReady() {
            if (!active) return;
            ready = true;
            window.clearTimeout(timeout);
            setWorldState('ready');
            saveScene();
          },
          onError() {
            if (active) {
              window.clearTimeout(timeout);
              window.clearTimeout(transitionTimeout.current);
              sceneChanging.current = false;
              setWorldState('error');
            }
          },
        });
      })
      .catch(() => {
        if (active) setWorldState('error');
      });

    return () => {
      active = false;
      window.clearTimeout(timeout);
      window.clearTimeout(transitionTimeout.current);
      sceneChanging.current = false;
      scene.current?.destroy();
      scene.current = null;
      nearTarget.current = null;
    };
  }, [getAxis, save.chapter, worldAttempt]);

  function open(next: Panel) {
    if (next.kind === 'map') setMapLocation(position.current);
    gamePaused.current = true;
    setPanel(next);
  }
  function close() {
    setPanel(null);
  }

  function nextQuestStep(friend: FriendConfig, attempt: QuestAttempt) {
    const quest = catalog.quests[friend.questId];
    const result = advanceQuest(liveSave.current, quest, attempt);
    if (result.outcome === 'wrong')
      return result.hint ?? '线索还没对上，再试一次。';
    if (result.outcome === 'ignored') return '先完成手册里的当前一步。';
    commit(result.save);
    const progress = questProgress(result.save, quest);
    setNotice(
      progress.status === 'ready'
        ? `线索查清了，回去找${friend.name}。`
        : (quest.steps[progress.stepIndex]?.objective ?? '寻访手册已更新。'),
    );
    close();
    return undefined;
  }

  function talk(friend: FriendConfig) {
    const quest = catalog.quests[friend.questId];
    const game = liveSave.current;
    const progress = questProgress(game, quest);
    audio.play('npc', game.settings.sound);
    if (progress.status === 'not-started') {
      commit(startQuest(game, quest));
      const first = quest.steps[0];
      open({
        kind: 'dialogue',
        friend,
        dialogueId: friend.firstDialogueId,
        stepId:
          first?.kind === 'dialogue' &&
          first.dialogueId === friend.firstDialogueId
            ? first.id
            : undefined,
      });
    } else if (progress.status === 'ready') {
      open({
        kind: 'dialogue',
        friend,
        dialogueId: friend.completedDialogueId,
        claim: true,
      });
    } else if (progress.status === 'completed') {
      open({ kind: 'dialogue', friend, dialogueId: friend.repeatDialogueId });
    } else {
      const step = quest.steps[progress.stepIndex];
      if (step?.kind === 'dialogue')
        open({
          kind: 'dialogue',
          friend,
          dialogueId: step.dialogueId,
          stepId: step.id,
        });
      else if (
        step?.kind === 'choice' ||
        step?.kind === 'riddle' ||
        step?.kind === 'custom'
      )
        open({ kind: 'prompt', friend, step });
      else
        open({ kind: 'dialogue', friend, dialogueId: friend.activeDialogueId });
    }
  }

  function handleProp(target: WorldTarget) {
    for (const quest of Object.values(catalog.quests)) {
      const progress = questProgress(liveSave.current, quest);
      const step =
        progress.status === 'active'
          ? quest.steps[progress.stepIndex]
          : undefined;
      if (
        (step?.kind === 'find' || step?.kind === 'visit') &&
        step.targetId === target.id
      ) {
        nextQuestStep(catalog.friends[quest.friendId], {
          kind: step.kind,
          stepId: step.id,
          targetId: target.id,
        });
        audio.play('npc', liveSave.current.settings.sound);
        return;
      }
    }
    const friend = Object.values(catalog.friends).find(
      (entry) => entry.sceneId === position.current.sceneId,
    );
    if (!friend) {
      setNotice(`${target.label}。可以到手册里看看未完成的寻访。`);
      return;
    }
    const quest = catalog.quests[friend.questId];
    const progress = questProgress(liveSave.current, quest);
    const step =
      progress.status === 'active'
        ? quest.steps[progress.stepIndex]
        : undefined;
    setNotice(
      step
        ? step.objective
        : `${target.label}。${progress.status === 'not-started' ? `可以先找${friend.name}聊聊。` : '这里的线索已经记在手册里。'}`,
    );
  }

  function interact() {
    const target = nearTarget.current;
    if (!target || gamePaused.current || !scene.current) return;
    audio.activate(liveSave.current.settings.sound);
    switch (target.kind) {
      case 'portal':
        if (sceneChanging.current) return;
        sceneChanging.current = true;
        gamePaused.current = true;
        nearTarget.current = null;
        if (stage.current) stage.current.dataset.nearby = '';
        setNearby(null);
        setWorldState('loading');
        transitionTimeout.current = window.setTimeout(() => {
          if (!sceneChanging.current) return;
          sceneChanging.current = false;
          setWorldState('error');
        }, sceneLoadTimeout);
        setNotice(
          target.destination.sceneId === 'town'
            ? '雪仍在下。'
            : `来到${sceneNames[target.destination.sceneId]}。`,
        );
        scene.current.goTo(target.destination);
        break;
      case 'npc': {
        const friend = catalog.friends[target.id];
        if (friend) talk(friend);
        break;
      }
      case 'prop':
        handleProp(target);
        break;
      case 'gate':
        open({ kind: 'gate' });
        break;
    }
  }

  function finishDialogue(dialogue: Extract<Panel, { kind: 'dialogue' }>) {
    if (dialogue.stepId) {
      nextQuestStep(dialogue.friend, {
        kind: 'dialogue',
        stepId: dialogue.stepId,
        dialogueId: dialogue.dialogueId,
      });
    } else if (dialogue.claim) {
      const { save: next, itemId } = claimQuest(
        liveSave.current,
        catalog.quests[dialogue.friend.questId],
        requiredItems,
      );
      if (itemId) {
        commit(next);
        const ready = giftHouseReady(next, requiredItems);
        setReward({ id: itemId, key: Date.now() });
        audio.play(ready ? 'bell' : 'reward', next.settings.sound);
        setNotice(
          ready
            ? '钟声响起，神秘礼物屋的门亮了。'
            : `获得了${catalog.items[itemId].name}。`,
        );
      }
      close();
    } else {
      close();
    }
  }

  function verifyGate(code: string) {
    const result = unlockGiftHouse(liveSave.current, requiredItems, code);
    if (result.outcome === 'wrong') return '门上的星星闪了两下，还可以再试。';
    if (result.outcome === 'locked') return '还有礼物没有集齐。';
    if (result.transition) {
      commit(result.save);
      audio.play('unlock', result.save.settings.sound);
      window.dispatchEvent(
        new CustomEvent(TOWN_CHAPTER_EVENT, { detail: result.transition }),
      );
    }
    close();
    return undefined;
  }

  const exit = () => home(persist());
  const gift = reward && catalog.items[reward.id];

  function updateSave(change: (current: TownSave) => TownSave) {
    const current = liveSave.current;
    const next = change(current);
    if (next !== current) commit(next);
  }

  function checkCelebration() {
    const current = liveSave.current;
    if (
      !current.chapter3.celebrationCompleted &&
      canCelebrate(current, videoIdsByItem)
    ) {
      setPostTownView('celebration');
    }
  }

  function completeFinale() {
    const current = liveSave.current;
    const next = finishCelebration(current, videoIdsByItem);
    if (next !== current) commit(next);
    if (next.chapter3.memorialMode) setPostTownView('memorial');
  }

  if (save.chapter === 'crystal-ball')
    return (
      <Suspense
        key={postTownView}
        fallback={
          <main
            className="town-chapter"
            data-testid="chapter-transition"
            data-reduced={save.settings.reducedMotion}
          >
            <div className="town-burst" aria-hidden="true">
              ✦
            </div>
            <h1>{chapterNames[postTownView]}</h1>
            <p role="status">正在打开…</p>
            <button className="town-button" type="button" onClick={exit}>
              返回主菜单
            </button>
          </main>
        }
      >
        {postTownView === 'celebration' ? (
          <FinalCelebration
            reducedMotion={save.settings.reducedMotion}
            sound={save.settings.sound}
            storageFailed={saveState === 'error'}
            onFinish={completeFinale}
            onExit={exit}
          />
        ) : postTownView === 'memorial' ? (
          <MemorialArchive
            save={save}
            videoIdsByItem={videoIdsByItem}
            storageFailed={saveState === 'error'}
            onChange={updateSave}
            onReturnCrystal={() => setPostTownView('crystal')}
            onExit={exit}
          />
        ) : (
          <CrystalChapter
            save={save}
            videoIdsByItem={videoIdsByItem}
            onChange={updateSave}
            onExit={exit}
            onBlessingClose={checkCelebration}
            onReturnMemorial={
              save.chapter3.memorialMode
                ? () => setPostTownView('memorial')
                : undefined
            }
            onArrival={() =>
              audio.play('reward', liveSave.current.settings.sound)
            }
            storageFailed={saveState === 'error'}
          />
        )}
      </Suspense>
    );

  return (
    <main className="town-game" data-reduced={save.settings.reducedMotion}>
      <header className="town-hud" inert={Boolean(panel)}>
        <div className="town-hud__identity">
          <span aria-hidden="true">✦</span>
          <div>
            <strong>{sceneNames[sceneId]}</strong>
            <small>第1217号礼物</small>
          </div>
        </div>
        <div
          className="town-hud__count"
          data-testid="town-count"
          aria-label="礼物收集数量"
        >
          <span aria-hidden="true">◇</span> {collected} / 8
        </div>
        <nav className="town-hud__nav" aria-label="小镇菜单">
          <button type="button" onClick={() => open({ kind: 'journal' })}>
            手册
          </button>
          <button type="button" onClick={() => open({ kind: 'inventory' })}>
            背包
          </button>
          <button type="button" onClick={() => open({ kind: 'map' })}>
            地图
          </button>
          <button type="button" onClick={() => open({ kind: 'settings' })}>
            设置
          </button>
        </nav>
      </header>
      <div
        className="town-stage"
        data-testid="town-stage"
        data-world-state={worldState}
        ref={stage}
        role="img"
        aria-label="可探索的小镇像素画布"
      />
      {worldState !== 'ready' && (
        <div className="town-loading" role="status">
          <span aria-hidden="true">❄</span>
          <p>
            {worldState === 'loading' ? '正在点亮雪夜…' : '小镇画布未能打开。'}
          </p>
          {worldState === 'error' && (
            <div className="town-modal__actions">
              <button
                className="town-button"
                type="button"
                onClick={() => {
                  setWorldState('loading');
                  retryWorld((previous) => previous + 1);
                }}
              >
                重试小镇
              </button>
              <button
                className="town-button"
                type="button"
                onClick={() => {
                  persist();
                  window.location.reload();
                }}
              >
                刷新页面
              </button>
              <button className="town-button" type="button" onClick={exit}>
                返回主菜单
              </button>
            </div>
          )}
        </div>
      )}
      {worldState === 'ready' && (
        <>
          <div className="town-objective">
            <span aria-hidden="true">✦</span>
            <p>{objective ?? notice}</p>
          </div>
          {nearby && !panel && (
            <p className="town-near" data-testid="town-nearby">
              <kbd>E</kbd> {nearby.label}
            </p>
          )}
          <div
            className="town-savenote"
            data-testid="town-save-status"
            role="status"
          >
            {saveState === 'ok'
              ? '已自动存档'
              : saveState === 'error'
                ? '本次进度未写入'
                : '自动存档'}
          </div>
          <div inert={Boolean(panel)}>
            <TownControls
              knobRef={knob}
              stickHandlers={stickHandlers}
              enabled={playable && Boolean(nearby)}
              onInteract={interact}
            />
          </div>
        </>
      )}
      {gift && reward && (
        <aside
          key={reward.key}
          className="town-reward"
          data-testid="town-reward"
          role="status"
        >
          <span>
            <TownItemIcon item={gift} />
          </span>
          <div>
            礼物已收入背包<strong>{gift.name}</strong>
          </div>
        </aside>
      )}
      {panel?.kind === 'dialogue' && (
        <TownDialogue
          key={`${panel.friend.id}:${panel.dialogueId}`}
          friend={panel.friend}
          dialogue={catalog.dialogues[panel.dialogueId]}
          reduce={save.settings.reducedMotion}
          close={close}
          complete={() => finishDialogue(panel)}
        />
      )}
      {panel?.kind === 'prompt' && (
        <TownQuestPrompt
          key={panel.step.id}
          friend={panel.friend}
          step={panel.step}
          close={close}
          submit={(value) => {
            const { step, friend } = panel;
            const attempt =
              step.kind === 'choice'
                ? { kind: step.kind, optionId: value }
                : step.kind === 'riddle'
                  ? { kind: step.kind, answer: value }
                  : { kind: step.kind, value };
            return nextQuestStep(friend, { ...attempt, stepId: step.id });
          }}
        />
      )}
      {panel?.kind === 'inventory' && (
        <TownInventory save={save} close={close} />
      )}
      {panel?.kind === 'journal' && <TownJournal save={save} close={close} />}
      {panel?.kind === 'map' && (
        <TownMapPanel location={mapLocation} save={save} close={close} />
      )}
      {panel?.kind === 'gate' && (
        <TownGate
          ready={giftHouseReady(save, requiredItems)}
          count={collected}
          close={close}
          submit={verifyGate}
        />
      )}
      {panel?.kind === 'settings' && (
        <TownModal title="设置" close={close}>
          <div className="town-settings">
            <label>
              <span>小镇音效</span>
              <input
                type="checkbox"
                checked={save.settings.sound}
                onChange={(event) => {
                  const sound = event.target.checked;
                  audio.activate(sound);
                  commit({ ...save, settings: { ...save.settings, sound } });
                }}
              />
            </label>
            <label>
              <span>减弱动态效果</span>
              <input
                type="checkbox"
                checked={save.settings.reducedMotion}
                onChange={(event) =>
                  commit({
                    ...save,
                    settings: {
                      ...save.settings,
                      reducedMotion: event.target.checked,
                    },
                  })
                }
              />
            </label>
            <p className="town-panel-copy">
              {saveState === 'error'
                ? unavailable
                : '任务、礼物、所在位置与设置会自动保存。'}
            </p>
          </div>
          <div className="town-modal__actions">
            <button className="town-button" type="button" onClick={exit}>
              保存并返回主菜单
            </button>
            <button
              className="town-button town-button--danger"
              type="button"
              onClick={() => open({ kind: 'reset' })}
            >
              重置存档
            </button>
          </div>
        </TownModal>
      )}
      {panel?.kind === 'reset' && (
        <TownModal
          title="确认重置存档"
          close={() => open({ kind: 'settings' })}
        >
          <p className="town-panel-copy">
            这会清除本机的小镇进度和已获得礼物。
          </p>
          <div className="town-modal__actions">
            <button
              className="town-button"
              type="button"
              onClick={() => open({ kind: 'settings' })}
            >
              保留进度
            </button>
            <button
              className="town-button town-button--danger"
              type="button"
              onClick={reset}
            >
              清除并回到菜单
            </button>
          </div>
        </TownModal>
      )}
    </main>
  );
}
