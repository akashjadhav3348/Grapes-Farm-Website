import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { initialContent } from '../src/content.js';
import { preparePublication, publishToGitHub } from '../src/githubPublish.js';

function draftWithMedia() {
  const draft = structuredClone(initialContent);
  draft.hero.image = 'data:image/png;base64,AQID';
  draft.farm.image = draft.hero.image;
  draft.gallery[0].items.push(
    {id:'public-video',src:'data:video/webm;base64,BAUG',caption:'Farm video',thumb:'',video:true,uploadedAt:1790000000000,filename:'private-camera-name.webm'},
    {id:'hidden-video',src:'data:video/mp4;base64,BwgJ',caption:'Private',thumb:'',video:true,visible:false},
  );
  draft.privateData = 'Do not publish';
  return draft;
}

test('public JSON links to deduplicated binary assets and omits hidden media', async () => {
  const draft = draftWithMedia();
  draft.homepageNotice = { enabled:true, kind:'event', title:'Farm tour', message:'Meet at the gate.', date:'2026-12-06', privateNote:'editor-only' };
  const {content,files} = await preparePublication(draft);
  assert.equal(files.size,2);
  assert.equal(content.hero.image,content.farm.image);
  assert.equal(files.get('public/assets/'+content.hero.image),'AQID');
  assert.match(content.gallery[0].items.at(-1).src,/\.webm$/);
  assert.equal(content.gallery[0].items.at(-1).uploadedAt,1790000000000);
  assert.equal(Object.hasOwn(content.gallery[0].items.at(-1),'filename'),false);
  assert.equal(content.gallery[0].items.some(item=>item.id==='hidden-video'),false);
  assert.equal(JSON.stringify(content).includes('data:'),false);
  assert.equal(Object.hasOwn(content,'privateData'),false);
  assert.deepEqual(content.homepageNotice, { enabled:true, kind:'event', title:'Farm tour', message:'Meet at the gate.', date:'2026-12-06' });
});

test('publishing removes unused media and thumbnails while keeping shared files', async context => {
  const draft = draftWithMedia();
  draft.hero.image = initialContent.hero.image;
  const removed = ['farm/01.mp4', 'farm/28.jpg', 'thumb/28.jpg', 'thumb/73.jpg'];
  for (const group of draft.gallery) {
    group.items = group.items.filter(({src}) => ![...removed, draft.hero.image].includes(src));
  }
  const projectTree = readdirSync(new URL('../public/assets/',import.meta.url),{recursive:true,withFileTypes:true})
    .filter((entry) => entry.isFile())
    .map((entry) => ({path:`public/assets/${entry.parentPath.split(/[\\/]/).at(-1)}/${entry.name}`, mode:'100644',type:'blob'}));
  const orphan = `public/assets/farm/upload-${'a'.repeat(64)}.webm`;
  const copies = ['dist/assets/farm/01.mp4', orphan];
  projectTree.push(...copies.map(path => ({path, mode:'100644',type:'blob'})));
  const calls = [];
  const results = [
    {object:{sha:'parent'}}, null, {tree:{sha:'existing-tree'}},
    {tree:projectTree, truncated:false},
    {sha:'image'}, {sha:'video'}, {sha:'new-tree'}, {sha:'new-commit'}, {},
  ];
  context.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push({url,method:options.method,body:options.body && JSON.parse(options.body)});
    const next = results.shift();
    return next ? Response.json(next) : new Response(null,{status:404});
  });
  const result = await publishToGitHub(draft,'test');
  assert.equal(result.sha,'new-commit');
  assert.equal(results.length,0);
  assert.equal(calls.filter(call=>call.method==='PATCH').length,1);
  assert.deepEqual(calls.at(-1).body,{sha:'new-commit',force:false});
  const tree = calls.find(call=>call.url.endsWith('/git/trees')).body;
  assert.equal(tree.base_tree,'existing-tree');
  assert.equal(tree.tree[0].path,'public/content.json');
  assert.equal(tree.tree[1].path,'src/defaultContent.json');
  assert.equal(tree.tree[1].content,tree.tree[0].content);
  assert.deepEqual(tree.tree.filter(entry=>entry.sha === null).map(entry=>entry.path).sort(),
    [...copies, ...removed.map(path=>'public/assets/'+path)].sort());
  assert.equal(result.removedCount,6);
  assert.deepEqual(tree.tree.filter(entry=>entry.sha).map(entry=>entry.sha),['image','video']);
});

test('a stale draft cannot overwrite a more recent published manifest', async context => {
  const methods = [];
  context.mock.method(globalThis,'fetch',async (url,options)=>{
    methods.push(options.method);
    return Response.json(url.includes('/contents/') ? {publicationId:'newer'} : {object:{sha:'parent'}});
  });
  await assert.rejects(publishToGitHub(draftWithMedia(),'test'),/newer version/);
  assert.deepEqual(methods,['GET','GET']);
});
