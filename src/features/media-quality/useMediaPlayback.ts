import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { publicAssetUrl } from '../../assets/media';
import { bufferedAhead, checkpointPosition } from './playbackMetrics';

export interface Sample {
  id: string;
  name: string;
  path: string;
  container: string;
  videoCodec: string;
  audioCodec: string;
  audioContainer: string;
  width: number;
  height: number;
  frameRate: number;
  bitrate: number;
  duration: number;
  bytes: number;
}

type Phase =
  'idle' | 'loading' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';

const storagePrefix = 'gift-1217:phase-1:media-quality:v1:';
const messages: Record<Phase, string> = {
  idle: '等待播放。',
  loading: '正在加载所选样片…',
  playing: '正在播放。请确认听到左右声道提示音。',
  paused: '已暂停，可继续播放。',
  buffering: '等待更多视频数据…',
  ended: '已播放至样片结尾。',
  error: '视频未能继续播放，请重试。',
};

function readCheckpoint(sample: Sample) {
  try {
    return checkpointPosition(
      localStorage.getItem(storagePrefix + sample.id),
      sample.duration,
    );
  } catch {
    return null;
  }
}

function writeCheckpoint(sample: Sample, position: number | null) {
  try {
    if (position === null) localStorage.removeItem(storagePrefix + sample.id);
    else localStorage.setItem(storagePrefix + sample.id, String(position));
    return true;
  } catch {
    return false;
  }
}

function clearSource(video: HTMLVideoElement) {
  if (!video.hasAttribute('src')) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}

function playbackMetrics(
  video: HTMLVideoElement,
  waits: number,
  startupMs: number | null,
) {
  const quality = video.getVideoPlaybackQuality?.();
  return {
    width: video.videoWidth,
    height: video.videoHeight,
    duration: Number.isFinite(video.duration) ? video.duration : null,
    position: video.currentTime,
    buffered: bufferedAhead(video.buffered, video.currentTime),
    waits,
    startupMs,
    droppedFrames: quality?.droppedVideoFrames ?? null,
    totalFrames: quality?.totalVideoFrames ?? null,
  };
}

