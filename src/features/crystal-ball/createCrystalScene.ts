import {
  ACESFilmicToneMapping,
  CubicBezierCurve3,
  MathUtils,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Mesh,
  type Scene,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChapterEnvironment } from './ChapterEnvironment';
import { buildCrystalWorld } from './buildCrystalWorld';
import type { BuildingId, CrystalVariant } from './crystalBuildings';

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

export interface CrystalSceneOptions {
  variant?: CrystalVariant;
  reducedMotion?: boolean;
  onStats?: (stats: CrystalStats) => void;
  onContextLost?: () => void;
  onBuildingSelect?: (id: BuildingId) => void;
  createPostProcessor?: (view: {
    renderer: WebGLRenderer;
    scene: Scene;
    camera: PerspectiveCamera;
  }) => CrystalPostProcessor;
}

export interface CrystalScene {
  canvas: HTMLCanvasElement;
  setAutoRotate(enabled: boolean): void;
  setPaused(paused: boolean): void;
  focusOn(id: BuildingId): void;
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

interface CameraFlight {
  elapsed: number;
  start: Spherical;
  end: Spherical;
  startTarget: Vector3;
  endTarget: Vector3;
}

const cameraFlightDuration = 0.64;

export function createCrystalScene(
  host: HTMLElement,
  options: CrystalSceneOptions = {},
): CrystalScene {
  const variant = options.variant ?? 'diagnostic';
  const inChapter = variant === 'chapter';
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
    if (inChapter) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = PCFShadowMap;
    }
    cleanups.push(() => renderer.dispose());
    const world = buildCrystalWorld(variant);
    cleanups.push(world.dispose);
    const { scene, gift } = world;
    const room = inChapter ? new ChapterEnvironment() : new RoomEnvironment();
    const pmrem = new PMREMGenerator(renderer);
    try {
      const environment = pmrem.fromScene(room, 0.045);
      scene.environment = environment.texture;
      scene.environmentIntensity = inChapter ? 0.78 : 0.72;
      cleanups.push(() => environment.dispose());
    } finally {
      room.dispose();
      pmrem.dispose();
    }

