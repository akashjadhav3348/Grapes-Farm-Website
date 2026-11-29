import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupPlan } from '../netlify/functions/media-cleanup.mjs';
import { initialContent, parseContent } from '../src/content.js';
import { mediaIdentity, planMediaDeletion } from '../src/mediaReferences.js';
import { deploymentSaveStatus } from '../src/netlifyAlerts.js';

test('delete also retires the numbered legacy thumbnail when the gallery record no longer has it linked', async () => {
  const content = structuredClone(initialContent);
  const item = content.gallery[0].items[0];
  item.thumb = '';
  const { next } = await planMediaDeletion(content, [item]);
  assert.ok(next.deletedMedia.includes(item.src));
  assert.ok(next.deletedMedia.includes(item.src.replace('farm/', 'thumb/')));
});

test('Netlify is confirmed only after the deletion commit becomes the live production deploy', () => {
  const deploys = [{ context:'production', state:'ready', commit_ref:'new-commit' }];
  assert.match(deploymentSaveStatus('new-commit', { liveCommit:'previous', deploys }), /Waiting/);
  assert.match(deploymentSaveStatus('new-commit', { liveCommit:'new-commit', deploys }), /confirmed/);
  deploys[0].state = 'error';
  assert.match(deploymentSaveStatus('new-commit', { liveCommit:'previous', deploys }), /failed/);
});

test('force delete identifies identical uploads and clears shared media slots', async () => {
  const content = structuredClone(initialContent);
  const photo = 'data:image/png;base64,AQID';
  const path = await mediaIdentity(photo);
  content.hero.image = path;
  content.farm.image = photo;
  content.crops[0].photo = photo;
  content.gallery[0].items.push({ id:'shared', src:photo, thumb:'', video:false, caption:'Shared example' });

  const { next, references } = await planMediaDeletion(content, [content.gallery[0].items.at(-1)]);
  assert.equal(next.hero.image, '');
  assert.equal(next.farm.image, '');
  assert.equal(next.crops[0].photo, '');
  assert.ok(!next.gallery[0].items.some((item) => item.id === 'shared'));
  assert.ok(references.includes('Homepage · hero photo'));
  assert.ok(references.includes('Farm · cover photo'));
  assert.ok(references.some((location) => location.includes('Shared example')));
  assert.deepEqual(next.deletedMedia, [path]);
  assert.equal(parseContent(next), next);
});

test('cleanup waits 15 days, preserves referenced media and restarts the clock for edited files', () => {
  const day = 24 * 60 * 60 * 1000;
  const files = [
    { path:'public/assets/thumb/used.jpg', sha:'used' },
    { path:'public/assets/thumb/unused.jpg', sha:'old' },
    { path:'public/assets/media-temp/test.png', sha:'new-version' },
    { path:'public/assets/farm/original.jpg', sha:'original' },
  ];
  const used = new Set(['thumb/used.jpg']);
  const first = cleanupPlan(files, used, {}, 0);
  assert.equal(first.remove.length, 0);
  assert.equal(cleanupPlan(files, used, first.tracked, 14 * day).remove.length, 0);
  const plan = cleanupPlan(files.map((file) => file.sha === 'new-version' ? { ...file, sha:'replaced' } : file), used, first.tracked, 15 * day);
  assert.deepEqual(plan.remove.map(({ path }) => path), ['public/assets/thumb/unused.jpg']);
});
