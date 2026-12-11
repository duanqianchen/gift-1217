import { readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = realpathSync(
  fileURLToPath(new URL('../', import.meta.url)),
);

function inRepository(path) {
  return path === repoRoot || path.startsWith(repoRoot + sep);
}

export function protectedPath(path, { mayNotExist = false } = {}) {
  if (
    typeof path !== 'string' ||
    !isAbsolute(path) ||
    inRepository(resolve(path))
  ) {
    throw new Error('Use absolute delivery paths outside the public worktree.');
  }
  const physical = mayNotExist
    ? resolve(realpathSync(dirname(path)), path.split(sep).at(-1))
    : realpathSync(path);
  if (inRepository(physical))
    throw new Error('Delivery paths cannot resolve into the public worktree.');
  return physical;
}

export function jsonFile(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function loadRuntime(path, { building = false } = {}) {
  const file = protectedPath(resolve(path));
  const config = jsonFile(file);
  const url = new URL(config.origin);
  if (url.protocol !== 'https:' || url.href !== url.origin + '/') {
    throw new Error(
      'Set an absolute HTTPS origin without a path or credentials.',
    );
  }
  const port = config.port ?? (Number(url.port) || 443);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('The delivery port must be an integer from 1 to 65535.');
  }
  return {
    ...config,
    origin: url.origin,
    bindAddress: config.bindAddress ?? '127.0.0.1',
    port,
    artifactDirectory: protectedPath(config.artifactDirectory, {
      mayNotExist: building,
    }),
  };
}
