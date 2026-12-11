import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { TownSave, CrystalVideoRoutes } from '../town/core';
import { deliverCrystalGift, recordCrystalVideo } from '../town/core';
import { TownItemIcon } from '../town/ui/TownPanels';
import { crystalStops, type CrystalStop } from './chapterStops';
import type { CrystalScene, CrystalStats } from './createCrystalScene';
import './CrystalChapter.css';

import BlessingPlayer from './media/CrystalBlessingPlayer';

interface CrystalChapterProps {
  save: TownSave;
  videoIdsByItem: CrystalVideoRoutes;
  onChange: (change: (current: TownSave) => TownSave) => void;
  onExit: () => void;
  onBlessingClose: () => void;
  onReturnMemorial?: () => void;
  onArrival: () => void;
  storageFailed: boolean;
}

function updateViewport(host: HTMLElement, stats: CrystalStats) {
  Object.assign(host.dataset, {
    rotation: String(stats.rotation),
    zoom: String(stats.zoom),
    frames: String(stats.frames),
    geometries: String(stats.geometries),
    textures: String(stats.textures),
    drawCalls: String(stats.drawCalls),
    triangles: String(stats.triangles),
    bufferWidth: String(stats.bufferWidth),
    bufferHeight: String(stats.bufferHeight),
  });
}

