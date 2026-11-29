import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialContent } from '../src/content.js';
import { preparePublication, publishToGitHub } from '../src/githubPublish.js';
import { saveProjectFolder } from '../src/projectFolderSave.js';
import { mediaReferences } from '../src/mediaReferences.js';

function fakeFolder() {
  const files = new Map();
  const directories = new Set(['', 'assets', 'assets/farm', 'assets/thumb']);
  const operations = [];
  function notFound() {
    return new DOMException('The file or directory was not found.', 'NotFoundError');
  }
  function handle(path) {
    const resolve = (name) => [path, name].filter(Boolean).join('/');
    return {
      getDirectoryHandle: async (name, { create } = {}) => {
        const child = resolve(name);
        if (create) directories.add(child);
        if (!directories.has(child)) throw notFound();
        return handle(child);
      },
      getFileHandle: async (name, { create } = {}) => {
        const key = resolve(name);
        if (!create && !files.has(key)) throw notFound();
        return {
          getFile: async () => new Blob([files.get(key)]),
          createWritable: async () => ({
            write: async (content) => {
              files.set(key, content);
              operations.push('write ' + key);
            },
            close: async () => {},
            abort: async () => {},
          }),
        };
      },
      removeEntry: async (name) => {
        const key = resolve(name);
        if (!files.delete(key)) throw notFound();
        operations.push('delete ' + key);
      },
    };
  }
  return { files, operations, folder: handle('') };
}

test('same prepared publication writes matching content and binary files to GitHub and project folder', async (context) => {
  const draft = structuredClone(initialContent);
  const removed = draft.gallery[0].items.shift();
  draft.deletedMedia = [removed.src, removed.thumb];
  draft.gallery[0].items.push({ id:'uploaded', src:'data:video/mp4;base64,AQID', thumb:'', caption:'Uploaded video', video:true });
  const prepared = await preparePublication(draft);
  const { files, folder, operations } = fakeFolder();
  files.set('content.json', JSON.stringify(initialContent));
  files.set('assets/' + removed.src, Uint8Array.of(7));
  files.set('assets/' + removed.thumb, Uint8Array.of(8));
  files.set('assets/' + initialContent.hero.image, Uint8Array.of(9));
  const dist = await folder.getDirectoryHandle('dist', { create: true });
  const distAssets = await dist.getDirectoryHandle('assets', { create: true });
  await distAssets.getDirectoryHandle('farm', { create: true });
  await distAssets.getDirectoryHandle('thumb', { create: true });
  files.set('dist/assets/' + removed.src, Uint8Array.of(10));
  files.set('dist/assets/' + removed.thumb, Uint8Array.of(11));

  let tree;
  context.mock.method(globalThis, 'fetch', async (url, options) => {
    const api = new URL(url).pathname.split('/Grapes-Farm-Website').at(-1);
    if (api.startsWith('/git/ref/')) return Response.json({ object: { sha:'parent' } });
    if (api.startsWith('/contents/')) return new Response(null, { status:404 });
    if (api === '/git/commits/parent') return Response.json({ tree: { sha:'base-tree' } });
    if (api === '/git/trees/base-tree') return Response.json({
      tree: [...mediaReferences(initialContent)].map((path) => ({ type:'blob', mode:'100644', path:'public/assets/' + path })),
    });
    if (api === '/git/blobs') return Response.json({ sha:'video-blob' });
    if (api === '/git/trees') {
      tree = JSON.parse(options.body).tree;
      return Response.json({ sha:'published-tree' });
    }
    if (api === '/git/commits') return Response.json({ sha:'commit' });
    if (api.startsWith('/git/refs/')) return Response.json({});
    throw new Error('Unexpected GitHub operation');
  });

  const publication = await publishToGitHub(draft, 'test-token', undefined, prepared);
  assert.deepEqual(await saveProjectFolder(folder, prepared, draft, publication, folder), []);
  assert.equal(files.get('content.json'), tree.find((item) => item.path === 'public/content.json').content);
  const uploaded = prepared.content.gallery[0].items.at(-1).src;
  assert.deepEqual(files.get('assets/' + uploaded), Uint8Array.of(1, 2, 3));
  assert.equal(files.has('assets/' + removed.src), false);
  assert.equal(files.has('assets/' + removed.thumb), false);
  assert.equal(files.has('dist/assets/' + removed.src), false);
  assert.equal(files.has('dist/assets/' + removed.thumb), false);
  assert.equal(files.has('assets/' + initialContent.hero.image), true);
  assert.ok(operations.indexOf('write content.json') < operations.indexOf('delete assets/' + removed.src));
});

test('folder save does not assign a new GitHub publication ID when GitHub was skipped', async () => {
  const draft = { ...structuredClone(initialContent), publicationId:'existing-commit-id' };
  const { files, folder } = fakeFolder();
  const prepared = await preparePublication(draft);
  await saveProjectFolder(folder, prepared, draft);
  assert.equal(JSON.parse(files.get('content.json')).publicationId, draft.publicationId);
});
