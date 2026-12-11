import { useEffect, useRef } from 'react';

type Sound = 'step' | 'npc' | 'reward' | 'bell' | 'unlock';
const notes: Record<Sound, readonly number[]> = {
  step: [165],
  npc: [392, 523],
  reward: [523, 659, 784],
  bell: [392, 523, 659, 784],
  unlock: [523, 784, 1047],
};

export function useTownAudio() {
  const contextRef = useRef<AudioContext | null>(null);
  useEffect(
    () => () => {
      const context = contextRef.current;
      contextRef.current = null;
      if (context && context.state !== 'closed')
        void context.close().catch(() => undefined);
    },
    [],
  );

  function activate(enabled: boolean) {
    if (!enabled) return;
    try {
      const Engine =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Engine) return;
      const context = (contextRef.current ??= new Engine());
      if (context.state !== 'running')
        void context.resume().catch(() => undefined);
    } catch {
      // The game remains playable when a browser denies Web Audio.
    }
  }

  function play(sound: Sound, enabled: boolean) {
    const context = contextRef.current;
    if (!enabled || !context || context.state !== 'running') return;
    notes[sound].forEach((pitch, index) => {
      const start = context.currentTime + index * 0.105;
      const length = sound === 'step' ? 0.04 : 0.29;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = sound === 'step' ? 'triangle' : 'sine';
      oscillator.frequency.value = pitch;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(
        sound === 'step' ? 0.035 : 0.16,
        start + 0.012,
      );
      gain.gain.exponentialRampToValueAtTime(0.001, start + length);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
      oscillator.start(start);
      oscillator.stop(start + length);
    });
  }

  return { activate, play };
}
