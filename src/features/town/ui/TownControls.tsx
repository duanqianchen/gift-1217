import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';

type Axis = { x: number; y: number };
const still: Axis = { x: 0, y: 0 };
const keyAxis: Record<string, Axis> = {
  ArrowUp: { x: 0, y: -1 },
  KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 },
};

export function useTownInput(active: boolean, interact: () => void) {
  const keys = useRef(new Set<string>());
  const touch = useRef<Axis>(still);
  const inputRef = useRef<number | null>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const keyboardInteract = useEffectEvent(interact);

  const resetStick = useCallback(() => {
    touch.current = still;
    inputRef.current = null;
    knob.current?.style.removeProperty('transform');
  }, []);

  const reset = useCallback(() => {
    keys.current.clear();
    resetStick();
  }, [resetStick]);

  useEffect(() => {
    if (!active) {
      reset();
      return;
    }
    function press(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (keyAxis[event.code]) {
        event.preventDefault();
        keys.current.add(event.code);
      } else if (event.code === 'KeyE' && !event.repeat) {
        event.preventDefault();
        keyboardInteract();
      }
    }
    function release(event: KeyboardEvent) {
      keys.current.delete(event.code);
    }
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
      reset();
    };
  }, [active, reset]);

  const getAxis = useCallback(() => {
    let { x, y } = touch.current;
    for (const key of keys.current) {
      x += keyAxis[key].x;
      y += keyAxis[key].y;
    }
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length };
  }, []);

  function moveStick(event: ReactPointerEvent<HTMLDivElement>) {
    if (inputRef.current !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const radius = rect.width * 0.35;
    const dx = (event.clientX - rect.left - rect.width / 2) / radius;
    const dy = (event.clientY - rect.top - rect.height / 2) / radius;
    const distance = Math.hypot(dx, dy);
    const limit = Math.max(distance, 1);
    const x = dx / limit;
    const y = dy / limit;
    touch.current = distance < 0.17 ? still : { x, y };
    if (knob.current)
      knob.current.style.transform = `translate(${x * radius}px, ${y * radius}px)`;
  }

  function startStick(event: ReactPointerEvent<HTMLDivElement>) {
    if (!active || inputRef.current !== null || event.button > 0) return;
    event.preventDefault();
    inputRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    moveStick(event);
  }

  function stopStick(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerId === inputRef.current) resetStick();
  }

  return {
    getAxis,
    knob,
    stickHandlers: {
      onPointerDown: startStick,
      onPointerMove: moveStick,
      onPointerUp: stopStick,
      onPointerCancel: stopStick,
      onLostPointerCapture: stopStick,
    },
  };
}

export function TownControls({
  knobRef,
  stickHandlers,
  enabled,
  onInteract,
}: {
  knobRef: ReturnType<typeof useTownInput>['knob'];
  stickHandlers: ReturnType<typeof useTownInput>['stickHandlers'];
  enabled: boolean;
  onInteract: () => void;
}) {
  const touchTime = useRef(-Infinity);
  return (
    <div className="town-controls" aria-label="触屏控制">
      <div
        className="town-stick"
        role="img"
        aria-label="移动摇杆"
        data-testid="town-joystick"
        {...stickHandlers}
      >
        <span className="town-stick__directions" aria-hidden="true">
          ✢
        </span>
        <span className="town-stick__knob" ref={knobRef} aria-hidden="true" />
      </div>
      <button
        className="town-action"
        type="button"
        aria-label="互动"
        disabled={!enabled}
        onPointerDown={(event) => {
          if (event.pointerType !== 'touch' && event.pointerType !== 'pen')
            return;
          event.preventDefault();
          touchTime.current = performance.now();
          onInteract();
        }}
        onClick={(event) => {
          if (event.detail === 0 || performance.now() - touchTime.current > 650)
            onInteract();
        }}
      >
        <span aria-hidden="true">✦</span>互动
      </button>
    </div>
  );
}
