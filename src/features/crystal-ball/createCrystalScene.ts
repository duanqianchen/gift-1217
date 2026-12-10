import {
  ACESFilmicToneMapping,
  CubicBezierCurve3,
  MathUtils,
  PerspectiveCamera,
  PMREMGenerator,
  Vector3,
  WebGLRenderer,
  type Scene,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCrystalWorld } from './buildCrystalWorld';
import type { BuildingId } from './crystalBuildings';

export interface CrystalStats {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  rotation: number;
  zoom: number;
  frames: number;
  frameIntervalMs: number | null;
  bufferWidth: number;
  bufferHeight: number;
  disposed: boolean;
}

interface CrystalPostProcessor {
  render(deltaSeconds: number): void;
  resize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

interface CrystalSceneOptions {
  reducedMotion?: boolean;
  onStats?: (stats: CrystalStats) => void;
  onContextLost?: () => void;
  createPostProcessor?: (view: {
    renderer: WebGLRenderer;
    scene: Scene;
    camera: PerspectiveCamera;
  }) => CrystalPostProcessor;
}

export interface CrystalScene {
  canvas: HTMLCanvasElement;
  setAutoRotate(enabled: boolean): void;
  orbitBy(radians: number): void;
  zoomBy(scale: number): void;
  setBuildingLit(id: BuildingId, lit: boolean): void;
  deliverTo(id: BuildingId): Promise<boolean>;
  getStats(): CrystalStats;
  dispose(): void;
}

interface Delivery {
  elapsed: number;
  resolve(completed: boolean): void;
}

const deliveryDuration = 1.2;

export function createCrystalScene(
  host: HTMLElement,
  options: CrystalSceneOptions = {},
): CrystalScene {
  const canvas = document.createElement('canvas');
  canvas.className = 'crystal-scene-canvas';
  canvas.style.cssText =
    'display:block;width:100%;height:100%;touch-action:none';
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  });
  if (!context) throw new Error('此浏览器无法创建 WebGL 2 场景。');

  const cleanups: Array<() => void> = [
    () => context.getExtension('WEBGL_lose_context')?.loseContext(),
  ];
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const cleanup of cleanups.reverse()) cleanup();
    cleanups.length = 0;
  }

  try {
    const renderer = new WebGLRenderer({ canvas, context });
    renderer.toneMapping = ACESFilmicToneMapping;
    cleanups.push(() => renderer.dispose());
    const world = buildCrystalWorld();
    cleanups.push(world.dispose);
    const { scene, gift } = world;
    const room = new RoomEnvironment();
    const pmrem = new PMREMGenerator(renderer);
    try {
      const environment = pmrem.fromScene(room, 0.045);
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.72;
      cleanups.push(() => environment.dispose());
    } finally {
      room.dispose();
      pmrem.dispose();
    }

    const camera = new PerspectiveCamera(42, 1, 0.1, 35);
    camera.position.set(4.15, 2.65, 5.95);
    const controls = new OrbitControls(camera, canvas);
    cleanups.push(() => controls.dispose());
    controls.target.set(0, 0.48, 0);
    controls.enableDamping = !options.reducedMotion;
    controls.enablePan = false;
    controls.minDistance = 5.45;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 + 0.07;
    controls.autoRotateSpeed = 0.9;
    controls.update();

    const postProcessor = options.createPostProcessor?.({
      renderer,
      scene,
      camera,
    });
    if (postProcessor) cleanups.push(() => postProcessor.dispose());
    host.append(canvas);
    cleanups.push(() => canvas.remove());

    let frames = 0;
    let interval = 0;
    let lastStats = -Infinity;
    let previousTime: number | undefined;
    let frameRequest = 0;
    let visible = true;
    let lost = false;
    let delivery: Delivery | undefined;
    const giftPath = new CubicBezierCurve3(
      new Vector3(-0.86, 1.45, 0.67),
      new Vector3(-0.64, 1.68, 0.85),
      new Vector3(),
      new Vector3(),
    );

    function getStats(): CrystalStats {
      return {
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        rotation: controls.getAzimuthalAngle(),
        zoom: camera.position.distanceTo(controls.target),
        frames,
        frameIntervalMs: interval || null,
        bufferWidth: canvas.width,
        bufferHeight: canvas.height,
        disposed,
      };
    }

    function cancelFrame() {
      if (frameRequest) window.cancelAnimationFrame(frameRequest);
      frameRequest = 0;
      previousTime = undefined;
    }

    function finishDelivery(completed: boolean) {
      const active = delivery;
      delivery = undefined;
      active?.resolve(completed);
    }

    function isActive() {
      return !disposed && !lost && visible && !document.hidden;
    }

    function requestFrame() {
      if (!frameRequest && isActive())
        frameRequest = window.requestAnimationFrame(frame);
    }

    function draw(delta: number, time: number) {
      if (postProcessor) postProcessor.render(delta);
      else renderer.render(scene, camera);
      frames++;
      if (time - lastStats >= 350) {
        lastStats = time;
        options.onStats?.(getStats());
      }
    }

    function frame(time: number) {
      frameRequest = 0;
      if (!isActive()) return;
      const elapsed = previousTime === undefined ? 0 : time - previousTime;
      previousTime = time;
      if (elapsed)
        interval = interval ? MathUtils.lerp(interval, elapsed, 0.12) : elapsed;
      const delta = Math.min(elapsed / 1000, 0.05);
      controls.update(delta);
      if (!options.reducedMotion) world.advanceSnow(delta);
      if (delivery) {
        delivery.elapsed += elapsed / 1000;
        const progress = Math.min(delivery.elapsed / deliveryDuration, 1);
        giftPath.getPoint(progress, gift.position);
        gift.rotation.set(progress * Math.PI, progress * Math.PI * 3, 0);
        gift.scale.setScalar(MathUtils.lerp(1, 0.78, progress));
        if (progress === 1) finishDelivery(true);
      }
      draw(delta, time);
      if (!options.reducedMotion || delivery) requestFrame();
      else previousTime = undefined;
    }

    function resize() {
      if (disposed || lost) return;
      const { clientWidth, clientHeight } = host;
      const width = Math.max(clientWidth, 1);
      const height = Math.max(clientHeight, 1);
      const pixelRatio = window.devicePixelRatio;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setDrawingBufferSize(width, height, pixelRatio);
      postProcessor?.resize(width, height, pixelRatio);
      requestFrame();
    }

    function syncActivity() {
      if (isActive()) requestFrame();
      else cancelFrame();
    }

    function handleContextLoss() {
      lost = true;
      cancelFrame();
      finishDelivery(false);
      options.onContextLost?.();
    }

    canvas.addEventListener('webglcontextlost', handleContextLoss, {
      once: true,
    });
    document.addEventListener('visibilitychange', syncActivity);
    controls.addEventListener('change', requestFrame);
    cleanups.push(() => {
      canvas.removeEventListener('webglcontextlost', handleContextLoss);
      document.removeEventListener('visibilitychange', syncActivity);
      controls.removeEventListener('change', requestFrame);
      cancelFrame();
      finishDelivery(false);
    });
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    cleanups.push(() => resizeObserver.disconnect());
    if ('IntersectionObserver' in window) {
      const intersectionObserver = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        syncActivity();
      });
      intersectionObserver.observe(host);
      cleanups.push(() => intersectionObserver.disconnect());
    }
    resize();
    draw(0, performance.now());

    return {
      canvas,
      getStats,
      setAutoRotate(enabled) {
        controls.autoRotate = enabled && !options.reducedMotion;
        requestFrame();
      },
      orbitBy(radians) {
        controls.rotateLeft(radians);
        requestFrame();
      },
      zoomBy(scale) {
        controls.dollyIn(scale);
        requestFrame();
      },
      setBuildingLit(id, lit) {
        world.setBuildingLit(id, lit);
        requestFrame();
      },
      deliverTo(id) {
        if (disposed || lost) return Promise.resolve(false);
        finishDelivery(false);
        world.deliveryTarget(id, giftPath.v3);
        giftPath.v2.copy(giftPath.v3);
        giftPath.v2.y += 0.55;
        gift.visible = true;
        gift.scale.setScalar(1);
        gift.rotation.set(0, 0, 0);
        if (options.reducedMotion) {
          gift.position.copy(giftPath.v3);
          requestFrame();
          return Promise.resolve(true);
        }
        gift.position.copy(giftPath.v0);
        return new Promise<boolean>((resolve) => {
          delivery = { elapsed: 0, resolve };
          requestFrame();
        });
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
