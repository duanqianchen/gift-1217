import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { derivePasswordHash } from './server.mjs';
import { jsonFile, protectedPath, repoRoot } from './runtime.mjs';

const argument = process.argv[2];
if (!argument)
  throw new Error(
    'Usage: node delivery/init-local.mjs /absolute/new-runtime-directory',
  );
const directory = protectedPath(resolve(argument), { mayNotExist: true });
const port = Number(process.argv[3] ?? '4448');
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('Choose an unprivileged local port.');
}
await mkdir(directory, { mode: 0o700 });
if (dirname(directory) === directory) throw new Error('Choose a subdirectory.');
const path = (name) => join(directory, name);
function writeJson(name, value) {
  return writeFile(path(name), JSON.stringify(value, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
}

const rewards = jsonFile(
  join(repoRoot, 'src/features/town/content/items.json'),
);
const catalog = rewards.map(({ videoId }, index) => ({
  videoId,
  access: 'private',
  assetId: 'fixture-' + String(index + 1).padStart(2, '0'),
}));
const objects = Object.fromEntries(
  catalog.map(({ assetId }) => [
    assetId,
    { key: 'placeholders/quality-avc.mp4' },
  ]),
);
const login = {
  username: 'demo-guest',
  password: randomBytes(24).toString('base64url'),
};
await writeJson('smoke-account.json', login);
await writeJson('users.json', {
  [login.username]: {
    passwordHash: await derivePasswordHash(login.password),
    assetIds: ['fixture-01'],
  },
});
await writeJson('objects.json', objects);
await writeJson('media-catalog.json', catalog);
await writeFile(path('media-signing.key'), randomBytes(48), {
  flag: 'wx',
  mode: 0o600,
});
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '2',
    '-subj',
    '/CN=127.0.0.1',
    '-addext',
    'subjectAltName=IP:127.0.0.1,DNS:localhost',
    '-keyout',
    path('tls-key.pem'),
    '-out',
    path('tls-cert.pem'),
  ],
  { stdio: 'ignore' },
);
await chmod(path('tls-key.pem'), 0o600);
await writeJson('runtime.json', {
  origin: 'https://127.0.0.1:' + port,
  artifactDirectory: path('game'),
  tlsCertificate: path('tls-cert.pem'),
  tlsPrivateKey: path('tls-key.pem'),
  usersFile: path('users.json'),
  objectsFile: path('objects.json'),
  signingKeyFile: path('media-signing.key'),
  mediaCatalogFile: path('media-catalog.json'),
  sessionTtlSeconds: 3600,
  signatureTtlSeconds: 6,
});
console.log('Created loopback test configuration and account files.');
