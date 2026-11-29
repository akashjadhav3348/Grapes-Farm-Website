import { useRef, useState } from 'react';
import { PhotoDialog } from './AdminOverview.jsx';
import { photoSource, photoTypes } from './content.js';
import { videoTypes } from './mediaUpload.js';
import './gallery-library.css';

const defaults = { query: '', groupId: '', type: '', visibility: '' };

export function GalleryUpload({ groups, groupIndex, onGroupChange, onUpload }) {
  const files = useRef(null);
  return <div className="gallery-upload-target">
    <div className="gallery-upload-group">
      <label htmlFor="gallery-upload-group"><i className="bi bi-folder2-open" aria-hidden="true" /> Upload to</label>
      <select id="gallery-upload-group" value={groupIndex} onChange={(event) => onGroupChange(Number(event.target.value))}>
        {groups.length ? groups.map((group, index) => <option key={group.id} value={index}>{group.label}</option>)
          : <option value={-1}>Farm media</option>}
      </select>
    </div>
    <div id="gallery-upload">
      <button className="gallery-add-media" type="button" onClick={() => files.current.click()}>
        <i className="bi bi-cloud-arrow-up" aria-hidden="true" /> Add photos / videos
      </button>
      <input ref={files} hidden type="file" multiple aria-label="Gallery media files" accept={[...photoTypes, ...videoTypes].join(',')}
        onChange={(event) => {
          const selected = Array.from(event.target.files);
          event.target.value = '';
          if (selected.length) onUpload(selected);
        }} />
    </div>
  </div>;
}

export default function GalleryLibrary({ groups, upload, onItemChange, onReplace, onMove, onDelete }) {
  const [draft, setDraft] = useState(defaults);
  const [filter, setFilter] = useState(defaults);
  const allMedia = groups.flatMap((group, groupIndex) => group.items.map((item, index) => ({ item, group, groupIndex, index })));
  const query = filter.query.trim().toLowerCase();
  const results = allMedia.filter(({ item, group }) =>
    (!filter.groupId || group.id === filter.groupId) &&
    (!filter.type || filter.type === (item.video ? 'video' : 'photo')) &&
    (!filter.visibility || filter.visibility === (item.visible === false ? 'hidden' : 'visible')) &&
    (!query || [item.caption, item.filename, item.src.startsWith('data:') ? '' : item.src, group.label].join(' ').toLowerCase().includes(query))
  );
  const photos = allMedia.filter(({ item }) => !item.video).length;

  function change(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
  }

  return <section className="gallery-library" aria-labelledby="gallery-library-title">
    <header className="gallery-library-header">
      <div className="gallery-library-identity">
        <span className="gallery-library-mark"><i className="bi bi-images" aria-hidden="true" /></span>
        <div>
          <h2 id="gallery-library-title">Media library</h2>
          <ul className="gallery-library-counts">
            <li><i className="bi bi-image" aria-hidden="true" /> {photos} photos</li>
            <li><i className="bi bi-camera-video" aria-hidden="true" /> {allMedia.length - photos} videos</li>
            <li><i className="bi bi-collection" aria-hidden="true" /> {groups.length} groups</li>
          </ul>
        </div>
      </div>
      {upload}
    </header>
    <form className="gallery-library-filters" onSubmit={(event) => { event.preventDefault(); setFilter(draft); }}>
      <label><span><i className="bi bi-search" aria-hidden="true" /> Search media</span><input type="search" name="query" value={draft.query} onChange={change} placeholder="Caption or filename" /></label>
      <label>Group filter<select name="groupId" value={draft.groupId} onChange={change}><option value="">All groups</option>{groups.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}</select></label>
      <label>Media type<select name="type" value={draft.type} onChange={change}><option value="">All media</option><option value="photo">Photos</option><option value="video">Videos</option></select></label>
      <label>Visibility<select name="visibility" value={draft.visibility} onChange={change}><option value="">Any visibility</option><option value="visible">Public</option><option value="hidden">Hidden</option></select></label>
      <div className="gallery-filter-actions">
        <button className="admin-btn blue" type="submit"><i className="bi bi-funnel" aria-hidden="true" /> Apply filters</button>
        <button className="admin-btn" type="button" onClick={() => { setDraft(defaults); setFilter(defaults); }}>Clear</button>
      </div>
    </form>
    <p className="gallery-library-note">Delete permanently saves the current draft to connected destinations. Older Git commits and deploys may still contain copies.</p>
    <p className="gallery-library-summary" role="status">{results.length} of {allMedia.length} files shown</p>
    {results.length ? <div className="gallery-library-grid">
      {results.map(({ item, group, groupIndex, index }) => {
        const title = item.caption.trim() || item.filename;
        const name = title || `${item.video ? 'Video' : 'Photo'} · ${group.label}`;
        return <article className="gallery-library-card" key={group.id + ':' + item.id}>
          <div className="gallery-library-preview">
            {item.video
              ? <video src={photoSource(item.src)} poster={item.thumb ? photoSource(item.thumb) : undefined} controls playsInline preload="none" aria-label={name} />
              : <PhotoDialog src={item.src} thumbnail={item.thumb} alt={name} />}
            <span className="gallery-media-kind"><i className={`bi ${item.video ? 'bi-play-btn' : 'bi-image'}`} aria-hidden="true" /> {item.video ? 'Video' : 'Photo'}</span>
          </div>
          <div className="gallery-library-info">
            {title && <h3>{title}</h3>}
            <p>{group.label} · {item.visible === false ? 'Hidden' : 'Public'}</p>
            <button className="gallery-delete" type="button" aria-label={`Delete permanently: ${name}`} onClick={() => onDelete(item)}>
              <i className="bi bi-trash3" aria-hidden="true" /> Delete permanently
            </button>
            <details className="gallery-library-edit">
              <summary><i className="bi bi-pencil-square" aria-hidden="true" /> Edit details</summary>
              <label>Caption<input value={item.caption} maxLength={200} onChange={(event) => onItemChange(groupIndex, index, { caption: event.target.value })} /></label>
              <label className="gallery-visibility"><input type="checkbox" checked={item.visible !== false} onChange={(event) => onItemChange(groupIndex, index, { visible: event.target.checked })} /> Show in public gallery</label>
              <div className="gallery-filter-actions">
                <button className="admin-btn" type="button" disabled={index === 0} onClick={() => onMove(groupIndex, index, -1)}>Move earlier</button>
                <button className="admin-btn" type="button" disabled={index === group.items.length - 1} onClick={() => onMove(groupIndex, index, 1)}>Move later</button>
              </div>
              {!item.video && <label className="dashboard-upload-action admin-btn"><i className="bi bi-image" aria-hidden="true" /> Replace photo
                <input className="sr-only" type="file" accept={photoTypes.join(',')} onChange={(event) => {
                  const file = event.target.files[0];
                  event.target.value = '';
                  if (file) onReplace(groupIndex, index, file);
                }} />
              </label>}
            </details>
          </div>
        </article>;
      })}
    </div> : <p className="editor-empty">{allMedia.length ? 'No files match these filters.' : 'Add photos or videos to start your library.'}</p>}
  </section>;
}
