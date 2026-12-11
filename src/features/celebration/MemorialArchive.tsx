import { useRef, useState } from 'react';
import { crystalStops, type CrystalStop } from '../crystal-ball/chapterStops';
import CrystalBlessingPlayer from '../crystal-ball/media/CrystalBlessingPlayer';
import {
  recordCrystalVideo,
  type CrystalVideoRoutes,
  type TownSave,
} from '../town/core';
import { townAssetPath } from '../town/ui/TownPanels';
import './MemorialArchive.css';

interface MemorialArchiveProps {
  save: TownSave;
  videoIdsByItem: CrystalVideoRoutes;
  storageFailed: boolean;
  onChange: (change: (current: TownSave) => TownSave) => void;
  onReturnCrystal: () => void;
  onExit: () => void;
}

export default function MemorialArchive({
  save,
  videoIdsByItem,
  storageFailed,
  onChange,
  onReturnCrystal,
  onExit,
}: MemorialArchiveProps) {
  const [playing, setPlaying] = useState<CrystalStop | null>(null);
  const opener = useRef<HTMLButtonElement>(null);

  function availableVideo(stop: CrystalStop) {
    const { id, videoId } = stop.item;
    const video = save.chapter3.videos[videoId];
    if (
      videoIdsByItem[id] === videoId &&
      save.items[id]?.delivered &&
      video?.unlocked
    )
      return video;
  }

  const openVideo = playing && availableVideo(playing);

  function closeVideo() {
    setPlaying(null);
    window.requestAnimationFrame(() => opener.current?.focus());
  }

  return (
    <main className="memorial-archive" data-testid="memorial-archive">
      <div className="memorial-archive__inner" inert={Boolean(openVideo)}>
        <header className="memorial-archive__header">
          <span>第1217号礼物</span>
          <button
            type="button"
            className="memorial-archive__back"
            onClick={onExit}
          >
            返回主菜单
          </button>
        </header>

        <section
          className="memorial-archive__hero"
          aria-labelledby="memorial-heading"
        >
          <div className="memorial-archive__hero-copy">
            <h1 id="memorial-heading">冬夜纪念相册</h1>
            <p>八扇窗仍亮着。朋友们的祝福，随时可以重看。</p>
            <button
              type="button"
              className="memorial-archive__return"
              onClick={onReturnCrystal}
            >
              回访水晶球 <span aria-hidden="true">↗</span>
            </button>
          </div>
          <div className="memorial-archive__seal" aria-hidden="true">
            <span className="memorial-archive__seal-star">✧</span>
            <span className="memorial-archive__seal-mark">1217</span>
            <span className="memorial-archive__seal-star">✦</span>
          </div>
        </section>

        {storageFailed && (
          <p className="memorial-archive__status" role="status">
            本机存档未能写入。当前可以继续回访，请保留这个页面。
          </p>
        )}

        <section
          className="memorial-archive__blessings"
          aria-labelledby="memorial-blessings"
        >
          <h2 id="memorial-blessings">朋友的祝福</h2>
          <ul className="memorial-archive__cards">
            {crystalStops.map((stop) => {
              const video = availableVideo(stop);
              const portrait = townAssetPath(stop.friend.portrait);
              const action = !video
                ? '尚未解锁'
                : (video.resumeSeconds ?? 0) > 0
                  ? '继续观看'
                  : video.watched
                    ? '重看祝福'
                    : '观看祝福';

              return (
                <li key={stop.id}>
                  <button
                    type="button"
                    className="memorial-archive__card"
                    data-venue={stop.id}
                    data-testid={`memorial-video-${stop.item.videoId}`}
                    aria-label={`${stop.friend.name}的祝福 · ${action}`}
                    disabled={!video}
                    onClick={(event) => {
                      opener.current = event.currentTarget;
                      setPlaying(stop);
                    }}
                  >
                    <span
                      className="memorial-archive__portrait"
                      aria-hidden="true"
                    >
                      <span>✦</span>
                      {portrait && (
                        <img
                          src={portrait}
                          width={48}
                          height={48}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          onError={({ currentTarget }) => {
                            currentTarget.hidden = true;
                          }}
                        />
                      )}
                    </span>
                    <span className="memorial-archive__card-main">
                      <strong>{stop.friend.name}的祝福</strong>
                      <span>{stop.label}</span>
                    </span>
                    <span
                      className="memorial-archive__card-action"
                      aria-hidden="true"
                    >
                      <span>{action}</span>
                      {video && (
                        <span className="memorial-archive__play">▶</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      {playing && openVideo && (
        <CrystalBlessingPlayer
          key={playing.item.videoId}
          videoId={playing.item.videoId}
          friendName={playing.friend.name}
          resumeSeconds={openVideo.resumeSeconds ?? 0}
          watched={openVideo.watched}
          onProgress={(seconds) =>
            onChange((current) =>
              recordCrystalVideo(
                current,
                videoIdsByItem,
                playing.item.videoId,
                {
                  seconds,
                },
              ),
            )
          }
          onWatched={() =>
            onChange((current) =>
              recordCrystalVideo(
                current,
                videoIdsByItem,
                playing.item.videoId,
                {
                  watched: true,
                },
              ),
            )
          }
          onClose={closeVideo}
        />
      )}
    </main>
  );
}
