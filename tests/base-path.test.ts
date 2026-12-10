import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllEnvs());

describe('Vite deployment base', () => {
  it.each([
    [undefined, '/'],
    ['/', '/'],
    ['/gift-1217', '/gift-1217/'],
    ['/gift-1217/', '/gift-1217/'],
  ])('normalizes a host-supplied base path %s', async (base, expected) => {
    vi.stubEnv('VITE_BASE_PATH', base);
    vi.resetModules();
    const { default: config } = await import('../vite.config');
    expect(config).toMatchObject({ base: expected });
  });
});
