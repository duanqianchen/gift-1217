import { gsap } from 'gsap';
import { useEffect, useRef, useState } from 'react';
import {
  paintBirthdayStage,
  type BirthdayStageFrame,
} from './paintBirthdayStage';
import './FinalCelebration.css';

interface FinalCelebrationProps {
  reducedMotion: boolean;
  sound: boolean;
  storageFailed: boolean;
  onFinish: () => void;
  onExit: () => void;
}

const chime = [
  [0.04, 493.88],
  [0.25, 587.33],
  [0.47, 739.99],
  [0.66, 880],
  [0.92, 987.77],
  [1.15, 880],
  [1.42, 739.99],
  [1.68, 880],
  [2.05, 493.88],
  [2.05, 739.99],
  [2.05, 987.77],
] as const;

function startCelebrationSound(): AudioContext | null {
  const AudioEngine =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioEngine) return null;
  try {
    const context = new AudioEngine();
    void context
      .resume()
      .then(() => {
        if (context.state === 'closed') return;
        const start = context.currentTime;
        for (const [offset, frequency] of chime) {
          const oscillator = context.createOscillator();
          const envelope = context.createGain();
          const time = start + offset;
          oscillator.type = 'sine';
          oscillator.frequency.value = frequency;
          envelope.gain.setValueAtTime(0.001, time);
          envelope.gain.exponentialRampToValueAtTime(0.07, time + 0.02);
          envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.58);
          oscillator.connect(envelope);
          envelope.connect(context.destination);
          oscillator.onended = () => {
            oscillator.disconnect();
            envelope.disconnect();
          };
          oscillator.start(time);
          oscillator.stop(time + 0.6);
        }
      })
      .catch(() => undefined);
    return context;
  } catch {
    return null;
  }
}

type Stage = 'ready' | 'lighting' | 'complete';

export default function FinalCelebration({
  reducedMotion,
  sound,
  storageFailed,
  onFinish,
  onExit,
}: FinalCelebrationProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const finishButton = useRef<HTMLButtonElement>(null);
  const activeTimeline = useRef<gsap.core.Timeline | null>(null);
  const drawFrame = useRef<(() => void) | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const frame = useRef<BirthdayStageFrame>({ candles: 0, glow: 0, sparks: 0 });
  const [stage, setStage] = useState<Stage>('ready');
  const [lit, setLit] = useState(0);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext('2d', { alpha: false });
    if (!context) return;

    function paint() {
      if (element && context) {
        paintBirthdayStage(
          context,
          element.width,
          element.height,
          frame.current,
        );
      }
    }

    function resize() {
      if (!element) return;
      const bounds = element.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(bounds.width * ratio));
      const height = Math.max(1, Math.round(bounds.height * ratio));
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      paint();
    }

    drawFrame.current = paint;
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => {
      observer.disconnect();
      drawFrame.current = null;
    };
  }, []);

  useEffect(() => {
    function onVisibility() {
      const voice = audio.current;
      if (document.hidden) {
        activeTimeline.current?.pause();
        if (voice?.state === 'running')
          void voice.suspend().catch(() => undefined);
      } else {
        activeTimeline.current?.resume();
        if (voice?.state === 'suspended')
          void voice.resume().catch(() => undefined);
      }
    }

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      activeTimeline.current?.kill();
      activeTimeline.current = null;
      const voice = audio.current;
      audio.current = null;
      if (voice && voice.state !== 'closed')
        void voice.close().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (stage === 'complete')
      finishButton.current?.focus({ preventScroll: true });
  }, [stage]);

  function lightCandles() {
    if (stage !== 'ready' || activeTimeline.current) return;
    if (sound) audio.current = startCelebrationSound();

    function complete() {
      Object.assign(frame.current, { candles: 8, glow: 1, sparks: 1 });
      drawFrame.current?.();
      setLit(8);
      setStage('complete');
    }

    if (reducedMotion) {
      complete();
      return;
    }

    setStage('lighting');
    const timeline = gsap.timeline({
      onUpdate: () => drawFrame.current?.(),
      onComplete: complete,
      paused: true,
    });
    activeTimeline.current = timeline;
    timeline.to(
      frame.current,
      { candles: 8, duration: 2.2, ease: 'none' },
      0.12,
    );
    timeline.to(
      frame.current,
      { glow: 1, duration: 2.6, ease: 'sine.out' },
      0.1,
    );
    timeline.to(
      frame.current,
      { sparks: 1, duration: 1.55, ease: 'sine.out' },
      1.5,
    );
    for (let flame = 1; flame <= 8; flame++) {
      timeline.call(setLit, [flame], 0.12 + (2.2 * flame) / 8);
    }
    if (!document.hidden) timeline.play();
  }

  return (
    <main
      className="final-celebration"
      data-testid="final-celebration"
      data-phase={stage}
    >
      <div className="final-celebration__frame">
        <header className="final-celebration__masthead">
          <div>
            <p className="final-celebration__chapter">
              第1217号礼物 <span aria-hidden="true">✦</span> 最终章
            </p>
            <h1>生日快乐</h1>
          </div>
          <button
            className="final-celebration__button"
            type="button"
            onClick={onExit}
          >
            返回主菜单
          </button>
        </header>

        <div className="final-celebration__layout">
          <figure className="final-celebration__stage">
            <canvas
              ref={canvas}
              role="img"
              aria-label="雪夜树林中的双层生日蛋糕和八支蜡烛"
              data-testid="celebration-canvas"
            />
            <figcaption>
              <span>冬日生日庆典</span>
              <output
                data-testid="celebration-lights"
                aria-label="已点亮的蜡烛"
              >
                {lit} / 8
              </output>
            </figcaption>
          </figure>

          <section
            className="final-celebration__letter"
            aria-labelledby="final-celebration-letter"
          >
            <h2 id="final-celebration-letter">今晚的愿望</h2>
            <p className="final-celebration__wish">
              八位朋友把祝福送到这里。最后一支烛光亮起时，把这片刻留给自己的愿望。
            </p>
            <div className="final-celebration__meter" aria-hidden="true">
              {Array.from({ length: 8 }, (_, index) => (
                <span key={index} data-lit={index < lit}>
                  ✦
                </span>
              ))}
            </div>
            {stage === 'ready' && (
              <button
                className="final-celebration__button final-celebration__button--accent"
                type="button"
                onClick={lightCandles}
              >
                点亮生日烛光
              </button>
            )}
            {stage === 'lighting' && (
              <p className="final-celebration__status" role="status">
                烛光正依次亮起…
              </p>
            )}
            {stage === 'complete' && (
              <>
                <p className="final-celebration__status" role="status">
                  八支蜡烛都亮了。生日快乐。
                </p>
                <button
                  className="final-celebration__button final-celebration__button--accent"
                  type="button"
                  ref={finishButton}
                  onClick={onFinish}
                >
                  保存并进入纪念模式
                </button>
              </>
            )}
            {storageFailed && (
              <p className="final-celebration__status" role="status">
                浏览器存储不可用。当前页面仍可进入纪念模式。
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
