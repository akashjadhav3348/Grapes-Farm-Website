import './homepage-notice.css';

const emptyNotice = { enabled: false, kind: 'notice', title: '', message: '', date: '' };

export function HomepageNoticeEditor({ value = emptyNotice, onChange }) {
  function update(event) {
    const { name, checked, type, value: text } = event.target;
    onChange({ ...value, [name]: type === 'checkbox' ? checked : text });
  }

  return <section className="homepage-notice-editor homepage-field-span-all" aria-labelledby="homepage-notice-heading">
    <h3 id="homepage-notice-heading"><i className="bi bi-megaphone" aria-hidden="true" /> Homepage notice or event</h3>
    <label className="homepage-notice-toggle"><input name="enabled" type="checkbox" checked={value.enabled} onChange={update} /> Show on homepage</label>
    <div className="homepage-notice-fields">
      <label>Announcement type
        <select name="kind" value={value.kind} onChange={update}>
          <option value="notice">Notice</option><option value="event">Event</option>
        </select>
      </label>
      <label>Event date<input name="date" type="date" value={value.date} onChange={update} /></label>
      <label className="homepage-notice-wide">Announcement title
        <input name="title" maxLength={100} required={value.enabled} value={value.title} onChange={update}
          placeholder="e.g. Vineyard visit this Sunday" />
      </label>
      <label className="homepage-notice-wide">Announcement message
        <textarea name="message" rows={3} maxLength={500} required={value.enabled} value={value.message} onChange={update} />
      </label>
    </div>
  </section>;
}

const dateFormat = new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', dateStyle: 'long' });

export function HomepageNotice({ notice }) {
  if (!notice?.enabled) return null;
  const event = notice.kind === 'event';
  return <section className={`container homepage-notice notice-${notice.kind}`} aria-labelledby="public-notice-title">
    <div className="homepage-notice-icon"><i className={`bi ${event ? 'bi-calendar-event' : 'bi-megaphone'}`} aria-hidden="true" /></div>
    <div className="homepage-notice-copy">
      <span className="homepage-notice-label">{event ? 'Event' : 'Notice'}</span>
      <h2 id="public-notice-title">{notice.title}</h2>
      <p>{notice.message}</p>
    </div>
    {notice.date && <time dateTime={notice.date}><i className="bi bi-calendar3" aria-hidden="true" /> {dateFormat.format(new Date(notice.date))}</time>}
  </section>;
}
