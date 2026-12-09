const key = 'gift-1217:phase-1:storage';

type ProbeStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function hasStorageProbe(storage: ProbeStorage): boolean {
  return /^ok:\d+$/.test(storage.getItem(key) ?? '');
}

export function runStorageProbe(storage: ProbeStorage): boolean {
  const marker = `ok:${Date.now()}`;
  storage.setItem(key, marker);
  return storage.getItem(key) === marker;
}
