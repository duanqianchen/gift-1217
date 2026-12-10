import { describe, expect, it } from 'vitest';
import { bufferedAhead, checkpointPosition } from './playbackMetrics';

describe('media quality playback measurements', () => {
  it('reports buffered time only in the range containing the playhead', () => {
    const ranges = [
      [0, 1],
      [4, 6],
    ];
    const buffered = {
      length: ranges.length,
      start: (index: number) => ranges[index][0],
      end: (index: number) => ranges[index][1],
    };
    expect(bufferedAhead(buffered, 4.5)).toBe(1.5);
    expect(bufferedAhead(buffered, 3)).toBe(0);
  });

  it('accepts a finite persisted point up to the end of the sample', () => {
    expect(checkpointPosition('2.7', 8)).toBe(2.7);
    expect(checkpointPosition('7.99', 8)).toBe(7.99);
  });

  it.each([null, 'NaN', 'Infinity', '-4', '0.9', '8', '20'])(
    'rejects an unusable checkpoint %s',
    (raw) => {
      expect(checkpointPosition(raw, 8)).toBeNull();
    },
  );
});
