import { initialContent, parseContent } from './content.js';
import { mediaIdentity, mediaReferences } from './mediaReferences.js';

export const publishingTarget = { repository:'akashjadhav3348/Grapes-Farm-Website', branch:'main' };
const pick = (object, keys) => Object.fromEntries(keys.filter(key=>Object.hasOwn(object,key)).map(key=>[key,object[key]]));
const assetPath = /^(?:public|dist)\/assets\/((?:farm|thumb|crops)\/[\w.-]+\.(?:jpe?g|png|webp|avif|mp4|webm))$/i;
const uploadedPath = /^farm\/upload-[a-f0-9]{64}\.(?:jpg|png|webp|avif|mp4|webm)$/;

export async function preparePublication(draft) {
  parseContent(draft);
  const files = new Map();
  const resolved = new Map();
  async function media(path) {
    if (!path || !/^data:/i.test(path)) return path;
    if (resolved.has(path)) return resolved.get(path);
    const [,mediaType,base64] = /^data:([^;]+);base64,(.+)$/i.exec(path);
    const type = mediaType.toLowerCase();
    const limit = (type.startsWith('video/') ? 40 : 8)*1024*1024;
    if (base64.length > Math.ceil(limit/3)*4) {
      throw new Error('An uploaded file exceeds the publishing size limit.');
    }
    const binary = atob(base64);
    if (!binary.length || binary.length > limit) throw new Error('An uploaded file exceeds the publishing size limit.');
    const asset = await mediaIdentity(path);
    files.set(`public/assets/${asset}`,base64);
    resolved.set(path,asset);
    return asset;
  }
  const hero = pick(draft.hero,['eyebrow','title','accent','description','image','caption','acres']);
  const farm = pick(draft.farm,['title','description','image','alt','varieties']);
  hero.image = await media(hero.image);
  farm.image = await media(farm.image);
  const crops = [];
  for (const item of draft.crops) {
    if (item.visible === false) continue;
    const crop = pick(item,['id','name','english','alt','description','photo','season','illustrative','visible']);
    crops.push({...crop,photo:await media(crop.photo)});
  }
  const gallery = [];
  for (const group of draft.gallery) {
    const items = [];
    for (const entry of group.items) {
      if (entry.visible === false) continue;
      const item = pick(entry,['id','src','thumb','caption','video','visible','uploadedAt']);
      items.push({...item,src:await media(item.src),thumb:await media(item.thumb)});
    }
    gallery.push({...pick(group,['id','label','description']),items});
  }
  const content = {
    ...pick(draft,['version','cropTitle','familyTitle','familyLabels','galleryTitle','galleryDescription']),
    hero, farm, crops, gallery,
    additionalFarms:(draft.additionalFarms ?? []).filter(entry=>entry.visible).map(entry=>pick(entry,['id','name','village','description','visible'])),
    visit:pick(draft.visit,['title','address','description','security','phones']),
    publicationId:crypto.randomUUID(),
  };
  if (draft.homepageNotice?.enabled) {
    content.homepageNotice = pick(draft.homepageNotice, ['enabled', 'kind', 'title', 'message', 'date']);
  }
  return {content:parseContent(content),files};
}

export function githubRequest(token) {
  const {repository} = publishingTarget;
  const baseUrl = `https://api.github.com/repos/${repository}`;
  return async (path, method='GET', body, optional=false, accept='application/vnd.github+json') => {
    const response = await fetch(baseUrl + path,{
      method, redirect:'error',
      headers:{Accept:accept,Authorization:`Bearer ${token}`, 'Content-Type':'application/json'},
      body:body ? JSON.stringify(body) : undefined,
    });
    if (optional && response.status === 404) return null;
    if (!response.ok) throw new Error(`GitHub ${method} ${path.split('?')[0]} returned HTTP ${response.status}. Check repository access or branch permissions.`);
    return response.json();
  };
}

export async function projectTree(request) {
  const branch = encodeURIComponent(publishingTarget.branch);
  const { object: { sha: parent } } = await request(`/git/ref/heads/${branch}`);
  return { parent, ref: `/git/refs/heads/${branch}` };
}

export async function listProjectFiles(request, parent) {
  const commit = await request(`/git/commits/${parent}`);
  const base = await request(`/git/trees/${commit.tree.sha}?recursive=1`);
  if (base.truncated || !Array.isArray(base.tree)) throw new Error('GitHub could not list all project files.');
  return { sha: commit.tree.sha, files: base.tree.filter(({type, mode}) => type === 'blob' && mode === '100644') };
}

export async function commitProjectFiles(request, { parent, ref, base, tree, message }) {
  const createdTree = await request('/git/trees','POST',{base_tree:base,tree});
  const created = await request('/git/commits','POST',{message,tree:createdTree.sha,parents:[parent]});
  await request(ref,'PATCH',{sha:created.sha,force:false});
  return created.sha;
}

export async function publishToGitHub(draft, token, onProgress = () => {}, prepared) {
  const request = githubRequest(token);

  onProgress('Preparing public files…');
  const {content,files} = prepared ?? await preparePublication(draft);
  const { parent, ref } = await projectTree(request);
  const current = await request(`/contents/public/content.json?ref=${parent}`,'GET',undefined,true,'application/vnd.github.raw+json');
  if ((current?.publicationId ?? null) !== (draft.publicationId ?? null)) {
    throw new Error('A newer version is on GitHub. Load the latest published content before making and publishing changes.');
  }
  const base = await listProjectFiles(request, parent);
  const paths = new Set(base.files.map(({path}) => path));
  const previous = new Set([...mediaReferences(initialContent), ...mediaReferences(current ? parseContent(current) : initialContent), ...(draft.deletedMedia ?? [])]);
  const visible = mediaReferences(content);
  const retained = new Set([...mediaReferences(draft), ...visible]);
  for (const path of visible) {
    const file = `public/assets/${path}`;
    if (!paths.has(file) && !files.has(file)) {
      throw new Error(`The project no longer contains ${path}. Upload it again or remove its reference before publishing.`);
    }
  }
  const removals = [];
  for (const path of paths) {
    const media = assetPath.exec(path)?.[1];
    if (media && !retained.has(media) && (previous.has(media) || uploadedPath.test(media))) {
      removals.push({path, mode:'100644', type:'blob', sha:null});
    }
  }
  const manifest = JSON.stringify(content, null, 2) + '\n';
  const tree = [
    {path:'public/content.json', mode:'100644', type:'blob', content:manifest},
    {path:'src/defaultContent.json', mode:'100644', type:'blob', content:manifest},
    ...removals,
  ];
  let uploaded = 0;
  for (const [path,base64] of files) {
    onProgress(`Uploading media ${++uploaded} of ${files.size}…`);
    const blob = await request('/git/blobs','POST',{encoding:'base64',content:base64});
    tree.push({path,mode:'100644',type:'blob',sha:blob.sha});
  }
  const sha = await commitProjectFiles(request, { parent, ref, base:base.sha, tree, message:'Publish Aishwary Farms website content' });
  return {sha,publicationId:content.publicationId,mediaCount:files.size,removedCount:removals.length};
}
