import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { protectedPath } from './runtime.mjs';

const argument = process.argv[2];
if (!argument)
  throw new Error(
    'Usage: node delivery/init-local-store.mjs /absolute/new-store-directory',
  );
const folder = protectedPath(resolve(argument), { mayNotExist: true });
const port = Number(process.argv[3] ?? '8333');
if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error('Choose an unprivileged local S3 port.');
}
const bucket = 'gift-1217-phase6-placeholder';

function credential() {
  return {
    accessKey: randomBytes(12).toString('hex'),
    secretKey: randomBytes(32).toString('hex'),
  };
}

function environment({ accessKey, secretKey }) {
  return [
    'DELIVERY_S3_ENDPOINT=http://127.0.0.1:' + port,
    'DELIVERY_S3_BUCKET=' + bucket,
    'DELIVERY_S3_REGION=us-east-1',
    'DELIVERY_S3_FORCE_PATH_STYLE=true',
    'AWS_ACCESS_KEY_ID=' + accessKey,
    'AWS_SECRET_ACCESS_KEY=' + secretKey,
    '',
  ].join('\n');
}

const seeder = credential();
const reader = credential();
const s3 = {
  identities: [
    {
      name: 'local-seeder',
      credentials: [seeder],
      actions: ['Admin', 'Read', 'Write', 'List'],
    },
    {
      name: 'local-gateway',
      credentials: [reader],
      actions: ['Read:' + bucket],
    },
  ],
};
const file = (name, body) =>
  writeFile(join(folder, name), body, {
    flag: 'wx',
    mode: 0o600,
  });

await mkdir(folder, { mode: 0o700 });
await mkdir(join(folder, 'data'), { mode: 0o700 });
await file('s3.json', JSON.stringify(s3, null, 2) + '\n');
await file('store-admin.env', environment(seeder));
await file('store.env', environment(reader));
console.log(
  'Created loopback S3 configuration and separate writer and reader credentials.',
);
