import { useRef, useState } from 'react';
import samples from '../../config/media-quality.json';
import { useMediaPlayback, type Sample } from './useMediaPlayback';
import './MediaQualityProbe.css';

const mbps = (bitrate: number) => `${(bitrate / 1_000_000).toFixed(2)} Mb/s`;
const seconds = (value: number) => `${value.toFixed(1)} 秒`;

type CodecResult = {
  declared: CanPlayTypeResult;
  decoding: MediaCapabilitiesDecodingInfo | null;
};

async function checkCodec(
  video: HTMLVideoElement,
  sample: Sample,
): Promise<CodecResult> {
  const {
    container,
    videoCodec,
    audioContainer,
    audioCodec,
    width,
    height,
    frameRate,
    bitrate,
  } = sample;
  const declared = video.canPlayType(
    `${container}; codecs="${videoCodec}, ${audioCodec}"`,
  );
  let decoding: MediaCapabilitiesDecodingInfo | null = null;
  try {
    if (navigator.mediaCapabilities?.decodingInfo) {
      decoding = await navigator.mediaCapabilities.decodingInfo({
        type: 'file',
        video: {
          contentType: `${container}; codecs="${videoCodec}"`,
          width,
          height,
          bitrate,
          framerate: frameRate,
        },
        audio: {
          contentType: `${audioContainer}; codecs="${audioCodec}"`,
          channels: '2',
          samplerate: 48000,
        },
      });
    }
  } catch {
    // Embedded engines can provide only canPlayType; keep its result visible.
  }
  return { declared, decoding };
}

