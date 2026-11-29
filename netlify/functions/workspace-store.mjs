import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const blank = () => ({ accounts: [], inquiries: [] });
const filePath = () => process.env.FAMILY_DATA_FILE
  ? process.env.FAMILY_DATA_FILE + '.workspace.json'
  : join(process.cwd(), '.netlify', 'family-workspace.json');
let queue = Promise.resolve();

function cloud() {
  if (process.env.CONTEXT === 'dev' || process.env.NETLIFY_DEV === 'true') return false;
  return Boolean(process.env.CONTEXT || process.env.NETLIFY === 'true' || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NODE_ENV === 'production');
}

async function store() {
  const { getStore } = await import('@netlify/blobs');
  return getStore('aishwary-workspace-v1');
}

async function localRead() {
  try {
    return JSON.parse(await readFile(filePath(), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return blank();
    throw error;
  }
}

export async function readWorkspace() {
  return cloud() ? await (await store()).get('records', { type: 'json', consistency: 'strong' }) ?? blank() : localRead();
}

async function updateWorkspace(update) {
  if (cloud()) {
    const blobs = await store();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const current = await blobs.getWithMetadata('records', { type: 'json', consistency: 'strong' });
      const data = current?.data ?? blank();
      const result = update(data);
      const saved = await blobs.setJSON('records', data, current ? { onlyIfMatch: current.etag } : { onlyIfNew: true });
      if (saved.modified) return result;
    }
    throw new WorkspaceError('Another change was saved. Try again.', 409);
  }
  const operation = queue.then(async () => {
    const data = await localRead();
    const result = update(data);
    const file = filePath();
    await mkdir(dirname(file), { recursive: true });
    const temp = file + '.' + randomUUID() + '.tmp';
    await writeFile(temp, JSON.stringify(data), { flag: 'wx' });
    await rename(temp, file);
    return result;
  });
  queue = operation.catch(() => {});
  return operation;
}

export class WorkspaceError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function limitedJSON(request, limit = 10000) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new WorkspaceError('Send JSON data.', 415);
  const reader = request.body?.getReader();
  if (!reader) throw new WorkspaceError('Request body is missing.');
  const pieces = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > limit) {
      await reader.cancel();
      throw new WorkspaceError('Request is too large.', 413);
    }
    pieces.push(value);
  }
  try {
    const body = JSON.parse(Buffer.concat(pieces).toString('utf8'));
    if (!body || Array.isArray(body) || typeof body !== 'object') throw new Error();
    return body;
  } catch {
    throw new WorkspaceError('Invalid form data.');
  }
}

function field(body, key, label, max, required = true) {
  const value = typeof body[key] === 'string' ? body[key].trim() : '';
  if ((required && !value) || value.length > max) throw new WorkspaceError(label + ' is required and must use at most ' + max + ' characters.');
  return value;
}

function contact(body, requireMobile) {
  const name = field(body, 'name', 'Full name', 120);
  const email = field(body, 'email', 'Email', 254).toLowerCase();
  const mobile = field(body, 'mobile', 'Mobile number', 24, requireMobile);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new WorkspaceError('Enter a valid email address.');
  if (mobile && (!/^\+?[0-9 ()-]+$/.test(mobile) || !/^\d{7,15}$/.test(mobile.replace(/\D/g, '')))) {
    throw new WorkspaceError('Enter a valid mobile number.');
  }
  return { name, email, mobile };
}

export function publicAccount(account) {
  const { id, name, email, mobile, role, status, createdAt } = account;
  return { id, name, email, mobile, role, status, createdAt };
}

export async function saveAccount(body, isOwnerEmail) {
  const { name, email, mobile } = contact(body, false);
  const { id, role, status, password = '' } = body;
  if (!['user', 'admin'].includes(role) || !['active', 'inactive'].includes(status)) throw new WorkspaceError('Choose a valid account role and status.');
  if (isOwnerEmail(email)) throw new WorkspaceError('The owner email is already in use.', 409);
  if (typeof password !== 'string' || ((!id || password) && (password.length < 12 || password.length > 128))) {
    throw new WorkspaceError('Enter a password between 12 and 128 characters.');
  }
  const salt = password ? randomBytes(16).toString('hex') : '';
  const hash = password ? scryptSync(password, salt, 64).toString('hex') : '';
  return updateWorkspace((data) => {
    const prior = data.accounts.find((account) => account.id === id);
    if (id && !prior) throw new WorkspaceError('Account not found.', 404);
    if (data.accounts.some((account) => account.email === email && account.id !== id)) throw new WorkspaceError('This email already belongs to an account.', 409);
    if (!prior && data.accounts.length >= 250) throw new WorkspaceError('The account limit has been reached.', 409);
    const credentialsChanged = !prior || password || email !== prior.email || status !== prior.status || role !== prior.role;
    const account = {
      id: prior?.id ?? randomUUID(), name, email, mobile, role, status,
      createdAt: prior?.createdAt ?? new Date().toISOString(),
      version: credentialsChanged ? randomUUID() : prior.version,
      salt: salt || prior.salt, hash: hash || prior.hash,
    };
    data.accounts = prior ? data.accounts.map((entry) => entry.id === id ? account : entry) : [...data.accounts, account];
    return publicAccount(account);
  });
}

export async function authenticateAccount(email, password) {
  if (typeof email !== 'string' || typeof password !== 'string' || password.length > 256) return null;
  const { accounts } = await readWorkspace();
  const account = accounts.find((entry) => entry.email === email.trim().toLowerCase());
  const digest = scryptSync(password, account?.salt ?? 'unregistered-account', 64);
  const expected = Buffer.from(account?.hash ?? '00'.repeat(64), 'hex');
  return timingSafeEqual(digest, expected) && account?.status === 'active' ? account : null;
}

export async function submitInquiry(body, ip, secret) {
  if (body.website) return;
  const details = contact(body, true);
  const subject = field(body, 'subject', 'Subject', 150);
  const location = field(body, 'location', 'Location', 160);
  const message = field(body, 'message', 'Message', 2000);
  const now = Date.now();
  const sender = createHmac('sha256', secret).update(ip || 'unknown').digest('hex');
  await updateWorkspace((data) => {
    const recent = data.inquiries.filter((record) => now - Date.parse(record.createdAt) < 3600000);
    if (recent.filter((record) => record.sender === sender).length >= 6) throw new WorkspaceError('Too many inquiries. Please try again later.', 429);
    if (data.inquiries.length >= 2000) throw new WorkspaceError('The inbox is full. Please contact the farm by phone.', 503);
    data.inquiries.unshift({ ...details, subject, location, message, sender, id: randomUUID(), status: 'new', createdAt: new Date(now).toISOString() });
  });
}

export function publicInquiry({ sender, ...inquiry }) {
  return inquiry;
}

export async function setInquiryStatus(id, status) {
  if (!['new', 'read', 'archived'].includes(status)) throw new WorkspaceError('Choose a valid inquiry status.');
  return updateWorkspace((data) => {
    const record = data.inquiries.find((entry) => entry.id === id);
    if (!record) throw new WorkspaceError('Inquiry not found.', 404);
    record.status = status;
    return publicInquiry(record);
  });
}
