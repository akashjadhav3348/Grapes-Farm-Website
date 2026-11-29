import { createHash, createHmac, pbkdf2Sync, timingSafeEqual } from 'node:crypto';
import { familyRequest } from './family-store.mjs';
import { syncTeamDirectory } from './team-sync.mjs';
import {
  authenticateAccount, limitedJSON, publicAccount, publicInquiry, readWorkspace,
  saveAccount, setInquiryStatus, submitInquiry, WorkspaceError,
} from './workspace-store.mjs';

const base = '/api/admin';
export const config = { path: '/api/admin/:action' };
const clock = () => Math.floor(Date.now() / 1000);
const cookies = { refresh: 'af_refresh', access: 'af_access' };
const credential = {
  emailHash: '4c343b28a1b24bdadfe4f404d8d725186c4d069f0f6d08f1f653527767200255',
  passwordSalt: 'efc1e69cac96ad3a847eca51548cf19c',
  passwordHash: '04300afd41c90da1f7488199622367bbff68eb6803d7d047626ba52a81ea3fa9',
};

function reply(data, status = 200, headers = new Headers()) {
  headers.set('Cache-Control', 'no-store');
  return Response.json(data, { status, headers });
}

function setCookie(headers, name, value, age) {
  const secure = process.env.ADMIN_ORIGIN?.startsWith('https://') ? '; Secure' : '';
  headers.append('Set-Cookie', `${name}=${value}; Max-Age=${age}; Path=${base}; HttpOnly${secure}; SameSite=Lax`);
}

