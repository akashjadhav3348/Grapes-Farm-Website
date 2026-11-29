import assert from 'node:assert/strict';
import { createDecipheriv, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { saveAccount, submitInquiry } from '../netlify/functions/workspace-store.mjs';
import { syncTeamDirectory } from '../netlify/functions/team-sync.mjs';

test('GitHub team sync checks repository privacy and exports encrypted metadata only', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'aishwary-github-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const key = randomBytes(32);
  process.env.FAMILY_DATA_FILE = join(directory, 'fixture');
  process.env.TEAM_SYNC_KEY = key.toString('hex');
  process.env.TEAM_SYNC_REPOSITORY = 'test/private';
  process.env.TEAM_SYNC_GITHUB_TOKEN = 'fake-test-token';
  await saveAccount({ name: 'Teammate', email: 'team@example.com', mobile: '9876543210', role: 'user', status: 'active', password: 'test-only-passphrase' }, () => false);
  await submitInquiry({ name: 'Visitor', email: 'visitor@example.com', mobile: '9876543210', subject: 'Visit', location: 'Kumbhari', message: 'When can we visit?' }, 'test-ip', 'test-secret');

  let isPrivate = false;
  let document;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('test/private')) return Response.json({ private: isPrivate });
    assert.match(url, /\/contents\/aishwary-team\.encrypted\.json$/);
    if (!options.method) return Response.json({ sha: 'old-sha' });
    assert.equal(options.method, 'PUT');
    const body = JSON.parse(options.body);
    assert.equal(body.sha, 'old-sha');
    document = JSON.parse(Buffer.from(body.content, 'base64').toString());
    return Response.json({}, { status: 200 });
  });
  await assert.rejects(syncTeamDirectory(), /private repository/);
  assert.equal(document, undefined);
  isPrivate = true;
  assert.equal((await syncTeamDirectory()).count, 1);
  const decipher = createDecipheriv(document.algorithm, key, Buffer.from(document.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(document.tag, 'base64'));
  const payload = Buffer.concat([decipher.update(Buffer.from(document.ciphertext, 'base64')), decipher.final()]).toString();
  assert.match(payload, /team@example.com/);
  assert.doesNotMatch(payload, /visitor@example.com|test-only-passphrase|"hash"|"salt"/);
});