export function useMediaPlayback(
  videoRef: RefObject<HTMLVideoElement | null>,
  initial: Sample,
) {
  const [sample, setSample] = useState(initial);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [hasSource, setHasSource] = useState(false);
  const [checkpoint, setCheckpoint] = useState(() => readCheckpoint(initial));
  const [metrics, setMetrics] = useState<ReturnType<
    typeof playbackMetrics
  > | null>(null);
  const [completed, setCompleted] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const active = useRef<Sample | null>(null);
  const generation = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const restore = useRef<number | null>(null);
  const savedSecond = useRef<number | null>(null);
  const startedAt = useRef(0);
  const startupMs = useRef<number | null>(null);
  const waits = useRef(0);

  useEffect(() => {
    const video = videoRef.current;
    function onPageHide() {
      const selected = active.current;
      if (
        selected &&
        video?.videoWidth &&
        !video.ended &&
        restore.current === null
      ) {
        writeCheckpoint(
          selected,
          checkpointPosition(String(video.currentTime), video.duration),
        );
      }
    }
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      active.current = null;
      generation.current += 1;
      window.clearTimeout(timer.current);
      if (video) clearSource(video);
    };
  }, [videoRef]);

  function remember(video: HTMLVideoElement, selected: Sample, force = false) {
    if (!video.videoWidth || restore.current !== null) return;
    const position = checkpointPosition(
      String(video.currentTime),
      video.duration,
    );
    const second = position === null ? null : Math.floor(position);
    if (!force && savedSecond.current === second) return;
    savedSecond.current = second;
    if (writeCheckpoint(selected, position)) setCheckpoint(position);
  }

  function release(video: HTMLVideoElement) {
    if (active.current) remember(video, active.current, true);
    active.current = null;
    generation.current += 1;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    clearSource(video);
    setHasSource(false);
  }

  function updateMetrics(video: HTMLVideoElement) {
    if (active.current) {
      setMetrics(playbackMetrics(video, waits.current, startupMs.current));
    }
  }

  function fail(video: HTMLVideoElement, message: string) {
    if (!active.current) return;
    release(video);
    setError(message);
    setPhase('error');
  }

  function startTimeout(video: HTMLVideoElement) {
    if (timer.current !== undefined) return;
    const attempt = generation.current;
    timer.current = window.setTimeout(() => {
      if (attempt === generation.current)
        fail(video, '等待数据超过 20 秒，请重试。');
    }, 20_000);
  }

  function stopTimeout() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }

  function choose(selected: Sample) {
    if (selected.id === sample.id) return;
    if (videoRef.current) release(videoRef.current);
    setSample(selected);
    setCheckpoint(readCheckpoint(selected));
    setMetrics(null);
    setPhase('idle');
  }

  function play() {
    const video = videoRef.current;
    if (!video) return;
    if (active.current && !video.paused && !video.ended) {
      video.pause();
      return;
    }

    if (!active.current) {
      active.current = sample;
      restore.current = readCheckpoint(sample);
      savedSecond.current =
        restore.current === null ? null : Math.floor(restore.current);
      startupMs.current = null;
      waits.current = 0;
      startedAt.current = performance.now();
      flushSync(() => {
        setHasSource(true);
        setMetrics(null);
        setPhase('loading');
      });
      // Set the source and play during the same user gesture in mobile WebViews.
      video.src = publicAssetUrl(sample.path);
    } else {
      setPhase('loading');
    }

    const attempt = ++generation.current;
    stopTimeout();
    startTimeout(video);
    void video.play().catch((reason: unknown) => {
      if (attempt !== generation.current) return;
      if (reason instanceof DOMException && reason.name === 'AbortError')
        return;
      fail(video, '无法启动播放，请确认浏览器允许播放并重试。');
    });
  }

  function onMetadata(video: HTMLVideoElement) {
    if (!active.current) return;
    const pending = restore.current;
    restore.current = null;
    const position = checkpointPosition(
      pending === null ? null : String(pending),
      video.duration,
    );
    if (position !== null) video.currentTime = position;
    updateMetrics(video);
  }

  function onPlaying(video: HTMLVideoElement) {
    if (!active.current) return;
    stopTimeout();
    if (startupMs.current === null)
      startupMs.current = performance.now() - startedAt.current;
    setPhase('playing');
    updateMetrics(video);
  }

  function onWaiting(video: HTMLVideoElement) {
    if (!active.current || video.paused || startupMs.current === null) return;
    waits.current += 1;
    startTimeout(video);
    setPhase('buffering');
    updateMetrics(video);
  }

  function onPause(video: HTMLVideoElement) {
    if (!active.current || video.ended || !video.paused) return;
    generation.current += 1;
    stopTimeout();
    remember(video, active.current, true);
    setPhase('paused');
    updateMetrics(video);
  }

  function onEnded(video: HTMLVideoElement) {
    const selected = active.current;
    if (!selected) return;
    stopTimeout();
    savedSecond.current = null;
    writeCheckpoint(selected, null);
    setCheckpoint(null);
    if (startupMs.current !== null) {
      setCompleted((previous) => new Set([...previous, selected.id]));
    }
    setPhase('ended');
    updateMetrics(video);
  }

  function onTimeUpdate(video: HTMLVideoElement, force = false) {
    if (!active.current) return;
    remember(video, active.current, force);
    updateMetrics(video);
  }

  function onError(video: HTMLVideoElement) {
    const code = video.error?.code;
    if (code === undefined) return;
    const reason =
      code === 2
        ? '网络读取失败。'
        : code === 3
          ? '浏览器解码失败。'
          : code === 4
            ? '浏览器或媒体源不支持此格式。'
            : '视频加载失败。';
    fail(video, `${reason}可重试所选样片。`);
  }

  function seek() {
    const video = videoRef.current;
    if (video && Number.isFinite(video.duration) && video.videoWidth) {
      video.currentTime = video.duration * 0.65;
    }
  }

  function unload() {
    if (videoRef.current) release(videoRef.current);
    setPhase('idle');
  }

  return {
    sample,
    phase,
    status: phase === 'error' ? error || messages.error : messages[phase],
    metrics,
    checkpoint,
    completed,
    hasSource,
    play,
    choose,
    seek,
    unload,
    onMetadata,
    onPlaying,
    onWaiting,
    onPause,
    onEnded,
    onTimeUpdate,
    onError,
    updateMetrics,
  };
}
