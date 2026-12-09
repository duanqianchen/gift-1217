import { useEffect, useRef, useState } from 'react';
import type { createWinterScene } from './createWinterScene';
import './WinterCanvas.css';

type CanvasState = 'loading' | 'load-error' | 'render-error' | 'ready';

export function WinterCanvas() {
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ReturnType<typeof createWinterScene> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<CanvasState>('loading');
  const [lightsOn, setLightsOn] = useState(false);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const mount = document.createElement('div');
    stage.append(mount);
    let active = true;
    let engineLoaded = false;
    const timeout = window.setTimeout(fail, 12_000);

    function stop() {
      active = false;
      window.clearTimeout(timeout);
      sceneRef.current?.destroy();
      sceneRef.current = null;
      mount.remove();
    }

    function fail() {
      if (!active) return;
      stop();
      setPhase(engineLoaded ? 'render-error' : 'load-error');
    }

    void import('./createWinterScene')
      .then(({ createWinterScene }) => {
        if (!active) return;
        engineLoaded = true;
        sceneRef.current = createWinterScene(
          mount,
          () => {
            if (!active) return;
            window.clearTimeout(timeout);
            setPhase('ready');
          },
          fail,
        );
      })
      .catch(fail);

    return stop;
  }, [attempt]);

  const { status, button } = {
    loading: { status: '正在绘制雪景…', button: '切换小镇灯光' },
    'load-error': { status: '画布资源加载失败', button: '刷新页面' },
    'render-error': { status: '画布渲染失败', button: '重新加载画布' },
    ready: {
      status: lightsOn ? '窗灯亮起' : '窗灯熄灭',
      button: '切换小镇灯光',
    },
  }[phase];

  function runAction() {
    switch (phase) {
      case 'load-error':
        window.location.reload();
        break;
      case 'render-error':
        setPhase('loading');
        setLightsOn(false);
        setAttempt((previous) => previous + 1);
        break;
      case 'ready': {
        const next = !lightsOn;
        sceneRef.current?.setLights(next);
        setLightsOn(next);
        break;
      }
    }
  }

  return (
    <section
      className="winter-canvas"
      aria-label="画布与触控"
      data-canvas-state={phase}
    >
      <div className="winter-canvas__preview">
        <div
          className="winter-canvas__stage"
          ref={stageRef}
          role="img"
          aria-hidden={phase !== 'ready'}
          aria-label={
            lightsOn ? '冬日小镇，窗灯亮起' : '冬日小镇，入夜后的雪景'
          }
        />
        <span className="winter-canvas__badge">
          <span className="winter-canvas__indicator" aria-hidden="true" />
          Phaser · Canvas 2D
        </span>
      </div>
      <div className="winter-canvas__toolbar">
        <span className="winter-canvas__status" role="status">
          {status}
        </span>
        <button
          type="button"
          aria-pressed={phase === 'ready' ? lightsOn : undefined}
          className="winter-canvas__button"
          disabled={phase === 'loading'}
          onClick={runAction}
        >
          {phase === 'ready' && <span aria-hidden="true">✦</span>}
          {button}
        </button>
      </div>
    </section>
  );
}
