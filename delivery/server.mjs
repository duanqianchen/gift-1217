import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { createReadStream, realpathSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:https';
import { extname, join, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const assetIdPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
const userPattern = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
const bodyLimit = 4096;
const sessionCookie = '__Host-gift_session';
const failureWindow = 60_000;
const fileTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const framing =
  '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>第1217号礼物 · 受控交付</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at top,#283653,#0d1426 68%);color:#f5ead0;font:16px system-ui,sans-serif}main{max-width:420px;width:100%;padding:clamp(20px,6vw,38px);border:1px solid #8d7153;border-radius:16px;background:#172438;box-shadow:0 18px 54px #080d18}h1{margin:0 0 10px;font-family:serif;font-size:2rem}p{color:#d4d9e1;margin:0 0 20px}label{display:grid;gap:5px;margin-bottom:15px}input,button{font:inherit;min-height:44px;border-radius:7px}input{padding:8px 11px;background:#101c2c;color:#fff;border:1px solid #7a8a9c;width:100%}button{padding:8px 14px;background:#f3cd8e;color:#192235;border:0;width:100%}a{color:#f3cd8e}input:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid #f3cd8e;outline-offset:3px}</style>';
const loginForm =
  '<form method="post" action="/login"><label>账号<input name="username" autocomplete="username" required maxlength="64"></label><label>密码<input type="password" name="password" autocomplete="current-password" required maxlength="256"></label><button type="submit">登录</button></form>';

function html(response, status, body) {
  response.setHeader('Content-Type', fileTypes['.html']);
  response.writeHead(status);
  response.end(framing + '<main>' + body + '</main></html>');
}

function loginPage(response, status = 200, message = '') {
  html(
    response,
    status,
    '<h1>第1217号礼物</h1><p>请使用获授权的账号进入。</p>' +
      (message ? '<p role="alert">' + message + '</p>' : '') +
      loginForm,
  );
}

function json(response, status, body) {
  response.setHeader('Content-Type', fileTypes['.json']);
  response.writeHead(status);
  response.end(JSON.stringify(body));
}

function redirect(response, destination) {
  response.writeHead(303, { Location: destination });
  response.end();
}

function passwordAllowed(password) {
  return (
    typeof password === 'string' &&
    Buffer.byteLength(password) > 0 &&
    Buffer.byteLength(password) <= 256
  );
}

export async function derivePasswordHash(password) {
  if (!passwordAllowed(password)) throw new Error('Invalid password length.');
  const salt = randomBytes(24);
  const hash = await derive(password, salt, 64);
  return [
    'scrypt',
    salt.toString('base64url'),
    hash.toString('base64url'),
  ].join('$');
}

function passwordParts(encoded) {
  const match =
    typeof encoded === 'string' &&
    encoded.match(/^scrypt\$([\w-]+)\$([\w-]+)$/);
  if (!match) return;
  const salt = Buffer.from(match[1], 'base64url');
  const hash = Buffer.from(match[2], 'base64url');
  if (salt.length >= 16 && salt.length <= 64 && hash.length === 64)
    return { salt, hash };
}

function cookieToken(request) {
  return request.headers.cookie
    ?.split(';')
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith(sessionCookie + '='))
    ?.slice(sessionCookie.length + 1);
}

function setSessionCookie(response, value, age) {
  response.setHeader(
    'Set-Cookie',
    sessionCookie +
      '=' +
      value +
      '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' +
      age,
  );
}

async function readBody(request, type) {
  if (request.headers['content-type']?.split(';')[0].trim() !== type) return;
  if (Number(request.headers['content-length']) > bodyLimit) return;
  let size = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > bodyLimit) return;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function authorizedUsers(users, objects) {
  const whitelist = new Map();
  for (const [id, user] of Object.entries(users ?? {})) {
    const authentication = passwordParts(user.passwordHash);
    if (
      !userPattern.test(id) ||
      !authentication ||
      !Array.isArray(user.assetIds) ||
      user.assetIds.some((key) => !Object.hasOwn(objects, key))
    ) {
      throw new Error('Invalid delivery account configuration.');
    }
    whitelist.set(id, { authentication, assetIds: new Set(user.assetIds) });
  }
  if (!whitelist.size)
    throw new Error('Configure at least one delivery account.');
  return whitelist;
}

export function createDeliveryServer({
  origin,
  tls,
  staticRoot,
  users,
  objects,
  signingKey,
  store,
  sessionTtlSeconds = 28_800,
  signatureTtlSeconds = 120,
  now = Date.now,
}) {
  const originUrl = new URL(origin);
  if (
    originUrl.protocol !== 'https:' ||
    originUrl.href !== originUrl.origin + '/'
  ) {
    throw new Error('The delivery origin must be an HTTPS origin.');
  }
  if (!Buffer.isBuffer(signingKey) || signingKey.length < 32) {
    throw new Error('The signing key needs at least 32 random bytes.');
  }
  if (
    ![sessionTtlSeconds, signatureTtlSeconds].every(
      (value) => Number.isSafeInteger(value) && value > 0,
    )
  ) {
    throw new Error(
      'Session and signature lifetimes must be positive integers.',
    );
  }
  for (const [id, object] of Object.entries(objects ?? {})) {
    if (
      !assetIdPattern.test(id) ||
      typeof object?.key !== 'string' ||
      !object.key ||
      object.key.startsWith('/')
    ) {
      throw new Error('Invalid private object configuration.');
    }
  }
  const accounts = authorizedUsers(users, objects);
  const root = realpathSync(staticRoot);
  const sessions = new Map();
  const attempts = new Map();
  const unknownUser = { salt: randomBytes(24), hash: randomBytes(64) };
  let hashing = 0;

  function sessionFor(request) {
    const token = cookieToken(request);
    const session = sessions.get(token);
    if (!session || session.expires <= now()) {
      if (session) sessions.delete(token);
      return;
    }
    return session;
  }

  function sign(session, id, expires) {
    return createHmac('sha256', signingKey)
      .update(
        JSON.stringify(['gift-1217-media-v1', session.token, id, expires]),
      )
      .digest('base64url');
  }

  function permitted(session, id) {
    return (
      assetIdPattern.test(id) &&
      Object.hasOwn(objects, id) &&
      accounts.get(session.user)?.assetIds.has(id)
    );
  }

  async function login(request, response) {
    const address = request.socket.remoteAddress;
    for (const [key, attempt] of attempts) {
      if (attempt.until <= now()) attempts.delete(key);
    }
    const previous = attempts.get(address);
    if (
      hashing >= 4 ||
      (previous?.count ?? 0) >= 6 ||
      (!previous && attempts.size >= 4096)
    ) {
      response.setHeader('Retry-After', '60');
      loginPage(response, 429, '尝试次数较多，请稍后再试。');
      return;
    }
    const source = await readBody(request, 'application/x-www-form-urlencoded');
    if (source === undefined) {
      loginPage(response, 400, '登录信息格式不正确。');
      return;
    }
    const form = new URLSearchParams(source);
    const username = form.get('username');
    const password = form.get('password');
    if (!userPattern.test(username ?? '') || !passwordAllowed(password)) {
      loginPage(response, 401, '账号或密码不正确。');
      return;
    }
    // Recheck after reading the body so overlapping attempts share the same budget.
    const attempt = attempts.get(address) ?? {
      count: 0,
      until: now() + failureWindow,
    };
    if (
      hashing >= 4 ||
      attempt.count >= 6 ||
      (!attempts.has(address) && attempts.size >= 4096)
    ) {
      response.setHeader('Retry-After', '60');
      loginPage(response, 429, '尝试次数较多，请稍后再试。');
      return;
    }
    attempt.count++;
    attempts.set(address, attempt);
    const account = accounts.get(username);
    const auth = account?.authentication ?? unknownUser;
    let valid;
    hashing++;
    try {
      valid =
        timingSafeEqual(await derive(password, auth.salt, 64), auth.hash) &&
        Boolean(account);
    } finally {
      hashing--;
    }
    if (!valid) {
      loginPage(response, 401, '账号或密码不正确。');
      return;
    }
    attempts.delete(address);
    for (const [token, session] of sessions) {
      if (session.expires <= now()) sessions.delete(token);
    }
    sessions.delete(cookieToken(request));
    if (sessions.size >= 1024) {
      loginPage(response, 503, '服务暂时繁忙，请稍后再试。');
      return;
    }
    const token = randomBytes(32).toString('base64url');
    sessions.set(token, {
      token,
      user: username,
      expires: now() + sessionTtlSeconds * 1000,
    });
    setSessionCookie(response, token, sessionTtlSeconds);
    redirect(response, '/');
  }

  async function bless(request, response, session) {
    const source = await readBody(request, 'application/json');
    let id;
    try {
      id = JSON.parse(source).assetId;
    } catch {
      json(response, 400, { error: 'invalid_request' });
      return;
    }
    if (typeof id !== 'string' || !permitted(session, id)) {
      json(response, 403, { error: 'asset_forbidden' });
      return;
    }
    const expires = Math.min(
      Math.floor(now() / 1000) + signatureTtlSeconds,
      Math.ceil(session.expires / 1000),
    );
    const address = new URL('/media/' + id, originUrl.origin);
    address.searchParams.set('expires', String(expires));
    address.searchParams.set('signature', sign(session, id, expires));
    json(response, 200, { url: address.href });
  }

  async function media(request, response, target, session) {
    response.setHeader('Referrer-Policy', 'no-referrer');
    const id = target.pathname.slice('/media/'.length);
    const expiry = target.searchParams.get('expires');
    const signature = target.searchParams.get('signature') ?? '';
    const expires = Number(expiry);
    if (
      !permitted(session, id) ||
      !/^\d+$/.test(expiry ?? '') ||
      !Number.isSafeInteger(expires) ||
      expires <= Math.floor(now() / 1000) ||
      !/^[\w-]{43}$/.test(signature) ||
      !timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(sign(session, id, expires)),
      )
    ) {
      json(response, 403, { error: 'grant_forbidden_or_expired' });
      return;
    }
    const head = request.method === 'HEAD';
    const range = !head ? request.headers.range : undefined;
    if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) {
      json(response, 416, { error: 'invalid_range' });
      return;
    }
    const abort = new AbortController();
    response.once('close', () => {
      if (!response.writableFinished) abort.abort();
    });
    let object;
    try {
      object = await store.get({
        key: objects[id].key,
        range,
        head,
        signal: abort.signal,
      });
    } catch (error) {
      if (response.destroyed) return;
      const status = [404, 416].includes(error?.status) ? error.status : 502;
      if (status === 416 && error.contentRange)
        response.setHeader('Content-Range', error.contentRange);
      json(response, status, { error: 'object_unavailable' });
      return;
    }
    if (response.destroyed) {
      object.body?.destroy();
      return;
    }
    response.setHeader('Content-Type', object.contentType);
    response.setHeader('Content-Length', object.contentLength);
    response.setHeader('Accept-Ranges', object.acceptRanges);
    if (object.contentRange)
      response.setHeader('Content-Range', object.contentRange);
    response.writeHead(object.status);
    if (head) response.end();
    else await pipeline(object.body, response);
  }

  async function serveStatic(request, response, pathname) {
    const relative =
      pathname === '/' || pathname === '/index.html'
        ? 'index.html'
        : /^\/assets\/(?:[a-z0-9_.-]+\/)*[a-z0-9_.-]+$/i.test(pathname)
          ? pathname.slice(1)
          : undefined;
    const type = relative && fileTypes[extname(relative)];
    if (!type) return json(response, 404, { error: 'not_found' });

    let file;
    let metadata;
    try {
      file = await realpath(join(root, relative));
      if (!file.startsWith(root + sep)) throw new Error('outside build');
      metadata = await stat(file);
      if (!metadata.isFile()) throw new Error('not a file');
    } catch {
      return json(response, 404, { error: 'not_found' });
    }
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': metadata.size,
    });
    if (request.method === 'HEAD') response.end();
    else await pipeline(createReadStream(file), response);
  }

  async function handle(request, response) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'same-origin');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    if (request.headers.host?.toLowerCase() !== originUrl.host) {
      json(response, 421, { error: 'wrong_origin' });
      return;
    }
    const target = new URL(request.url, originUrl.origin);
    if (target.origin !== originUrl.origin || !request.url.startsWith('/')) {
      json(response, 400, { error: 'invalid_request' });
      return;
    }
    const path = target.pathname;
    const method = request.method;
    const session = sessionFor(request);
    if (method === 'POST' && request.headers.origin !== originUrl.origin) {
      json(response, 403, { error: 'origin_forbidden' });
      return;
    }
    if (path === '/login') {
      if (method === 'GET')
        return session ? redirect(response, '/') : loginPage(response);
      if (method === 'POST') return login(request, response);
    }
    if (path === '/logout' && method === 'POST') {
      sessions.delete(cookieToken(request));
      setSessionCookie(response, '', 0);
      return redirect(response, '/login');
    }
    if (!session) {
      if (path === '/' && method === 'GET') return redirect(response, '/login');
      return json(response, 401, { error: 'session_required' });
    }
    if (path === '/logout' && method === 'GET') {
      return html(
        response,
        200,
        '<h1>退出交付站</h1><p><a href="/">返回游戏</a></p><form method="post" action="/logout"><button type="submit">退出登录</button></form>',
      );
    }
    if (path === '/api/blessings' && method === 'POST')
      return bless(request, response, session);
    if (method === 'GET' || method === 'HEAD') {
      return path.startsWith('/media/')
        ? media(request, response, target, session)
        : serveStatic(request, response, path);
    }
    return json(response, 405, { error: 'method_not_allowed' });
  }

  return createServer(
    { ...tls, requestTimeout: 15_000, headersTimeout: 10_000 },
    (request, response) => {
      void handle(request, response).catch(() => {
        if (response.destroyed) return;
        if (response.headersSent) response.destroy();
        else json(response, 500, { error: 'request_failed' });
      });
    },
  );
}
