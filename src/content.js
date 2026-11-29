import { family } from './data.js';
export { default as initialContent } from './defaultContent.json' with { type: 'json' };

export const familyNames = [
  family.owner.name, family.spouse.name,
  ...family.branches.flatMap((branch) => [
    branch.name, branch.spouse,
    ...branch.children.flatMap((person) => [
      person.name, ...(person.spouse ? [person.spouse] : []),
      ...(person.children ?? []).map((child) => child.name),
    ]),
  ]),
];


export const photoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export const contentFile = 'content.json';
export const browserChannel = 'aishwary-content';

function strings(object, fields) {
  return object && fields.every((field) => typeof object[field] === 'string');
}

function list(value, test) {
  return Array.isArray(value) && value.every(test);
}

function media(value, video = false) {
  return typeof value === 'string' && (
    (video ? /^(?:farm|thumb|crops)\/[\w.-]+\.(?:mp4|webm)$/i : /^(?:farm|thumb|crops)\/[\w.-]+\.(?:jpe?g|png|webp|avif)$/i).test(value) ||
    (video ? /^data:video\/(?:mp4|webm);base64,[a-z0-9+/]+=*$/i : /^data:image\/(?:jpeg|png|webp|avif);base64,[a-z0-9+/]+=*$/i).test(value)
  );
}

export function parseContent(value) {
  const notice = value?.homepageNotice;
  const noticeValid = notice === undefined || (
    strings(notice, ['title', 'message', 'date']) && typeof notice.enabled === 'boolean' &&
    ['notice', 'event'].includes(notice.kind) && notice.title.length <= 100 && notice.message.length <= 500 &&
    (!notice.enabled || (notice.title.trim() && notice.message.trim())) &&
    (!notice.date || (/^\d{4}-\d{2}-\d{2}$/.test(notice.date) && Number.isFinite(Date.parse(notice.date)) &&
      new Date(notice.date).toISOString().slice(0, 10) === notice.date))
  );
  const valid = value?.version === 1 &&
    noticeValid &&
    strings(value.hero, ['eyebrow', 'title', 'accent', 'description', 'caption']) &&
    (value.hero.image === '' || media(value.hero.image)) && value.hero.acres?.length === 3 &&
    list(value.hero.acres, (item) => typeof item === 'string') &&
    strings(value.farm, ['title', 'description']) && (value.farm.image === '' || media(value.farm.image)) &&
    list(value.farm.varieties, (item) => typeof item === 'string') &&
    (value.additionalFarms === undefined || list(value.additionalFarms, f => strings(f, ['id','name','village','description']) && typeof f.visible === 'boolean')) &&
    strings(value, ['cropTitle', 'familyTitle', 'galleryTitle', 'galleryDescription']) &&
    value.familyLabels && !Array.isArray(value.familyLabels) && typeof value.familyLabels === 'object' &&
    Object.entries(value.familyLabels).every(([name, label]) => familyNames.includes(name) && typeof label === 'string') &&
    list(value.crops, (crop) => strings(crop, ['id', 'name', 'english', 'alt', 'description']) && (crop.photo === '' || media(crop.photo))) &&
    list(value.gallery, (group) => strings(group, ['id', 'label', 'description']) &&
      list(group.items, (item) => strings(item, ['id', 'caption']) && typeof item.video === 'boolean' &&
        (item.filename === undefined || typeof item.filename === 'string') &&
        (item.uploadedAt === undefined || (Number.isSafeInteger(item.uploadedAt) && item.uploadedAt > 0)) &&
        media(item.src, item.video) && (!item.thumb || media(item.thumb)))) &&
    (value.deletedMedia === undefined || list(value.deletedMedia, (path) => /^[\w/.-]+$/.test(path) && (media(path) || media(path, true)))) &&
    strings(value.visit, ['title', 'address', 'description', 'security']) &&
    list(value.visit.phones, (phone) => typeof phone === 'string' && (!phone.trim() || /^[+\d ()-]{3,24}$/.test(phone)));
  if (!valid) throw new Error('Invalid Aishwary Farms content.json');
  return value;
}

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(browserChannel, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('content');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function browserContent(next, savedAt) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('content', next ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('content');
      const request = next ? store.put(next, 'current') : store.get('current');
      if (next && savedAt) store.put(savedAt, 'savedAt');
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function browserContentSavedAt() {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('content', 'readonly');
      const request = transaction.objectStore('content').get('savedAt');
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function browserSaveFolder(next) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('content', next === undefined ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('content');
      const key = 'projectSaveFolder';
      const request = next === undefined ? store.get(key) : next ? store.put(next, key) : store.delete(key);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function readPublishedContent({signal,baseUrl=import.meta.env.BASE_URL} = {}) {
  const response = await fetch(`${baseUrl}${contentFile}`, { cache: 'no-store',signal });
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) return null;
  return parseContent(await response.json());
}

export function photoSource(path) {
  return path.startsWith('data:') ? path : `${import.meta.env.BASE_URL}assets/${path}`;
}

export const farmBanner = () => photoSource('Logo/AishwaryBanner.png');
