const extensions = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','video/mp4':'mp4','video/webm':'webm'};

export function mediaIdentity(value, memo = new Map()) {
  if (!/^data:/i.test(value)) return Promise.resolve(value);
  if (!memo.has(value)) {
    memo.set(value, (async () => {
      const [, type, base64] = /^data:([^;]+);base64,(.+)$/i.exec(value);
      const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      return 'farm/upload-' + hash + '.' + extensions[type.toLowerCase()];
    })());
  }
  return memo.get(value);
}

export function mediaReferences(content) {
  return new Set([
    content.hero.image, content.farm.image,
    ...content.crops.map((crop) => crop.photo),
    ...content.gallery.flatMap((group) => group.items.flatMap((item) => [item.src, item.thumb])),
  ].filter(Boolean));
}

export async function planMediaDeletion(content, selectedItems) {
  const memo = new Map();
  const expected = await Promise.all(selectedItems.flatMap(({ src, thumb }) => [src, thumb].filter(Boolean)).map((path) => mediaIdentity(path, memo)));
  const selected = new Set(expected);
  // The original farm gallery paired numbered photos with same-name thumbnail files.
  for (const path of expected) {
    const filename = /^farm\/(\d+\.jpg)$/i.exec(path)?.[1];
    if (filename) selected.add('thumb/' + filename);
  }
  const references = [];
  const retired = new Set(selected);
  async function matches(value) {
    return Boolean(value) && selected.has(await mediaIdentity(value, memo));
  }

  const hero = await matches(content.hero.image) ? { ...content.hero, image: '' } : content.hero;
  if (hero !== content.hero) references.push('Homepage · hero photo', 'Grape Varieties · cover photo');
  const farm = await matches(content.farm.image) ? { ...content.farm, image: '' } : content.farm;
  if (farm !== content.farm) references.push('Farm · cover photo');

  const crops = await Promise.all(content.crops.map(async (crop) => {
    if (!await matches(crop.photo)) return crop;
    references.push('Crops · ' + crop.name);
    return { ...crop, photo: '' };
  }));
  const gallery = await Promise.all(content.gallery.map(async (group) => {
    const items = await Promise.all(group.items.map(async (item, index) => {
      const location = 'Gallery · ' + group.label + ' · ' + (item.caption || 'Item ' + (index + 1));
      if (await matches(item.src)) {
        references.push(location);
        if (item.thumb) retired.add(await mediaIdentity(item.thumb, memo));
        return null;
      }
      if (await matches(item.thumb)) {
        references.push(location + ' · thumbnail');
        return { ...item, thumb: '' };
      }
      return item;
    }));
    return { ...group, items: items.filter(Boolean) };
  }));
  const next = { ...content, hero, farm, crops, gallery };
  const retained = new Set(await Promise.all(Array.from(mediaReferences(next), (path) => mediaIdentity(path, memo))));
  next.deletedMedia = [...new Set([...(content.deletedMedia ?? []), ...Array.from(retired).filter((path) => !retained.has(path))])];
  return { references: references.sort(), next };
}
