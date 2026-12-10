import { useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { publicAssetUrl } from '../../assets/media';
import mediaConfig from '../../config/media.json';
import { hasStorageProbe, runStorageProbe } from './storageProbe';
import './BrowserChecks.css';

type Result = {
  state: 'idle' | 'pending' | 'passed' | 'failed';
  message: string;
};

const idle: Result = { state: 'idle', message: '等待测试' };
const videoError: Result = {
  state: 'failed',
  message: '视频播放失败，请重试。',
};
const videoPlaying: Result = {
  state: 'passed',
  message: '测试画面已开始播放。',
};

function CheckCard({
  id,
  title,
  description,
  result,
  children,
}: {
  id: string;
  title: string;
  description: string;
  result: Result;
  children: ReactNode;
}) {
  return (
    <article className="browser-checks__card" aria-labelledby={`${id}-title`}>
      <div className="browser-checks__header">
        <h3 id={`${id}-title`}>{title}</h3>
        <p>{description}</p>
      </div>
      {children}
      <p
        className="browser-checks__status"
        data-state={result.state}
        id={`${id}-status`}
        role="status"
      >
        {result.message}
      </p>
    </article>
  );
}

function AudioCheck() {
  const [result, setResult] = useState(idle);

  async function playTone() {
    const AudioEngine =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioEngine) {
      setResult({ state: 'failed', message: '浏览器不支持 Web Audio。' });
      return;
    }

    setResult({ state: 'pending', message: '正在播放测试音…' });
    let context: AudioContext | undefined;
    let timeout: number | undefined;
    try {
      context = new AudioEngine();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.frequency.value = 660;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      oscillator.connect(gain);
      gain.connect(context.destination);

      const ended = new Promise<void>((resolve) => {
        oscillator.onended = () => resolve();
      });
      oscillator.start(now);
      oscillator.stop(now + 0.3);
      const expired = new Promise<never>((_, reject) => {
        timeout = window.setTimeout(
          () => reject(new Error('Audio playback timed out')),
          3000,
        );
      });
      await Promise.race([Promise.all([context.resume(), ended]), expired]);
      setResult({
        state: 'passed',
        message: '测试音已播放，请确认听到提示音。',
      });
    } catch {
      setResult({ state: 'failed', message: '测试音未能播放，请再次点击。' });
    } finally {
      window.clearTimeout(timeout);
      if (context) void context.close().catch(() => undefined);
    }
  }

  return (
    <CheckCard
      id="audio-check"
      title="音频"
      description="轻触后听一声短音。"
      result={result}
    >
      <button
        className="browser-checks__button"
        type="button"
        disabled={result.state === 'pending'}
        aria-describedby="audio-check-status"
        onClick={() => void playTone()}
      >
        播放测试音
      </button>
    </CheckCard>
  );
}

function VideoCheck() {
  const [result, setResult] = useState(idle);
  const [visible, setVisible] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  async function playVideo() {
    const video = videoRef.current;
    if (!video) return;

    flushSync(() => {
      setVisible(true);
      setResult({ state: 'pending', message: '正在加载测试视频…' });
    });
    let timeout: number | undefined;
    try {
      if (video.error) video.load();
      const expired = new Promise<never>((_, reject) => {
        timeout = window.setTimeout(
          () => reject(new Error('Video start timed out')),
          12000,
        );
      });
      await Promise.race([video.play(), expired]);
    } catch {
      video.pause();
      setResult(videoError);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  return (
    <CheckCard
      id="video-check"
      title="视频"
      description="检查短片能否在页面内播放。"
      result={result}
    >
      <button
        className="browser-checks__button"
        type="button"
        disabled={result.state === 'pending'}
        aria-controls="test-video"
        aria-describedby="video-check-status"
        onClick={() => void playVideo()}
      >
        播放测试视频
      </button>
      <video
        className="browser-checks__video"
        id="test-video"
        ref={videoRef}
        src={
          visible ? publicAssetUrl(mediaConfig.playbackProbe.path) : undefined
        }
        controls
        playsInline
        muted
        preload="none"
        hidden={!visible}
        aria-label="无声合成测试视频"
        onTimeUpdate={(event) => {
          const video = event.currentTarget;
          if (video.currentTime > 0 && !video.paused && !video.ended) {
            setResult(videoPlaying);
          }
        }}
        onEnded={() =>
          setResult({ state: 'passed', message: '测试视频已播放完毕。' })
        }
        onError={() => setResult(videoError)}
      />
    </CheckCard>
  );
}

const storageError: Result = { state: 'failed', message: '本地存储读写失败。' };

function StorageCheck() {
  const [result, setResult] = useState<Result>(() => {
    try {
      return hasStorageProbe(window.localStorage)
        ? { state: 'passed', message: '刷新后成功读取测试记录。' }
        : idle;
    } catch {
      return storageError;
    }
  });

  function checkStorage() {
    try {
      setResult(
        runStorageProbe(window.localStorage)
          ? { state: 'passed', message: '本地存储读写成功。' }
          : storageError,
      );
    } catch {
      setResult(storageError);
    }
  }

  return (
    <CheckCard
      id="storage-check"
      title="本地存储"
      description="写入测试标记后，可刷新验证。"
      result={result}
    >
      <button
        className="browser-checks__button"
        type="button"
        aria-describedby="storage-check-status"
        onClick={checkStorage}
      >
        写入并读取
      </button>
    </CheckCard>
  );
}

export function BrowserChecks() {
  return (
    <div className="browser-checks">
      <AudioCheck />
      <VideoCheck />
      <StorageCheck />
    </div>
  );
}