function CodecChecks({ completed }: { completed: ReadonlySet<string> }) {
  const [results, setResults] = useState<Readonly<Record<string, CodecResult>>>(
    {},
  );
  const [checking, setChecking] = useState(false);

  async function check() {
    setChecking(true);
    try {
      const video = document.createElement('video');
      const rows = await Promise.all(
        samples.map(
          async (sample) =>
            [sample.id, await checkCodec(video, sample)] as const,
        ),
      );
      setResults(Object.fromEntries(rows));
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="media-quality__card media-quality__codecs">
      <h3>编码与封装</h3>
      <p>浏览器声明仅供预检。逐一选择样片播放，可记录本次实际结果。</p>
      <button
        type="button"
        className="media-quality__button"
        disabled={checking}
        onClick={() => void check()}
      >
        {checking ? '正在检测…' : '检测编码能力'}
      </button>
      <ul className="media-quality__codec-list" id="media-quality-codecs">
        {samples.map((sample) => {
          const row = results[sample.id];
          const decoding = row?.decoding;
          const declaration = row
            ? row.declared === 'probably'
              ? '可能支持'
              : row.declared === 'maybe'
                ? '待确认'
                : '未声明支持'
            : '待检测';
          return (
            <li key={sample.id} data-codec={sample.id}>
              <strong>{sample.name}</strong>
              <span>格式声明 · {declaration}</span>
              {decoding && (
                <span>
                  解码预测 ·{' '}
                  {decoding.supported
                    ? `流畅 ${decoding.smooth ? '是' : '否'}，节能 ${decoding.powerEfficient ? '是' : '否'}`
                    : '未声明支持'}
                </span>
              )}
              <span>
                实播 · {completed.has(sample.id) ? '已播放至结束' : '尚未完成'}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MediaQualityProbe() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const probe = useMediaPlayback(videoRef, samples[0]);
  const { sample, phase, metrics, checkpoint, hasSource, status } = probe;
  const primary =
    phase === 'playing' || phase === 'buffering'
      ? '暂停播放'
      : phase === 'error'
        ? '重试所选样片'
        : phase === 'paused'
          ? '继续播放'
          : '播放所选样片';

  return (
    <section
      className="media-quality"
      id="media-quality"
      aria-labelledby="media-quality-title"
    >
      <div className="media-quality__heading">
        <h2 id="media-quality-title">高码率与兼容性测试</h2>
      </div>
      <div className="media-quality__grid">
        <div className="media-quality__card media-quality__player">
          <label htmlFor="media-quality-format">合成样片</label>
          <select
            id="media-quality-format"
            value={sample.id}
            onChange={(event) => {
              const selected = samples.find(
                ({ id }) => id === event.target.value,
              );
              if (selected) probe.choose(selected);
            }}
          >
            {samples.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <p className="media-quality__sample" aria-label="样片规格">
            {sample.width} × {sample.height} · {sample.frameRate} fps ·{' '}
            {mbps(sample.bitrate)} 视频 ·{' '}
            {(sample.bytes / 1_000_000).toFixed(1)} MB
          </p>
          <p className="media-quality__instructions">
            点击后按需加载，样片含立体声提示音。
          </p>
          <button
            type="button"
            className="media-quality__button media-quality__button--primary"
            id="media-quality-play"
            onClick={probe.play}
            disabled={phase === 'loading'}
            aria-controls="media-quality-player"
          >
            {phase === 'loading' ? '正在加载…' : primary}
          </button>
          <video
            className="media-quality__video"
            id="media-quality-player"
            ref={videoRef}
            controls
            playsInline
            preload="none"
            hidden={!hasSource}
            aria-label="合成视频兼容性样片"
            onLoadedMetadata={(event) => probe.onMetadata(event.currentTarget)}
            onPlaying={(event) => probe.onPlaying(event.currentTarget)}
            onPause={(event) => probe.onPause(event.currentTarget)}
            onWaiting={(event) => probe.onWaiting(event.currentTarget)}
            onEnded={(event) => probe.onEnded(event.currentTarget)}
            onTimeUpdate={(event) => probe.onTimeUpdate(event.currentTarget)}
            onSeeked={(event) => probe.onTimeUpdate(event.currentTarget, true)}
            onProgress={(event) => probe.updateMetrics(event.currentTarget)}
            onError={(event) => probe.onError(event.currentTarget)}
          />
          {hasSource && (
            <div className="media-quality__actions">
              <button
                type="button"
                id="media-quality-seek"
                className="media-quality__button"
                disabled={!metrics?.duration}
                onClick={probe.seek}
              >
                跳至后半段
              </button>
              <button
                type="button"
                id="media-quality-release"
                className="media-quality__button"
                onClick={probe.unload}
              >
                释放播放器
              </button>
            </div>
          )}
          <p
            className="media-quality__status"
            id="media-quality-status"
            role="status"
            data-state={phase}
          >
            {status}
          </p>
          {checkpoint !== null && (
            <p
              className="media-quality__checkpoint"
              id="media-quality-checkpoint"
            >
              已保存 {seconds(checkpoint)} 的续播位置，可刷新后重开同一样片。
            </p>
          )}
          {metrics && (
            <dl className="media-quality__metrics" aria-label="实际播放指标">
              <div>
                <dt>读取尺寸</dt>
                <dd>
                  {metrics.width > 0
                    ? `${metrics.width} × ${metrics.height}`
                    : '读取中'}
                </dd>
              </div>
              <div>
                <dt>首次开始播放</dt>
                <dd>
                  {metrics.startupMs === null
                    ? '等待播放'
                    : `${Math.round(metrics.startupMs)} ms`}
                </dd>
              </div>
              <div>
                <dt>当前位置 / 时长</dt>
                <dd>
                  {seconds(metrics.position)} /{' '}
                  {metrics.duration === null ? '—' : seconds(metrics.duration)}
                </dd>
              </div>
              <div>
                <dt>当前位置后的缓冲</dt>
                <dd>{seconds(metrics.buffered)}</dd>
              </div>
              <div>
                <dt>播放后等待事件</dt>
                <dd>{metrics.waits} 次</dd>
              </div>
              <div>
                <dt>丢帧 / 总帧</dt>
                <dd>
                  {metrics.droppedFrames === null
                    ? '浏览器未提供'
                    : `${metrics.droppedFrames} / ${metrics.totalFrames}`}
                </dd>
              </div>
            </dl>
          )}
        </div>
        <CodecChecks completed={probe.completed} />
      </div>
    </section>
  );
}
