import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  catalog,
  type DialogueConfig,
  type FriendConfig,
  type ItemConfig,
  type QuestStep,
} from '../content';
import { questProgress, type TownSave } from '../core';
import { sceneNames, townMap, type WorldLocation } from '../world/townMap';

export function TownModal({
  title,
  close,
  children,
  className = '',
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  className?: string;
}) {
  const modal = useRef<HTMLElement>(null);
  useEffect(() => {
    const focused = document.activeElement;
    modal.current?.focus();
    return () => {
      if (focused instanceof HTMLElement && focused.isConnected)
        focused.focus();
    };
  }, []);

  return (
    <div className="town-scrim">
      <section
        ref={modal}
        tabIndex={-1}
        className={`town-modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            close();
          }
          if (event.key !== 'Tab') return;
          const controls = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not([disabled]), input:not([disabled]), a[href]',
            ),
          );
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (
            event.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === event.currentTarget)
          ) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <header className="town-modal__header">
          <h2>{title}</h2>
          <button
            className="town-close"
            type="button"
            aria-label="关闭窗口"
            onClick={close}
          >
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

export function townAssetPath(path: string | undefined) {
  if (
    !path ||
    !/^assets\/town\/[a-z\d][a-z\d/_.-]*$/i.test(path) ||
    path.split('/').some((part) => part === '..' || part === '.')
  )
    return undefined;
  return `${import.meta.env.BASE_URL}${path}`;
}

function FriendPortrait({ friend }: { friend: FriendConfig }) {
  const [failed, setFailed] = useState(false);
  const source = townAssetPath(friend.portrait);
  return (
    <div
      className="town-portrait"
      data-friend={friend.id}
      aria-label={`${friend.name}的头像`}
      role="img"
    >
      {source && !failed ? (
        <img src={source} alt="" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden="true" className="town-portrait__pixel" />
      )}
    </div>
  );
}

function DialogueLine({
  node,
  reduce,
  next,
  complete,
}: {
  node: DialogueConfig['nodes'][string];
  reduce: boolean;
  next: (nodeId: string) => void;
  complete: () => void;
}) {
  const [visible, setVisible] = useState(0);
  const glyphs = Array.from(node.text);
  const shown = reduce || visible >= glyphs.length;
  useEffect(() => {
    if (shown) return;
    const timer = window.setInterval(
      () => setVisible((previous) => previous + 2),
      36,
    );
    return () => window.clearInterval(timer);
  }, [shown]);
  return (
    <>
      <p
        className="town-dialogue__line"
        onClick={!shown ? () => setVisible(glyphs.length) : undefined}
        aria-hidden="true"
      >
        {shown ? node.text : glyphs.slice(0, visible).join('')}
      </p>
      <p className="town-sr-only" aria-live="polite">
        {node.text}
      </p>
      {!shown ? (
        <button
          className="town-button"
          type="button"
          data-dialogue-reveal
          onClick={() => setVisible(glyphs.length)}
        >
          显示整句
        </button>
      ) : node.choices?.length ? (
        <div className="town-answers">
          {node.choices.map((choice, index) => (
            <button
              className="town-button"
              type="button"
              data-dialogue-option={index}
              key={choice.label}
              onClick={() => next(choice.next)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      ) : (
        <button
          className="town-button town-button--primary"
          type="button"
          data-dialogue-next
          onClick={() => (node.next ? next(node.next) : complete())}
        >
          {node.next ? '继续对话' : '结束对话'}
        </button>
      )}
    </>
  );
}

export function TownDialogue({
  friend,
  dialogue,
  reduce,
  close,
  complete,
}: {
  friend: FriendConfig;
  dialogue: DialogueConfig;
  reduce: boolean;
  close: () => void;
  complete: () => void;
}) {
  const [nodeId, setNode] = useState(dialogue.start);
  return (
    <TownModal
      title={friend.name}
      close={close}
      className="town-modal--dialogue"
    >
      <div className="town-dialogue" data-dialogue-id={dialogue.id}>
        <FriendPortrait friend={friend} />
        <div className="town-dialogue__content">
          <DialogueLine
            key={nodeId}
            node={dialogue.nodes[nodeId]}
            reduce={reduce}
            next={setNode}
            complete={complete}
          />
        </div>
      </div>
    </TownModal>
  );
}

type PromptStep = Extract<QuestStep, { kind: 'choice' | 'riddle' | 'custom' }>;

export function TownQuestPrompt({
  friend,
  step,
  close,
  submit,
}: {
  friend: FriendConfig;
  step: PromptStep;
  close: () => void;
  submit: (value: string) => string | undefined;
}) {
  const [value, setValue] = useState('');
  const [feedback, setFeedback] = useState('');
  function answer(input: string) {
    const hint = submit(input);
    if (hint) setFeedback(hint);
  }
  return (
    <TownModal
      title={friend.name}
      close={close}
      className="town-modal--dialogue"
    >
      <div className="town-dialogue" data-quest-step={step.id}>
        <FriendPortrait friend={friend} />
        <div className="town-dialogue__content">
          <p className="town-dialogue__line">{step.prompt}</p>
          {step.kind === 'choice' ? (
            <div className="town-answers">
              {step.options.map((option) => (
                <button
                  className="town-button"
                  key={option.id}
                  type="button"
                  data-answer={option.id}
                  onClick={() => answer(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : (
            <form
              className="town-answer-form"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                if (value.trim()) answer(value);
              }}
            >
              <label htmlFor="town-answer">你的答案</label>
              <input
                id="town-answer"
                value={value}
                autoComplete="off"
                onChange={(event) => setValue(event.target.value)}
                maxLength={80}
              />
              <button
                className="town-button town-button--primary"
                type="submit"
                disabled={!value.trim()}
              >
                提交答案
              </button>
            </form>
          )}
          {feedback && (
            <p className="town-feedback" role="status">
              {feedback}
            </p>
          )}
        </div>
      </div>
    </TownModal>
  );
}

export function TownItemIcon({ item }: { item: ItemConfig }) {
  const [failed, setFailed] = useState(false);
  const icon = townAssetPath(item.iconAsset);
  return icon && !failed ? (
    <img src={icon} alt="" onError={() => setFailed(true)} />
  ) : (
    item.icon
  );
}

export function TownInventory({
  save,
  close,
}: {
  save: TownSave;
  close: () => void;
}) {
  const [selected, select] = useState<string | null>(null);
  const items = Object.values(catalog.items);
  const item = selected ? catalog.items[selected] : undefined;
  const count = items.filter(({ id }) => save.items[id]?.obtained).length;
  return (
    <TownModal title="背包" close={close}>
      <div className="town-panel-summary">
        <span>礼物收集</span>
        <strong>
          {count} / {items.length}
        </strong>
      </div>
      <div className="town-inventory" aria-label="八个礼物槽位">
        {items.map((gift) => {
          const obtained = Boolean(save.items[gift.id]?.obtained);
          return (
            <button
              className="town-gift"
              type="button"
              key={gift.id}
              data-item={gift.id}
              data-obtained={obtained}
              aria-pressed={selected === gift.id}
              onClick={() => select(gift.id)}
            >
              <span className="town-gift__icon" aria-hidden="true">
                {obtained ? <TownItemIcon item={gift} /> : '◇'}
              </span>
              <span>{gift.name}</span>
              <small>{obtained ? '已获得' : '待寻访'}</small>
            </button>
          );
        })}
      </div>
      {item && (
        <div className="town-item-detail" aria-live="polite">
          <strong>{item.name}</strong>
          <p>
            {save.items[item.id]?.obtained
              ? item.description
              : `找${catalog.friends[item.friendId].name}聊聊，看看与你有关的礼物线索。`}
          </p>
        </div>
      )}
    </TownModal>
  );
}

export function TownJournal({
  save,
  close,
}: {
  save: TownSave;
  close: () => void;
}) {
  return (
    <TownModal title="寻访手册" close={close}>
      <ul className="town-journal">
        {Object.values(catalog.friends).map((friend) => {
          const quest = catalog.quests[friend.questId];
          const progress = questProgress(save, quest);
          const statuses = {
            'not-started': '待寻访',
            active: '进行中',
            ready: '待领取',
            completed: '已完成',
          };
          const objective =
            progress.status === 'active'
              ? quest.steps[progress.stepIndex]?.objective
              : progress.status === 'ready'
                ? `回到${friend.name}身边领取礼物。`
                : undefined;
          return (
            <li
              key={friend.id}
              data-quest={quest.id}
              data-progress={progress.status}
            >
              <strong>{quest.title}</strong>
              <span>{statuses[progress.status]}</span>
              <small>
                {sceneNames[friend.sceneId]} · {friend.name}
                {objective ? ` · ${objective}` : ''}
              </small>
            </li>
          );
        })}
      </ul>
    </TownModal>
  );
}

export function TownMapPanel({
  location,
  save,
  close,
}: {
  location: WorldLocation;
  save: TownSave;
  close: () => void;
}) {
  const place = townMap.locations.find(({ id }) => location.sceneId === id);
  function point(x: number, y: number) {
    return {
      left: `${(x / townMap.width) * 100}%`,
      top: `${(y / townMap.height) * 100}%`,
    };
  }
  return (
    <TownModal title="小镇地图" close={close}>
      <p className="town-panel-copy">
        当前位置 · {sceneNames[location.sceneId] ?? '冬日小镇'}
      </p>
      <div className="town-map" aria-label="小镇地点分布图">
        <span
          className="town-map__plaza"
          style={point(townMap.plaza.x, townMap.plaza.y)}
          title={townMap.plaza.label}
        >
          ✦
        </span>
        <span
          className="town-map__gate"
          style={point(townMap.gate.x, townMap.gate.y)}
          title={townMap.gate.label}
        >
          ⌂
        </span>
        {townMap.locations.map((entry, index) => (
          <span
            className="town-map__pin"
            style={point(entry.x, entry.y)}
            key={entry.id}
            title={entry.label}
          >
            {index + 1}
          </span>
        ))}
        <span
          className="town-map__you"
          style={point(place?.x ?? location.x, place?.y ?? location.y)}
          title="你在这里"
        />
      </div>
      <ol className="town-map__legend">
        {townMap.locations.map((entry) => {
          const friend = catalog.friends[entry.friendId];
          return (
            <li key={entry.id}>
              {entry.label}
              {friend && save.items[friend.itemId]?.obtained ? ' ✓' : ''}
            </li>
          );
        })}
      </ol>
      <p className="town-panel-copy">✦ 中央圣诞广场 · ⌂ 神秘礼物屋</p>
    </TownModal>
  );
}

export function TownGate({
  ready,
  count,
  close,
  submit,
}: {
  ready: boolean;
  count: number;
  close: () => void;
  submit: (code: string) => string | undefined;
}) {
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState('');
  return (
    <TownModal title="神秘礼物屋" close={close} className="town-modal--gate">
      <div className="town-gate__seal" aria-hidden="true">
        ✧
      </div>
      <div className="town-panel-summary">
        <span>小镇礼物</span>
        <strong>{count} / 8</strong>
      </div>
      {ready ? (
        <form
          className="town-gate"
          onSubmit={(event) => {
            event.preventDefault();
            if (code.length === 4) setFeedback(submit(code) ?? '');
          }}
        >
          <p className="town-panel-copy">
            八盏星灯已经亮起。门上留着一句话：输入那个冬日的月和日，各两位。
          </p>
          <label htmlFor="town-passcode">四位数字密码</label>
          <input
            id="town-passcode"
            inputMode="numeric"
            pattern="[0-9]{4}"
            autoComplete="off"
            enterKeyHint="go"
            value={code}
            placeholder="····"
            maxLength={4}
            onChange={(event) =>
              setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 4))
            }
          />
          <button
            className="town-button town-button--primary"
            type="submit"
            disabled={code.length !== 4}
          >
            验证密码
          </button>
          {feedback && (
            <p className="town-feedback" role="status">
              {feedback}
            </p>
          )}
        </form>
      ) : (
        <p className="town-panel-copy">
          还有 {8 - count}{' '}
          份礼物散落在小镇。去寻访八位朋友，门上的星灯会随礼物一盏盏亮起。
        </p>
      )}
    </TownModal>
  );
}
