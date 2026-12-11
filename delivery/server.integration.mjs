import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { after, before, test } from 'node:test';
import { createDeliveryServer, derivePasswordHash } from './server.mjs';

const origin = 'https://delivery.example.test';
const password = 'synthetic-check-password';
const blob = Buffer.from('placeholder bytes for HTTP range tests');
let folder;
let tls;
let users;

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'gift-1217-gateway-'));
  const key = join(folder, 'tls-key.pem');
  const cert = join(folder, 'tls-cert.pem');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=delivery.example.test',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { stdio: 'ignore' },
  );
  tls = { key: await readFile(key), cert: await readFile(cert) };
  await mkdir(join(folder, 'site/assets'), { recursive: true });
  await writeFile(
    join(folder, 'site/index.html'),
    '<title>fixture index</title>',
  );
  await writeFile(
    join(folder, 'site/assets/avatar.png'),
    'approved-build-bytes',
  );
  await writeFile(join(folder, 'site/assets/source.mp4'), blob);
  await symlink(key, join(folder, 'site/assets/linked.png'));
  const passwordHash = await derivePasswordHash(password);
  users = { guest: { passwordHash, assetIds: ['fixture-01'] } };
});

after(async () => {
  if (folder) await rm(folder, { recursive: true, force: true });
});

async function fixture(t) {
  let time = 1_800_000_000_000;
  const fetches = [];
  const server = createDeliveryServer({
    origin,
    tls,
    staticRoot: join(folder, 'site'),
    users,
    objects: {
      'fixture-01': { key: 'qa/object.mp4' },
      'fixture-02': { key: 'qa/other.mp4' },
    },
    signingKey: Buffer.alloc(32, 8),
    signatureTtlSeconds: 3,
    sessionTtlSeconds: 120,
    now: () => time,
    store: {
      async get({ key, range, head }) {
        fetches.push({ key, range, head });
        const bytes = range ? blob.subarray(1, 5) : blob;
        return {
          status: range ? 206 : 200,
          contentType: 'video/mp4',
          contentLength: bytes.length,
          contentRange: range ? 'bytes 1-4/' + blob.length : undefined,
          acceptRanges: 'bytes',
          body: head ? undefined : Readable.from(bytes),
        };
      },
    },
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => server.close(done)));
  function send(url, { method = 'GET', cookie, headers, body } = {}) {
    const target = new URL(url, origin);
    return new Promise((done, fail) => {
      const outgoing = request(
        {
          port: server.address().port,
          hostname: '127.0.0.1',
          path: target.pathname + target.search,
          method,
          rejectUnauthorized: false,
          headers: {
            host: 'delivery.example.test',
            ...(cookie ? { cookie } : {}),
            ...(body ? { 'content-length': Buffer.byteLength(body) } : {}),
            ...headers,
          },
        },
        (response) => {
          const chunks = [];
          response.on('data', (chunk) => chunks.push(chunk));
          response.on('end', () =>
            done({
              status: response.statusCode,
              headers: response.headers,
              body: Buffer.concat(chunks),
            }),
          );
          response.on('error', fail);
        },
      );
      outgoing.on('error', fail);
      outgoing.end(body);
    });
  }
  async function login(supplied = password) {
    return send('/login', {
      method: 'POST',
      body: new URLSearchParams({
        username: 'guest',
        password: supplied,
      }).toString(),
      headers: { origin, 'content-type': 'application/x-www-form-urlencoded' },
    });
  }
  const issue = (assetId, cookie, source = origin) =>
    send('/api/blessings', {
      method: 'POST',
      cookie,
      body: JSON.stringify({ assetId }),
      headers: { origin: source, 'content-type': 'application/json' },
    });
  return {
    send,
    login,
    issue,
    fetches,
    advance: (milliseconds) => {
      time += milliseconds;
    },
  };
}

const cookieOf = ({ headers }) => headers['set-cookie'][0].split(';')[0];

