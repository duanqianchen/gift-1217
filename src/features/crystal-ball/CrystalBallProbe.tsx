import { useEffect, useRef, useState } from 'react';
import { crystalBuildings, type BuildingId } from './crystalBuildings';
import type { CrystalScene, CrystalStats } from './createCrystalScene';
import './CrystalBallProbe.css';

type ProbeState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'released'
  | 'load-error'
  | 'render-error'
  | 'context-lost';

type DeliveryState = 'idle' | 'running' | 'done' | 'failed';

const statusText: Record<ProbeState, string> = {
  idle: '等待加载实时场景。',
  loading: '正在加载 Three.js 实时场景…',
  ready: 'WebGL2 场景已就绪。',
  released: '3D 场景已释放，可以重新加载。',
  'load-error': '3D 模块加载失败，请刷新页面后重试。',
  'render-error': '无法初始化 WebGL2 场景。请重试，或换用支持 WebGL2 的设备。',
  'context-lost': 'WebGL2 上下文已中断。可以重新加载 3D 场景。',
};

const deliveryText: Record<DeliveryState, string> = {
  idle: '',
  running: '正在交付道具…',
  done: '道具已交付。',
  failed: '道具交付中断，请重试。',
};

const resourceLabels = [
  ['drawCalls', '绘制调用'],
  ['triangles', '三角形'],
  ['geometries', '几何体'],
  ['textures', '纹理'],
  ['rotation', '环绕角（rad）'],
  ['zoom', '相机距离'],
  ['frames', '渲染帧'],
  ['frameIntervalMs', '帧间隔（ms）'],
  ['bufferWidth', '绘制缓冲宽度'],
  ['bufferHeight', '绘制缓冲高度'],
] as const;

const dragStep = Math.PI / 8;

