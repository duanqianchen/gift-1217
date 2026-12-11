import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  publicAssetUrl,
  resolveMediaUrl,
  type PrivateMediaProvider,
} from '../../../assets/media';
import { blessingMediaFor, createBlessingProvider } from './blessingMedia';
import './CrystalBlessingPlayer.css';

interface Props {
  videoId: string;
  friendName: string;
  resumeSeconds: number;
  watched: boolean;
  onProgress: (seconds: number) => void;
  onWatched: () => void;
  onClose: () => void;
  privateProvider?: PrivateMediaProvider;
}

type Phase =
  'idle' | 'loading' | 'buffering' | 'playing' | 'paused' | 'ended' | 'error';
const messages: Record<Phase, string> = {
  idle: '点播后加载此视频。',
  loading: '正在准备视频…',
  buffering: '等待更多视频数据…',
  playing: '正在播放',
  paused: '已暂停，可以继续。',
  ended: '已看完这段祝福。',
  error: '视频暂时无法播放，可以重试。',
};
const endpointProvider = createBlessingProvider(
  import.meta.env.VITE_BLESSING_ACCESS_ENDPOINT,
);

export default function CrystalBlessingPlayer({
  videoId,
  friendName,
  resumeSeconds,
  watched,
  onProgress,
  onWatched,
  onClose,
  privateProvider = endpointProvider,
}: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const ticket = useRef(0);
  const phaseRef = useRef<Phase>('idle');
  const resume = useRef(resumeSeconds);
  const pendingSeek = useRef(0);
  const lastSecond = useRef(Math.floor(resumeSeconds));
  const waitTimer = useRef<number | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>('idle');
  const [hasSource, setHasSource] = useState(false);
  const media = blessingMediaFor(videoId);
  const title = `${friendName}的祝福`;

  function go(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function stopWait() {
    window.clearTimeout(waitTimer.current);
    waitTimer.current = undefined;
  }

  function checkpoint(element: HTMLVideoElement, force = false) {
    if (
      !element.hasAttribute('src') ||
      element.readyState === 0 ||
      element.ended ||
      pendingSeek.current > 0
    )
      return;
    const seconds = element.currentTime;
    if (!Number.isFinite(seconds)) return;
    const second = Math.floor(seconds);
    if (!force && second === lastSecond.current) return;
    lastSecond.current = second;
    resume.current = seconds;
    onProgress(seconds);
  }

  function release(element: HTMLVideoElement) {
    if (!element.hasAttribute('src')) return;
    element.removeAttribute('src');
    element.pause();
    element.load();
  }

  function fail(element: HTMLVideoElement) {
    checkpoint(element, true);
    ticket.current += 1;
    stopWait();
    release(element);
    setHasSource(false);
    go('error');
  }

  function beginWait(element: HTMLVideoElement) {
    if (waitTimer.current !== undefined) return;
    const id = ticket.current;
    waitTimer.current = window.setTimeout(() => {
      if (ticket.current === id) fail(element);
    }, 20_000);
  }

  function play(element: HTMLVideoElement) {
    const id = ticket.current;
    void element.play().catch((error: unknown) => {
      if (ticket.current !== id || !element.hasAttribute('src')) return;
      if (
        error instanceof DOMException &&
        (error.name === 'NotAllowedError' || error.name === 'AbortError')
      ) {
        stopWait();
        go('paused');
      } else fail(element);
    });
  }

  function attach(element: HTMLVideoElement, url: string) {
    pendingSeek.current = resume.current;
    element.src = url;
    setHasSource(true);
    play(element);
  }

  function requestVideo() {
    const element = video.current;
    if (
      !element ||
      phaseRef.current === 'loading' ||
      phaseRef.current === 'buffering'
    )
      return;
    if (element.hasAttribute('src')) {
      if (element.ended) element.currentTime = 0;
      play(element);
      return;
    }
    if (!media) {
      go('error');
      return;
    }
    const id = ++ticket.current;
    go('loading');
    beginWait(element);
    if (media.access === 'public') {
      attach(element, publicAssetUrl(media.path));
      return;
    }
    void resolveMediaUrl(media, privateProvider)
      .then((url) => {
        if (ticket.current !== id) return;
        attach(element, url);
      })
      .catch(() => {
        if (ticket.current === id) fail(element);
      });
  }

  function close() {
    if (video.current) {
      checkpoint(video.current, true);
      release(video.current);
    }
    ticket.current += 1;
    stopWait();
    onClose();
  }

  const persistBeforeHide = useEffectEvent((element: HTMLVideoElement) => {
    checkpoint(element, true);
    element.pause();
  });

  useEffect(() => {
    const dialog = modal.current;
    const element = video.current;
    const previousFocus = document.activeElement;
    if (dialog?.showModal) dialog.showModal();
    else dialog?.setAttribute('open', '');
    function onHide() {
      if (element) persistBeforeHide(element);
    }
    function onVisibility() {
      if (document.hidden) onHide();
    }
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      ticket.current += 1;
      stopWait();
      if (element) release(element);
      dialog?.close?.();
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
      if (previousFocus instanceof HTMLElement) {
        window.requestAnimationFrame(() => previousFocus.focus());
      }
    };
  }, []);

  return (
    <dialog
      className="crystal-blessing"
      ref={modal}
      aria-labelledby="crystal-blessing-title"
      data-testid="crystal-blessing-dialog"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <div>
          <h2 id="crystal-blessing-title">{title}</h2>
          {media?.access === 'public' && <p>合成测试样片</p>}
        </div>
        <button type="button" aria-label="关闭祝福视频" onClick={close}>
          关闭
        </button>
      </header>
      <div className="crystal-blessing__screen" data-source={hasSource}>
        {!hasSource && <span aria-hidden="true">✦</span>}
        <video
          data-testid="crystal-blessing-video"
          ref={video}
          preload="none"
          controls={hasSource}
          playsInline
          aria-label={title}
          onLoadedMetadata={(event) => {
            const element = event.currentTarget;
            const position = pendingSeek.current;
            pendingSeek.current = 0;
            if (
              position > 0 &&
              Number.isFinite(element.duration) &&
              position < element.duration - 0.15
            ) {
              element.currentTime = position;
            }
          }}
          onTimeUpdate={(event) => checkpoint(event.currentTarget)}
          onPlaying={() => {
            stopWait();
            go('playing');
          }}
          onWaiting={(event) => {
            if (
              event.currentTarget.paused ||
              !event.currentTarget.hasAttribute('src')
            )
              return;
            go('buffering');
            beginWait(event.currentTarget);
          }}
          onPause={(event) => {
            const element = event.currentTarget;
            if (element.ended || !element.hasAttribute('src')) return;
            stopWait();
            checkpoint(element, true);
            go('paused');
          }}
          onError={(event) => {
            if (event.currentTarget.hasAttribute('src'))
              fail(event.currentTarget);
          }}
          onEnded={() => {
            stopWait();
            resume.current = 0;
            lastSecond.current = 0;
            onWatched();
            go('ended');
          }}
        />
      </div>
      <p role="status" data-testid="crystal-blessing-status" data-phase={phase}>
        {messages[phase]}
      </p>
      {phase !== 'playing' && (
        <button
          className="crystal-blessing__play"
          type="button"
          disabled={phase === 'loading' || phase === 'buffering'}
          onClick={requestVideo}
        >
          {phase === 'error'
            ? '重试播放'
            : phase === 'paused' || (phase === 'idle' && resumeSeconds > 0)
              ? '继续播放'
              : phase === 'ended' || (phase === 'idle' && watched)
                ? '再看一次'
                : '播放祝福视频'}
        </button>
      )}
    </dialog>
  );
}