test('login secures direct requests and logout revokes the session', async (t) => {
  const { send, login, issue } = await fixture(t);
  assert.equal((await send('/')).headers.location, '/login');
  assert.equal((await send('/assets/avatar.png')).status, 401);
  assert.equal((await send('/index.html')).status, 401);
  assert.equal((await issue('fixture-01')).status, 401);
  assert.match((await send('/login')).body.toString(), /账号.*密码/s);
  assert.equal((await login('invalid')).status, 401);
  const authenticated = await login();
  assert.equal(authenticated.status, 303);
  assert.match(
    authenticated.headers['set-cookie'][0],
    /^__Host-gift_session=.*; Path=\/; HttpOnly; Secure; SameSite=Lax/,
  );
  const cookie = cookieOf(authenticated);
  assert.match((await send('/', { cookie })).body.toString(), /fixture index/);
  assert.equal((await send('/assets/avatar.png', { cookie })).status, 200);
  assert.equal((await send('/assets/source.mp4', { cookie })).status, 404);
  assert.equal((await send('/assets/linked.png', { cookie })).status, 404);
  assert.equal(
    (
      await send('/assets/avatar.png', {
        cookie,
        headers: { host: 'wrong.example.test' },
      })
    ).status,
    421,
  );
  assert.equal(
    (await issue('fixture-01', cookie, 'https://different.example.test'))
      .status,
    403,
  );
  const signed = JSON.parse(
    (await issue('fixture-01', cookie)).body.toString(),
  ).url;
  const logout = await send('/logout', {
    method: 'POST',
    headers: { origin },
    cookie,
  });
  assert.equal(logout.status, 303);
  assert.equal((await send(signed, { cookie })).status, 401);
  assert.equal((await send('/assets/avatar.png', { cookie })).status, 401);
});

test('expiring media addresses depend on authorization and the issuing session', async (t) => {
  const { send, login, issue, advance, fetches } = await fixture(t);
  const cookie = cookieOf(await login());
  const another = cookieOf(await login());
  assert.equal((await issue('fixture-02', cookie)).status, 403);
  assert.equal((await issue('unknown', cookie)).status, 403);
  const issued = await issue('fixture-01', cookie);
  assert.equal(issued.headers['cache-control'], 'no-store');
  const signed = new URL(JSON.parse(issued.body.toString()).url);
  assert.equal(signed.origin, origin);
  assert.equal((await send(signed, { cookie: another })).status, 403);
  const edited = new URL(signed);
  edited.searchParams.set(
    'expires',
    String(Number(edited.searchParams.get('expires')) + 20),
  );
  assert.equal((await send(edited, { cookie })).status, 403);
  assert.equal(fetches.length, 0);
  assert.equal(
    (await send(signed, { cookie, headers: { range: 'bytes=1-4,9-12' } }))
      .status,
    416,
  );
  const allowed = await send(signed, {
    cookie,
    headers: { range: 'bytes=1-4' },
  });
  assert.equal(allowed.status, 206);
  assert.equal(allowed.headers['content-range'], 'bytes 1-4/' + blob.length);
  assert.deepEqual(allowed.body, blob.subarray(1, 5));
  assert.deepEqual(fetches[0], {
    key: 'qa/object.mp4',
    range: 'bytes=1-4',
    head: false,
  });
  advance(3000);
  assert.equal((await send(signed, { cookie })).status, 403);
  const replacement = new URL(
    JSON.parse((await issue('fixture-01', cookie)).body.toString()).url,
  );
  assert.notEqual(replacement.toString(), signed.toString());
  const head = await send(replacement, { cookie, method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers['content-length'], String(blob.length));
  assert.equal(head.body.length, 0);
  advance(120_000);
  assert.equal((await issue('fixture-01', cookie)).status, 401);
});

test('bounds password attempts and rejects callers before checking malformed JSON', async (t) => {
  const { send, login } = await fixture(t);
  assert.equal(
    (
      await send('/api/blessings', {
        method: 'POST',
        body: '{',
        headers: { origin },
      })
    ).status,
    401,
  );
  for (let attempt = 0; attempt < 6; attempt++)
    assert.equal((await login('invalid')).status, 401);
  assert.equal((await login('invalid')).status, 429);
});