export function CrystalBallProbe() {
  const host = useRef<HTMLDivElement>(null);
  const currentScene = useRef<CrystalScene | null>(null);
  const attempt = useRef(0);
  const loadTimeout = useRef<number | undefined>(undefined);
  const [phase, setPhase] = useState<ProbeState>('idle');
  const [stats, setStats] = useState<CrystalStats>();
  const [mounts, setMounts] = useState(0);
  const [releases, setReleases] = useState(0);
  const [lit, setLit] = useState<Partial<Record<BuildingId, boolean>>>({});
  const [target, setTarget] = useState<BuildingId>(crystalBuildings[0].id);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [delivery, setDelivery] = useState<DeliveryState>('idle');

  useEffect(() => {
    return () => {
      attempt.current += 1;
      window.clearTimeout(loadTimeout.current);
      currentScene.current?.dispose();
      currentScene.current = null;
    };
  }, []);

  function release(nextPhase: ProbeState = 'released') {
    attempt.current += 1;
    window.clearTimeout(loadTimeout.current);
    const scene = currentScene.current;
    currentScene.current = null;
    if (scene) {
      scene.dispose();
      setReleases((value) => value + 1);
    }
    setStats(undefined);
    setDelivery('idle');
    setPhase(nextPhase);
  }

  async function start() {
    const container = host.current;
    if (!container || currentScene.current) return;

    const request = ++attempt.current;
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    setReducedMotion(prefersReducedMotion);
    setAutoOrbit(false);
    setLit({});
    setDelivery('idle');
    setPhase('loading');
    window.clearTimeout(loadTimeout.current);
    loadTimeout.current = window.setTimeout(() => {
      if (request === attempt.current) release('load-error');
    }, 18_000);

    let engineLoaded = false;
    try {
      const { createCrystalScene } = await import('./createCrystalScene');
      if (request !== attempt.current) return;
      engineLoaded = true;
      const scene = createCrystalScene(container, {
        reducedMotion: prefersReducedMotion,
        onContextLost() {
          if (request === attempt.current) release('context-lost');
        },
        onStats(nextStats) {
          if (request === attempt.current) setStats(nextStats);
        },
      });
      if (request !== attempt.current) {
        scene.dispose();
        return;
      }

      currentScene.current = scene;
      window.clearTimeout(loadTimeout.current);
      setStats(scene.getStats());
      setMounts((value) => value + 1);
      setPhase('ready');
    } catch {
      if (request === attempt.current) {
        release(engineLoaded ? 'render-error' : 'load-error');
      }
    }
  }

  function toggleBuilding(id: BuildingId) {
    const value = !lit[id];
    currentScene.current?.setBuildingLit(id, value);
    setLit({ ...lit, [id]: value });
  }

  function toggleAutoOrbit() {
    currentScene.current?.setAutoRotate(!autoOrbit);
    setAutoOrbit(!autoOrbit);
  }

  async function deliver() {
    const scene = currentScene.current;
    if (!scene) return;
    setDelivery('running');
    const stage = host.current;
    const bounds = stage?.getBoundingClientRect();
    if (bounds && (bounds.top < 0 || bounds.bottom > window.innerHeight)) {
      stage?.scrollIntoView({
        block: 'nearest',
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    }
    try {
      const delivered = await scene.deliverTo(target);
      if (scene === currentScene.current) {
        setDelivery(delivered ? 'done' : 'failed');
      }
    } catch {
      if (scene === currentScene.current) setDelivery('failed');
    }
  }

  function handleLoad() {
    if (phase === 'load-error') {
      window.location.reload();
      return;
    }
    void start();
  }

  const expanded = phase === 'loading' || phase === 'ready';
  const startLabel =
    phase === 'load-error'
      ? '刷新页面'
      : phase === 'idle'
        ? '加载 3D 水晶球'
        : '重新加载 3D 水晶球';
  const diagnostics = [
    ...resourceLabels.map(
      ([name, label]) => [name, label, stats?.[name]] as const,
    ),
    ['mounts', '已创建场景', mounts],
    ['releases', '已释放场景', releases],
  ] as const;

  return (
    <section
      className="crystal-probe"
      id="crystal-ball"
      aria-labelledby="crystal-probe-title"
      data-crystal-state={phase}
    >
      <div className="checks__heading">
        <h2 id="crystal-probe-title">3D 水晶球</h2>
        <span className="checks__rule" aria-hidden="true" />
      </div>

      <div className="crystal-probe__panel">
        <div className="crystal-probe__visual" hidden={!expanded}>
          <div
            ref={host}
            className="crystal-probe__stage"
            aria-busy={phase === 'loading'}
            aria-describedby={
              phase === 'ready' ? 'crystal-probe-gestures' : undefined
            }
          />
          {phase === 'ready' && (
            <p className="crystal-probe__gestures" id="crystal-probe-gestures">
              单指拖动可 360° 环绕，双指捏合可缩放。鼠标也可拖动和滚轮缩放。
            </p>
          )}
        </div>
        <div className="crystal-probe__controls">
          <div className="crystal-probe__summary">
            <p className="crystal-probe__status" role="status">
              {statusText[phase]}
            </p>
            {phase === 'loading' ? (
              <button
                type="button"
                className="crystal-probe__button"
                onClick={() => release('idle')}
              >
                取消加载
              </button>
            ) : phase === 'ready' ? (
              <button
                type="button"
                className="crystal-probe__button"
                onClick={() => release()}
              >
                释放 3D 资源
              </button>
            ) : (
              <button
                type="button"
                className="crystal-probe__button crystal-probe__button--primary"
                onClick={handleLoad}
              >
                {startLabel}
              </button>
            )}
          </div>

          {phase === 'ready' && (
            <>
              <fieldset className="crystal-probe__group">
                <legend>相机</legend>
                <div className="crystal-probe__buttons">
                  <button
                    type="button"
                    className="crystal-probe__button"
                    onClick={() => currentScene.current?.orbitBy(dragStep)}
                  >
                    向左旋转
                  </button>
                  <button
                    type="button"
                    className="crystal-probe__button"
                    onClick={() => currentScene.current?.orbitBy(-dragStep)}
                  >
                    向右旋转
                  </button>
                  <button
                    type="button"
                    className="crystal-probe__button"
                    onClick={() => currentScene.current?.zoomBy(0.83)}
                  >
                    放大
                  </button>
                  <button
                    type="button"
                    className="crystal-probe__button"
                    onClick={() => currentScene.current?.zoomBy(1.2)}
                  >
                    缩小
                  </button>
                  <button
                    type="button"
                    className="crystal-probe__button"
                    aria-pressed={autoOrbit}
                    disabled={reducedMotion}
                    onClick={toggleAutoOrbit}
                  >
                    自动运镜
                  </button>
                </div>
                {reducedMotion && (
                  <p className="crystal-probe__hint">
                    当前系统设置为减弱动态效果。
                  </p>
                )}
              </fieldset>
              <fieldset className="crystal-probe__group">
                <legend>建筑灯光</legend>
                <div className="crystal-probe__buttons">
                  {crystalBuildings.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      className="crystal-probe__button"
                      aria-pressed={Boolean(lit[id])}
                      data-crystal-building={id}
                      onClick={() => toggleBuilding(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="crystal-probe__group">
                <legend>道具交付</legend>
                <div className="crystal-probe__buttons">
                  <select
                    className="crystal-probe__select"
                    aria-label="交付地点"
                    disabled={delivery === 'running'}
                    value={target}
                    onChange={(event) =>
                      setTarget(event.target.value as BuildingId)
                    }
                  >
                    {crystalBuildings.map(({ id, label }) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <button
                    className="crystal-probe__button"
                    type="button"
                    disabled={delivery === 'running'}
                    onClick={() => void deliver()}
                  >
                    交付道具
                  </button>
                </div>
                <p
                  className="crystal-probe__status"
                  role="status"
                  data-crystal-delivery={delivery}
                >
                  {deliveryText[delivery]}
                </p>
              </fieldset>
            </>
          )}
        </div>
        {(mounts > 0 || phase === 'ready') && (
          <details className="crystal-probe__diagnostics">
            <summary>渲染与资源诊断</summary>
            <dl className="crystal-probe__stats">
              {diagnostics.map(([name, label, value]) => (
                <div key={name}>
                  <dt>{label}</dt>
                  <dd data-crystal-stat={name} data-value={value}>
                    {value == null || Number.isInteger(value)
                      ? (value ?? '—')
                      : value.toFixed(2)}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="crystal-probe__hint">
              帧间隔取自浏览器帧回调。几何体和纹理为渲染器计数。
            </p>
          </details>
        )}
      </div>
    </section>
  );
}
