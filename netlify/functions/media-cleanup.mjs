import { getStore } from '@netlify/blobs';
import { parseContent } from '../../src/content.js';
import { commitProjectFiles, githubRequest, listProjectFiles, projectTree } from '../../src/githubPublish.js';
import { mediaReferences } from '../../src/mediaReferences.js';

const retention = 15 * 24 * 60 * 60 * 1000;
const temporaryPath = /^(?:public|dist)\/assets\/((?:thumb|media-cache|media-temp)\/[\w.-]+\.(?:jpe?g|png|webp|avif|mp4|webm))$/i;

export function cleanupPlan(files, used, previous, now = Date.now()) {
  const tracked = {};
  const remove = [];
  for (const { path, sha } of files) {
    const media = temporaryPath.exec(path)?.[1];
    if (!media || !sha || used.has(media)) continue;
    const last = previous[path];
    const since = last?.sha === sha && Number.isFinite(last.since) ? last.since : now;
    tracked[path] = { sha, since };
    if (now - since >= retention) remove.push({ path, mode:'100644', type:'blob', sha:null });
  }
  return { tracked, remove };
}

export default async function cleanupMedia() {
  const token = process.env.MEDIA_CLEANUP_GITHUB_TOKEN;
  if (!token) {
    console.info('Media cleanup is disabled until MEDIA_CLEANUP_GITHUB_TOKEN is configured.');
    return;
  }
  const request = githubRequest(token);
  const { parent, ref } = await projectTree(request);
  const readManifest = (path, optional) => request(
    '/contents/' + path + '?ref=' + parent, 'GET', undefined, optional, 'application/vnd.github.raw+json'
  );
  const [published, fallback, base] = await Promise.all([
    readManifest('public/content.json', true),
    readManifest('src/defaultContent.json', false),
    listProjectFiles(request, parent),
  ]);
  const used = mediaReferences(parseContent(fallback));
  if (published) for (const path of mediaReferences(parseContent(published))) used.add(path);

  const store = getStore('aishwary-media-cleanup');
  const previous = await store.get('unreferenced', { type:'json', consistency:'strong' }) ?? {};
  const { tracked, remove } = cleanupPlan(base.files, used, previous);
  if (remove.length) {
    await commitProjectFiles(request, { parent, ref, base:base.sha, tree:remove, message:'Clean up expired unused media' });
    for (const { path } of remove) delete tracked[path];
  }
  await store.setJSON('unreferenced', tracked);
  console.info('Removed expired media files:', remove.length);
}

export const config = { schedule: '@daily' };
