import { createCipheriv, randomBytes } from 'node:crypto';
import { publicAccount, readWorkspace, WorkspaceError } from './workspace-store.mjs';

export async function syncTeamDirectory() {
  const repo = process.env.TEAM_SYNC_REPOSITORY;
  const token = process.env.TEAM_SYNC_GITHUB_TOKEN;
  const keyHex = process.env.TEAM_SYNC_KEY;
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !token || !/^[0-9a-f]{64}$/i.test(keyHex ?? '')) {
    throw new WorkspaceError('Configure the private GitHub repository, token and encryption key on Netlify first.', 503);
  }
  const base = 'https://api.github.com/repos/' + repo;
  async function github(path, options = {}) {
    return fetch(base + path, {
      ...options, redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    });
  }
  const metadata = await github('');
  if (!metadata.ok || (await metadata.json()).private !== true) {
    throw new WorkspaceError('GitHub sync requires a private repository accessible to the configured token.', 409);
  }
  const path = '/contents/aishwary-team.encrypted.json';
  const existing = await github(path);
  if (!existing.ok && existing.status !== 404) throw new WorkspaceError('GitHub could not read the team file.', 502);
  const sha = existing.ok ? (await existing.json()).sha : undefined;
  if (existing.ok && !sha) throw new WorkspaceError('GitHub did not return a file to update.', 409);

  const { accounts } = await readWorkspace();
  const syncedAt = new Date().toISOString();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
  const plaintext = JSON.stringify({ syncedAt, accounts: accounts.map(publicAccount) });
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const document = {
    version: 1, algorithm: 'aes-256-gcm', iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64'),
  };
  const saved = await github(path, {
    method: 'PUT',
    body: JSON.stringify({
      message: 'Sync encrypted Aishwary Farms team directory',
      content: Buffer.from(JSON.stringify(document)).toString('base64'),
      sha,
    }),
  });
  if (saved.status === 409) throw new WorkspaceError('GitHub data changed during sync. Try again.', 409);
  if (!saved.ok) throw new WorkspaceError('GitHub could not save the team file. Check repository permissions.', 502);
  return { syncedAt, count: accounts.length };
}
