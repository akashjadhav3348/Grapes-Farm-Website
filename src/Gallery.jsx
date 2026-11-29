import { useEffect, useRef, useState } from 'react';
import { photoSource } from './content.js';
import { RichDescription } from './RichText.jsx';
import { farmPageUrl } from './farmPages.js';
import './public-gallery.css';

export default function Gallery({ title, description, groups, videosOnly = false, preview = false }) {
  const [active, setActive] = useState('');
  const [selected, setSelected] = useState(null);
  const dialog = useRef(null);
  const id = videosOnly ? 'farm-videos' : 'gallery';
  const Heading = preview || videosOnly ? 'h2' : 'h1';
  const group = groups.find((entry) => entry.id === active);
  const sorted = (group ? [group] : groups).flatMap((entry) => entry.items
    .filter((item) => !videosOnly || item.video)
    .map((item) => ({ item, key: entry.id + ':' + item.id, group: entry.label, label: item.caption.trim() })))
    .sort((a, b) => (b.item.uploadedAt ?? 0) - (a.item.uploadedAt ?? 0));
  const items = preview ? sorted.slice(0, 6) : sorted;
  const selectedIndex = items.findIndex((entry) => entry.key === selected);
  const current = items[selectedIndex];

  useEffect(() => {
    const element = dialog.current;
    if (current && !element.open) element.showModal();
    if (!current && element.open) element.close();
  }, [current]);

  function step(offset) {
    if (items.length <= 1) return;
    setSelected(items[(selectedIndex + offset + items.length) % items.length].key);
  }

  return <section className="container section gallery public-gallery" id={id} aria-labelledby={id + '-title'}>
    <div className="section-heading">
      <div>
        <p className="kicker"><span aria-hidden="true" /><span lang="en">{preview ? 'From the Gallery' : videosOnly ? 'Farm Videos' : 'Farm Gallery'}</span></p>
        <Heading id={id + '-title'}>{title}</Heading>
      </div>
      {description && <RichDescription className="public-description" value={description} />}
    </div>

    {!preview && !videosOnly && groups.length > 1 && <div className="gallery-controls" role="group" aria-label="फोटो आणि व्हिडिओचे गट">
      <button className="pill" type="button" aria-pressed={!group} onClick={() => setActive('')}>सर्व मीडिया</button>
      {groups.map((entry) => <button className="pill" key={entry.id} type="button"
        aria-pressed={entry.id === group?.id} onClick={() => setActive(entry.id)}>{entry.label}</button>)}
    </div>}
    {group?.description && <RichDescription className="public-description gallery-group-description" value={group.description} />}

    {items.length ? <div className="gallery-grid public-gallery-grid">
      {items.map(({ item, key, group: groupLabel, label }) => <figure className="public-media-card" key={key}>
        <button className="photo-tile public-media-open" type="button" data-public-media
          aria-label={`${label || (item.video ? 'व्हिडिओ' : 'फोटो')} · ${groupLabel}`} onClick={() => setSelected(key)}>
          {(!item.video || item.thumb) && <img src={photoSource(item.thumb || item.src)} alt="" loading="lazy" decoding="async" draggable={false} />}
          {item.video && <i className="bi bi-play-circle-fill public-video-icon" aria-hidden="true" />}
          <small className="public-media-kind">
            <i className={`bi ${item.video ? 'bi-play-btn' : 'bi-image'}`} aria-hidden="true" /> {item.video ? 'Video' : 'Photo'}
          </small>
        </button>
        <figcaption>{label && <strong>{label}</strong>}<small>{groupLabel}</small></figcaption>
      </figure>)}
    </div> : <p>{videosOnly ? 'सध्या सार्वजनिक व्हिडिओ उपलब्ध नाहीत.' : 'सध्या सार्वजनिक फोटो किंवा व्हिडिओ उपलब्ध नाहीत.'}</p>}
    {preview && items.length > 0 && <a className="pill primary gallery-see-all" href={farmPageUrl('gallery')}>संपूर्ण गॅलरी पाहा</a>}

    <dialog ref={dialog} className="viewer public-media-viewer" aria-label="फोटो आणि व्हिडिओ प्रिव्ह्यू"
      onClose={() => setSelected(null)}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLVideoElement) return;
        if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
        if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
      }}>
      {current && <div className="viewer-inner">
        <button className="viewer-close" type="button" aria-label="प्रिव्ह्यू बंद करा" onClick={() => dialog.current.close()}>×</button>
        {items.length > 1 && <button type="button" aria-label="मागील मीडिया" onClick={() => step(-1)}>‹</button>}
        <figure>
          {current.item.video ? <video key={current.key} src={photoSource(current.item.src)} controls controlsList="nodownload noremoteplayback"
            poster={current.item.thumb ? photoSource(current.item.thumb) : undefined}
            playsInline preload="metadata" disablePictureInPicture aria-label={current.label || current.group} /> :
            <img src={photoSource(current.item.src)} alt={current.label || current.group} draggable={false} />}
          <figcaption aria-live="polite">{current.label ? `${current.label} · ${current.group}` : current.group}</figcaption>
        </figure>
        {items.length > 1 && <button type="button" aria-label="पुढील मीडिया" onClick={() => step(1)}>›</button>}
      </div>}
    </dialog>
  </section>;
}