export default function CrystalChapter({
  save,
  videoIdsByItem,
  onChange,
  onExit,
  onBlessingClose,
  onReturnMemorial,
  onArrival,
  storageFailed,
}: CrystalChapterProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<CrystalScene | null>(null);
  const inFlight = useRef<CrystalStop['id'] | null>(null);
  const [selected, setSelected] = useState(
    crystalStops.find(({ item }) => !save.items[item.id]?.delivered) ??
      crystalStops[0],
  );
  const [state, setState] = useState<
    'loading' | 'ready' | 'error' | 'context-lost'
  >('loading');
  const [attempt, setAttempt] = useState(0);
  const [tour, setTour] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [playing, setPlaying] = useState<CrystalStop | null>(null);
  const [notice, setNotice] = useState('');
  const reducedMotion = save.settings.reducedMotion;
  const lit = crystalStops.filter(
    ({ item }) => save.items[item.id]?.delivered,
  ).length;
  const watched = crystalStops.filter(
    ({ item }) => save.chapter3.videos[item.videoId]?.watched,
  ).length;
  const delivered = save.items[selected.item.id]?.delivered;
  const video = save.chapter3.videos[selected.item.videoId];

  const hydrateScene = useEffectEvent((instance: CrystalScene) => {
    for (const { id, item } of crystalStops) {
      instance.setBuildingLit(id, Boolean(save.items[item.id]?.delivered));
    }
    instance.setAutoRotate(tour);
    instance.setPaused(Boolean(playing));
  });

  const selectFromScene = useEffectEvent((id: string) => {
    const stop = crystalStops.find((candidate) => candidate.id === id);
    if (stop) choose(stop, false);
  });

  useEffect(() => {
    const host = viewport.current;
    if (!host) return;
    let active = true;
    let mounted: CrystalScene | undefined;
    const timer = window.setTimeout(() => {
      active = false;
      setState('error');
    }, 20_000);
    void import('./createCrystalScene')
      .then(({ createCrystalScene }) => {
        if (!active) return;
        mounted = createCrystalScene(host, {
          variant: 'chapter',
          reducedMotion,
          onStats: (stats) => updateViewport(host, stats),
          onBuildingSelect: selectFromScene,
          onContextLost: () => {
            if (!active) return;
            setState('context-lost');
            setNotice('水晶球的图形连接已中断。重新打开后可以继续。');
          },
        });
        mounted.canvas.setAttribute('aria-label', '实时三维冬日水晶球');
        scene.current = mounted;
        hydrateScene(mounted);
        setState('ready');
        window.clearTimeout(timer);
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!active) return;
        mounted?.dispose();
        scene.current = null;
        setState('error');
      });
    return () => {
      active = false;
      window.clearTimeout(timer);
      scene.current = null;
      mounted?.dispose();
    };
  }, [attempt, reducedMotion]);

  useEffect(() => {
    scene.current?.setPaused(Boolean(playing));
  }, [playing]);

  function choose(stop: CrystalStop, focus = true) {
    if (inFlight.current) return;
    setSelected(stop);
    setNotice('');
    if (focus && !tour) scene.current?.focusOn(stop.id);
  }

  async function deliver() {
    const renderer = scene.current;
    if (
      !renderer ||
      state !== 'ready' ||
      inFlight.current ||
      delivered ||
      !save.items[selected.item.id]?.obtained
    )
      return;
    viewport.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    inFlight.current = selected.id;
    setDelivering(true);
    setNotice(`正在把${selected.item.name}送往${selected.label}…`);
    try {
      const arrived = await renderer.deliverTo(selected.id);
      if (scene.current !== renderer) return;
      if (!arrived) {
        setNotice('礼物还在手中，可以再次交付。');
        return;
      }
      const { id, label, item } = selected;
      onChange((current) =>
        deliverCrystalGift(current, videoIdsByItem, item.id),
      );
      renderer.setBuildingLit(id, true);
      onArrival();
      setNotice(`${label}亮灯了，${selected.friend.name}的祝福已解锁。`);
    } catch {
      if (scene.current === renderer) setNotice('礼物还在手中，可以再次交付。');
    } finally {
      inFlight.current = null;
      if (scene.current === renderer) setDelivering(false);
    }
  }

  function retry() {
    setState('loading');
    setNotice('');
    setDelivering(false);
    setAttempt((previous) => previous + 1);
  }

  function openBlessing() {
    if (!delivered || !video?.unlocked) return;
    setPlaying(selected);
  }

  return (
    <main className="crystal-chapter" data-testid="crystal-chapter">
      <div className="crystal-chapter__frame" inert={Boolean(playing)}>
        <header className="crystal-chapter__masthead">
          <div>
            <p className="crystal-chapter__eyebrow">
              第1217号礼物 <span aria-hidden="true">✦</span> 第三章
            </p>
            <h1>冬日记忆水晶球</h1>
          </div>
          <button
            className="crystal-chapter__button"
            type="button"
            onClick={onReturnMemorial ?? onExit}
          >
            {onReturnMemorial ? '返回纪念模式' : '返回主菜单'}
          </button>
        </header>
        <div className="crystal-chapter__layout">
          <section
            className="crystal-chapter__theater"
            aria-label="水晶球与运镜"
          >
            <div
              className="crystal-chapter__stage"
              data-testid="crystal-viewport"
              data-state={state}
              ref={viewport}
            >
              {state !== 'ready' && (
                <div className="crystal-chapter__overlay">
                  <span aria-hidden="true">✦</span>
                  <p role="status">
                    {state === 'loading'
                      ? '正在唤醒雪夜小镇…'
                      : '水晶球暂时无法渲染。'}
                  </p>
                  {state !== 'loading' && (
                    <>
                      <p>已完成的交付仍保存在本机进度里。</p>
                      <button
                        type="button"
                        className="crystal-chapter__button"
                        onClick={retry}
                      >
                        重新打开水晶球
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="crystal-chapter__camera">
              <p>拖动旋转 · 双指或滚轮缩放</p>
              <div className="crystal-chapter__camera-actions">
                <button
                  type="button"
                  className="crystal-chapter__button"
                  aria-pressed={tour}
                  disabled={state !== 'ready' || reducedMotion || delivering}
                  onClick={() => {
                    scene.current?.setAutoRotate(!tour);
                    setTour(!tour);
                  }}
                >
                  自动运镜
                </button>
                <button
                  type="button"
                  className="crystal-chapter__button crystal-chapter__square"
                  aria-label="旋转水晶球"
                  disabled={state !== 'ready' || delivering}
                  onClick={() => scene.current?.orbitBy(Math.PI / 4)}
                >
                  ↻
                </button>
                <button
                  type="button"
                  className="crystal-chapter__button crystal-chapter__square"
                  aria-label="放大水晶球"
                  disabled={state !== 'ready' || delivering}
                  onClick={() => scene.current?.zoomBy(0.9)}
                >
                  ＋
                </button>
                <button
                  type="button"
                  className="crystal-chapter__button crystal-chapter__square"
                  aria-label="缩小水晶球"
                  disabled={state !== 'ready' || delivering}
                  onClick={() => scene.current?.zoomBy(1.11)}
                >
                  −
                </button>
              </div>
            </div>
          </section>
          <section
            className="crystal-chapter__delivery"
            aria-labelledby="crystal-delivery-title"
          >
            <div className="crystal-chapter__delivery-heading">
              <h2 id="crystal-delivery-title">点亮八扇窗</h2>
              <p>
                <strong data-testid="crystal-delivered-count">
                  {lit} / {crystalStops.length}
                </strong>{' '}
                已点亮
              </p>
            </div>
            <div className="crystal-chapter__selected">
              <TownItemIcon item={selected.item} />
              <div>
                <h3>{selected.label}</h3>
                <p>
                  {selected.friend.name} · {selected.item.name}
                </p>
              </div>
              <span
                className="crystal-chapter__lamp"
                data-lit={Boolean(delivered)}
                aria-label={delivered ? '已点亮' : '待点亮'}
              />
              <div className="crystal-chapter__delivery-actions">
                {delivered ? (
                  <button
                    type="button"
                    className="crystal-chapter__button crystal-chapter__primary"
                    disabled={!video?.unlocked}
                    onClick={openBlessing}
                  >
                    观看祝福
                  </button>
                ) : (
                  <button
                    type="button"
                    className="crystal-chapter__button crystal-chapter__primary"
                    disabled={state !== 'ready' || delivering}
                    onClick={() => void deliver()}
                  >
                    交付{selected.item.name}
                  </button>
                )}
              </div>
            </div>
            <ul className="crystal-chapter__buildings" aria-label="选择建筑">
              {crystalStops.map((stop) => {
                const isLit = Boolean(save.items[stop.item.id]?.delivered);
                return (
                  <li key={stop.id}>
                    <button
                      type="button"
                      data-testid={`crystal-building-${stop.id}`}
                      data-lit={isLit}
                      aria-pressed={stop.id === selected.id}
                      disabled={delivering}
                      onClick={() => choose(stop)}
                    >
                      <span
                        className="crystal-chapter__lamp"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>{stop.label}</strong>
                        <small>
                          {isLit
                            ? save.chapter3.videos[stop.item.videoId]?.watched
                              ? '祝福已观看'
                              : '祝福已解锁'
                            : '等待礼物'}
                        </small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {notice && (
              <p className="crystal-chapter__notice" role="status">
                {notice}
              </p>
            )}
            {storageFailed && (
              <p className="crystal-chapter__notice" role="status">
                自动存档不可用，进度仅保留在当前会话。
              </p>
            )}
            {lit === crystalStops.length && (
              <p
                className="crystal-chapter__completion"
                data-testid="crystal-completion"
              >
                {onReturnMemorial ? (
                  '八扇窗都亮了。每扇窗仍留着一段祝福。'
                ) : (
                  <>
                    已看完{' '}
                    <strong data-testid="crystal-watched-count">
                      {watched} / {crystalStops.length}
                    </strong>{' '}
                    段祝福。全部看完后，生日庆典会开启。
                  </>
                )}
              </p>
            )}
          </section>
        </div>
      </div>
      {playing && (
        <BlessingPlayer
          key={playing.item.videoId}
          videoId={playing.item.videoId}
          friendName={playing.friend.name}
          watched={Boolean(save.chapter3.videos[playing.item.videoId]?.watched)}
          resumeSeconds={
            save.chapter3.videos[playing.item.videoId]?.resumeSeconds ?? 0
          }
          onProgress={(seconds: number) =>
            onChange((current) =>
              recordCrystalVideo(
                current,
                videoIdsByItem,
                playing.item.videoId,
                { seconds },
              ),
            )
          }
          onWatched={() =>
            onChange((current) =>
              recordCrystalVideo(
                current,
                videoIdsByItem,
                playing.item.videoId,
                { watched: true },
              ),
            )
          }
          onClose={() => {
            setPlaying(null);
            onBlessingClose();
          }}
        />
      )}
    </main>
  );
}