    const camera = new PerspectiveCamera(42, 1, 0.1, 35);
    if (inChapter) camera.position.set(4.1, 3.19, 5.72);
    else camera.position.set(4.15, 2.65, 5.95);
    const controls = new OrbitControls(camera, canvas);
    cleanups.push(() => controls.dispose());
    controls.target.set(0, 0.48, 0);
    controls.enableDamping = !options.reducedMotion;
    controls.enablePan = false;
    controls.minDistance = 5.45;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 + 0.07;
    controls.autoRotateSpeed = inChapter ? 1.8 : 0.9;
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
    let paused = false;
    let autoOrbit = false;
    let delivery: Delivery | undefined;
    let cameraFlight: CameraFlight | undefined;
    let baseDistance = camera.position.distanceTo(controls.target);
    const cameraOffset = new Vector3();
    const cameraAngles = new Spherical();
    const focusDestination = new Vector3();
    const deliveryDuration = inChapter ? 1.56 : 1.2;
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
      if (inChapter) {
        gift.visible = false;
        world.advanceArrival(giftPath.v3, 1);
      }
      syncControls();
      active?.resolve(completed);
    }

    function isActive() {
      return !disposed && !lost && !paused && visible && !document.hidden;
    }

    function syncControls() {
      controls.enabled = !paused && !lost && !disposed && !delivery;
      controls.autoRotate =
        autoOrbit && !options.reducedMotion && !cameraFlight && !delivery;
      controls.enableDamping = !options.reducedMotion && !cameraFlight;
    }

    function focusOn(id: BuildingId) {
      if (disposed || lost || !world.deliveryTarget(id, focusDestination))
        return;
      const startTarget = controls.target.clone();
      const endTarget = new Vector3(
        focusDestination.x * 0.11,
        0.36,
        focusDestination.z * 0.11,
      );
      const start = new Spherical().setFromVector3(
        cameraOffset.copy(camera.position).sub(startTarget),
      );
      const azimuth = Math.atan2(focusDestination.x, focusDestination.z);
      const turn =
        MathUtils.euclideanModulo(
          azimuth - start.theta + Math.PI,
          Math.PI * 2,
        ) - Math.PI;
      const end = new Spherical(
        Math.max(controls.minDistance, baseDistance * 0.92),
        1.14,
        start.theta + turn,
      );
      if (options.reducedMotion) {
        controls.target.copy(endTarget);
        camera.position.copy(endTarget).add(cameraOffset.setFromSpherical(end));
        controls.update(0);
      } else {
        cameraFlight = { elapsed: 0, start, end, startTarget, endTarget };
        syncControls();
      }
      requestFrame();
    }

    function advanceCamera(elapsed: number) {
      if (!cameraFlight) return;
      cameraFlight.elapsed += elapsed;
      const { start, end, startTarget, endTarget } = cameraFlight;
      const progress = Math.min(cameraFlight.elapsed / cameraFlightDuration, 1);
      const ease = MathUtils.smoothstep(progress, 0, 1);
      controls.target.lerpVectors(startTarget, endTarget, ease);
      cameraAngles.set(
        MathUtils.lerp(start.radius, end.radius, ease),
        MathUtils.lerp(start.phi, end.phi, ease),
        MathUtils.lerp(start.theta, end.theta, ease),
      );
      camera.position
        .copy(controls.target)
        .add(cameraOffset.setFromSpherical(cameraAngles));
      if (progress === 1) {
        cameraFlight = undefined;
        syncControls();
      }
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
      advanceCamera(elapsed / 1000);
      controls.update(delta);
      if (!options.reducedMotion) world.advanceSnow(delta);
      if (delivery) {
        delivery.elapsed += elapsed / 1000;
        const progress = Math.min(delivery.elapsed / deliveryDuration, 1);
        const flight = inChapter ? Math.min(progress / 0.69, 1) : progress;
        giftPath.getPoint(flight, gift.position);
        gift.rotation.set(flight * Math.PI, flight * Math.PI * 3, 0);
        gift.scale.setScalar(MathUtils.lerp(1, 0.78, flight));
        if (inChapter && flight === 1) {
          gift.visible = false;
          world.advanceArrival(giftPath.v3, (progress - 0.69) / 0.31);
        }
        if (progress === 1) finishDelivery(true);
      }
      draw(delta, time);
      if (!options.reducedMotion || delivery || cameraFlight) requestFrame();
      else previousTime = undefined;
    }

    function resize() {
      if (disposed || lost) return;
      const { clientWidth, clientHeight } = host;
      const width = Math.max(clientWidth, 1);
      const height = Math.max(clientHeight, 1);
      const pixelRatio = window.devicePixelRatio;
      camera.aspect = width / height;
      if (inChapter) {
        const horizontalFov = Math.atan(
          Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.aspect,
        );
        const minimumFit = 2.2 / Math.sin(Math.max(horizontalFov, 0.14));
        const distance = Math.max(7.4, minimumFit);
        const resizeRatio = distance / baseDistance;
        if (cameraFlight) {
          cameraFlight.start.radius *= resizeRatio;
          cameraFlight.end.radius *= resizeRatio;
        }
        baseDistance = distance;
        controls.minDistance = distance * 0.76;
        controls.maxDistance = distance * 1.66;
        camera.position
          .copy(
            cameraOffset
              .subVectors(camera.position, controls.target)
              .multiplyScalar(resizeRatio),
          )
          .add(controls.target);
        controls.update(0);
      }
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

    function handleControlStart() {
      if (!delivery && cameraFlight) {
        cameraFlight = undefined;
        syncControls();
      }
    }

    if (options.onBuildingSelect) {
      cleanups.push(
        installBuildingPicking(
          canvas,
          camera,
          scene,
          world.selectable,
          (id) => {
            if (!paused && !delivery && !lost && !disposed)
              options.onBuildingSelect?.(id);
          },
        ),
      );
    }

    canvas.addEventListener('webglcontextlost', handleContextLoss, {
      once: true,
    });
    document.addEventListener('visibilitychange', syncActivity);
    controls.addEventListener('change', requestFrame);
    controls.addEventListener('start', handleControlStart);
    cleanups.push(() => {
      canvas.removeEventListener('webglcontextlost', handleContextLoss);
      document.removeEventListener('visibilitychange', syncActivity);
      controls.removeEventListener('change', requestFrame);
      controls.removeEventListener('start', handleControlStart);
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
        autoOrbit = enabled;
        syncControls();
        requestFrame();
      },
      setPaused(next) {
        paused = next;
        syncControls();
        syncActivity();
      },
      focusOn,
      orbitBy(radians) {
        if (delivery || disposed || lost || paused) return;
        cameraFlight = undefined;
        syncControls();
        controls.rotateLeft(radians);
        requestFrame();
      },
      zoomBy(scale) {
        if (delivery || disposed || lost || paused) return;
        cameraFlight = undefined;
        syncControls();
        controls.dollyIn(scale);
        requestFrame();
      },
      setBuildingLit(id, lit) {
        world.setBuildingLit(id, lit);
        requestFrame();
      },
      deliverTo(id) {
        if (
          disposed ||
          lost ||
          paused ||
          !world.deliveryTarget(id, focusDestination)
        ) {
          return Promise.resolve(false);
        }
        finishDelivery(false);
        giftPath.v3.copy(focusDestination);
        giftPath.v2.copy(giftPath.v3);
        giftPath.v2.y += 0.55;
        if (inChapter) {
          focusOn(id);
          giftPath.v0.set(giftPath.v3.x * 0.34, 1.37, giftPath.v3.z * 0.34);
          giftPath.v1.set(giftPath.v3.x * 0.72, 1.58, giftPath.v3.z * 0.72);
        }
        gift.visible = true;
        gift.scale.setScalar(1);
        gift.rotation.set(0, 0, 0);
        if (options.reducedMotion) {
          if (inChapter) gift.visible = false;
          else gift.position.copy(giftPath.v3);
          requestFrame();
          return Promise.resolve(true);
        }
        gift.position.copy(giftPath.v0);
        return new Promise<boolean>((resolve) => {
          delivery = { elapsed: 0, resolve };
          syncControls();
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

function installBuildingPicking(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  scene: Scene,
  selectable: Mesh[],
  onSelect: (id: BuildingId) => void,
) {
  const raycaster = new Raycaster();
  const cursor = new Vector2();
  const fingers = new Set<number>();
  let tap: { id: number; x: number; y: number } | undefined;
  function trackStart(event: PointerEvent) {
    if (event.button !== 0) return;
    fingers.add(event.pointerId);
    tap =
      fingers.size === 1
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : undefined;
  }
  function trackMove(event: PointerEvent) {
    if (
      tap &&
      event.pointerId === tap.id &&
      Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8
    ) {
      tap = undefined;
    }
  }
  function trackEnd(event: PointerEvent) {
    fingers.delete(event.pointerId);
    if (!tap || event.pointerId !== tap.id) return;
    trackMove(event);
    const selected = tap && event.type === 'pointerup';
    tap = undefined;
    if (!selected) return;
    const bounds = canvas.getBoundingClientRect();
    cursor.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((event.clientY - bounds.top) / bounds.height) * 2,
    );
    if (Math.abs(cursor.x) > 1 || Math.abs(cursor.y) > 1) return;
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    raycaster.setFromCamera(cursor, camera);
    const hit = raycaster.intersectObjects(selectable, false)[0];
    if (hit) onSelect(hit.object.userData.buildingId as BuildingId);
  }
  function reset() {
    tap = undefined;
    fingers.clear();
  }

  canvas.addEventListener('pointerdown', trackStart);
  canvas.addEventListener('pointermove', trackMove);
  canvas.addEventListener('pointerup', trackEnd);
  canvas.addEventListener('pointercancel', trackEnd);
  canvas.addEventListener('lostpointercapture', trackEnd);
  window.addEventListener('blur', reset);
  return () => {
    canvas.removeEventListener('pointerdown', trackStart);
    canvas.removeEventListener('pointermove', trackMove);
    canvas.removeEventListener('pointerup', trackEnd);
    canvas.removeEventListener('pointercancel', trackEnd);
    canvas.removeEventListener('lostpointercapture', trackEnd);
    window.removeEventListener('blur', reset);
  };
}
