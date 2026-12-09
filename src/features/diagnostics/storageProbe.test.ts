import { expect, test } from 'vitest';
import { hasStorageProbe, runStorageProbe } from './storageProbe';

function storageFixture() {
  const entries = new Map([['outside-probe', 'keep']]);
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  };
}

test('writes a marker that a fresh page can read and preserves unrelated storage', () => {
  const storage = storageFixture();
  expect(hasStorageProbe(storage)).toBe(false);
  expect(runStorageProbe(storage)).toBe(true);
  expect(hasStorageProbe(storage)).toBe(true);
  expect(storage.getItem('outside-probe')).toBe('keep');
});

test('rejects a value that does not round-trip', () => {
  const storage = { ...storageFixture(), setItem: () => undefined };
  expect(runStorageProbe(storage)).toBe(false);
  expect(hasStorageProbe(storage)).toBe(false);
});