function readCookie(request, name) {
  return (request.headers.get('cookie') ?? '').split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

function sign(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}

function check(token, kind, secret) {
  if (!token || token.length > 4096 || !/^[\w-]+\.[\w-]+$/.test(token)) return null;
  const [body, signature] = token.split('.');
  const expected = createHmac('sha256', secret).update(body).digest();
  const supplied = Buffer.from(signature, 'base64url');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  try {
    const value = JSON.parse(Buffer.from(body, 'base64url').toString());
    return value.kind === kind && Number.isSafeInteger(value.exp) && value.exp > clock() ? value : null;
  } catch {
    return null;
  }
}

function issue(headers, kind, session, until, secret) {
  const age = until - clock();
  setCookie(headers, cookies[kind], sign({ kind, exp: until, ...session }, secret), age);
}

async function requestJSON(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Upstream request failed');
  return response.json();
}

async function activity() {
  const token = process.env.NETLIFY_API_TOKEN;
  const site = process.env.NETLIFY_SITE_ID || process.env.SITE_ID;
  if (!token || !site) return reply({ error: 'telemetry_setup' }, 503);
  const root = `https://api.netlify.com/api/v1/sites/${encodeURIComponent(site)}`;
  const options = { headers: { Authorization: `Bearer ${token}` } };
  const results = await Promise.allSettled([
    requestJSON(`${root}/deploys?per_page=10`, options),
    requestJSON(`${root}/builds?per_page=10`, options),
    requestJSON(`${root}/files`, options),
    requestJSON(root, options),
  ]);
  const [deploys, builds, files] = results.slice(0, 3).map((result) => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : null);
  const project = results[3].status === 'fulfilled' ? results[3].value : null;
  if (results.every((result) => result.status === 'rejected')) return reply({ error: 'telemetry_unavailable' }, 502);
  return reply({
    checkedAt: new Date().toISOString(),
    deploys: deploys?.map(({ id, state, created_at, context, branch, commit_ref }) => ({ id, state, created_at, context, branch, commit_ref })) ?? null,
    liveCommit: project?.published_deploy?.commit_ref ?? null,
    builds: builds?.map(({ id, done, error, created_at }) => ({ id, state: error ? 'error' : done ? 'ready' : 'running', created_at })) ?? null,
    files: files && { count: files.length, bytes: files.every((file) => Number.isFinite(file.size)) ? files.reduce((total, file) => total + file.size, 0) : null },
  });
}

function sameDigest(left, rightHex) {
  const right = Buffer.from(rightHex, 'hex');
  if (!Buffer.isBuffer(left) || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function validCredentials(email, password) {
  if (typeof email !== 'string' || typeof password !== 'string' || password.length > 256) return false;
  const emailDigest = createHash('sha256').update(email.trim().toLowerCase()).digest();
  const passwordDigest = pbkdf2Sync(password, Buffer.from(process.env.ADMIN_PASSWORD_SALT || credential.passwordSalt, 'hex'), 310000, 32, 'sha256');
  const emailMatch = sameDigest(emailDigest, process.env.ADMIN_EMAIL_HASH || credential.emailHash);
  const passwordMatch = sameDigest(passwordDigest, process.env.ADMIN_PASSWORD_HASH || credential.passwordHash);
  return emailMatch && passwordMatch;
}

function isOwnerEmail(email) {
  return sameDigest(createHash('sha256').update(email).digest(), process.env.ADMIN_EMAIL_HASH || credential.emailHash);
}

function session(account) {
  return account ? { sub: account.id, role: account.role, version: account.version } : { sub: 'owner', role: 'admin' };
}

function identity(account) {
  return account ? { id: account.id, name: account.name, role: account.role } : { id: 'owner', name: 'Administrator', role: 'admin' };
}

async function handler(request, context) {
  const url = new URL(request.url);
  const action = url.pathname.slice(base.length + 1);
  const secret = process.env.ADMIN_SESSION_SECRET;
  const origin = process.env.ADMIN_ORIGIN?.replace(/\/$/, '');
  if (!secret || secret.length < 43 || origin !== url.origin) {
    return reply({ error: 'auth_setup' }, 503);
  }
  const methods = {
    login: ['POST'],
    refresh: ['POST'],
    logout: ['POST'],
    activity: ['GET'],
    family: ['GET', 'POST', 'PATCH', 'DELETE'],
    accounts: ['GET', 'POST', 'PATCH'],
    'team-sync': ['POST'],
    inquiry: ['POST'],
    inquiries: ['GET', 'PATCH'],
  }[action];
  if (!methods) return reply({ error: 'not_found' }, 404);
  if (!methods.includes(request.method)) return reply({ error: 'method' }, 405);
  if (request.method !== 'GET' && request.headers.get('origin') !== origin) return reply({ error: 'origin' }, 403);

  if (action === 'inquiry') {
    await submitInquiry(await limitedJSON(request), context?.ip, secret);
    return reply({ ok: true }, 201);
  }

  if (action === 'login') {
    const { email, password } = await limitedJSON(request, 4096);
    const owner = validCredentials(email, password);
    const account = owner ? null : await authenticateAccount(email, password);
    if (!owner && !account) {
      return reply({ error: 'invalid_credentials' }, 401);
    }
    const headers = new Headers();
    const user = session(account);
    issue(headers, 'refresh', user, clock() + 8 * 3600, secret);
    issue(headers, 'access', user, clock() + 90, secret);
    return reply(identity(account), 200, headers);
  }

  if (action === 'logout') {
    const headers = new Headers();
    setCookie(headers, cookies.refresh, '', 0);
    setCookie(headers, cookies.access, '', 0);
    return reply({ ok: true }, 200, headers);
  }

  const kind = action === 'refresh' ? 'refresh' : 'access';
  const user = check(readCookie(request, cookies[kind]), kind, secret);
  if (!user) return reply({ error: 'unauthorized' }, 401);
  const owner = user.sub === 'owner' && user.role === 'admin';
  const account = owner ? null : (await readWorkspace()).accounts.find((entry) => entry.id === user.sub);
  if (!owner && (!account || account.status !== 'active' || account.version !== user.version || account.role !== user.role)) {
    return reply({ error: 'unauthorized' }, 401);
  }
  if (action === 'refresh') {
    const headers = new Headers();
    issue(headers, 'access', session(account), Math.min(user.exp, clock() + 90), secret);
    return reply(identity(account), 200, headers);
  }
  if (user.role !== 'admin' || (['accounts', 'team-sync'].includes(action) && !owner)) return reply({ error: 'forbidden' }, 403);
  if (action === 'team-sync') return reply(await syncTeamDirectory());
  if (action === 'family') return familyRequest(request, { ...user, sub: 'owner' });
  if (action === 'accounts') {
    if (request.method === 'GET') return reply({ accounts: (await readWorkspace()).accounts.map(publicAccount) });
    const body = await limitedJSON(request);
    if (request.method === 'PATCH' && typeof body.id !== 'string') throw new WorkspaceError('Account ID is required.');
    if (request.method === 'POST') delete body.id;
    return reply({ account: await saveAccount(body, isOwnerEmail) }, request.method === 'POST' ? 201 : 200);
  }
  if (action === 'inquiries') {
    if (request.method === 'GET') return reply({ inquiries: (await readWorkspace()).inquiries.map(publicInquiry) });
    const { id, status } = await limitedJSON(request);
    return reply({ inquiry: await setInquiryStatus(id, status) });
  }
  if (action === 'activity') return activity();
  return reply({ error: 'not_found' }, 404);
}

export default async function admin(request, context) {
  try {
    return await handler(request, context);
  } catch (error) {
    if (error instanceof WorkspaceError) return reply({ error: error.message }, error.status);
    console.error('Admin request failed:', error.code ?? error.name);
    return reply({ error: 'Workspace is temporarily unavailable.' }, 503);
  }
}
