import { contentFile, parseContent } from './content.js';
import { mediaReferences } from './mediaReferences.js';

const relativeMedia = /^(farm|thumb|crops)\/([\w.-]+\.(?:jpe?g|png|webp|avif|mp4|webm))$/i;

async function write(directory, name, contents) {
  const file = await directory.getFileHandle(name, { create: true });
  const stream = await file.createWritable();
  try {
    await stream.write(contents);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

export async function saveProjectFolder(folder, prepared, draft, publication, projectRoot) {
  const content = { ...prepared.content };
  if (!publication) {
    delete content.publicationId;
    if (draft.publicationId) content.publicationId = draft.publicationId;
  }
  let previous;
  try {
    const handle = await folder.getFileHandle(contentFile);
    previous = parseContent(JSON.parse(await (await handle.getFile()).text()));
  } catch (error) {
    if (error.name !== 'NotFoundError') throw new Error('The selected folder has an invalid content.json. Existing files were kept.');
  }
  const inUse = new Set([...mediaReferences(content), ...mediaReferences(draft)]);
  const retired = new Set([...(draft.deletedMedia ?? []), ...(previous ? mediaReferences(previous) : [])]);
  const assets = await folder.getDirectoryHandle('assets', { create: true });
  for (const [path, contents] of prepared.files) {
    const [, group, filename] = relativeMedia.exec(path.slice('public/assets/'.length));
    const target = await assets.getDirectoryHandle(group, { create: true });
    await write(target, filename, Uint8Array.from(atob(contents), (character) => character.charCodeAt(0)));
  }
  // Switch the manifest before deleting any file the previous version may reference.
  await write(folder, contentFile, JSON.stringify(content, null, 2) + '\n');
  const candidates = [...retired].filter((path) => !inUse.has(path) && relativeMedia.test(path));
  let buildAssets;
  try {
    const dist = await projectRoot?.getDirectoryHandle('dist');
    buildAssets = await dist?.getDirectoryHandle('assets');
  } catch (error) {
    if (error.name !== 'NotFoundError') return candidates;
  }
  const pendingRemovals = new Set();
  for (const path of candidates) {
    const match = relativeMedia.exec(path);
    const [, group, filename] = match;
    for (const directory of buildAssets ? [assets, buildAssets] : [assets]) {
      try {
        const target = await directory.getDirectoryHandle(group);
        await target.removeEntry(filename);
      } catch (error) {
        if (error.name !== 'NotFoundError') pendingRemovals.add(path);
      }
    }
  }
  return [...pendingRemovals];
}
