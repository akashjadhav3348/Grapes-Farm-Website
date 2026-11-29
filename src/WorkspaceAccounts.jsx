import { useCallback, useEffect, useRef, useState } from 'react';
import EditorIntro from './EditorIntro.jsx';
import { showDashboardToast } from './dashboardToast.js';
import './inquiries.css';

async function request(action, method = 'GET', body) {
  const response = await fetch('/api/admin/' + action, {
    method, cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const message = response.status === 401 || response.status === 403
      ? 'This account does not have access to this workspace action.'
      : result?.error || 'The workspace is temporarily unavailable. Try again.';
    throw new Error(message);
  }
  return result;
}

function useRecords(name) {
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      setRecords((await request(name))[name]);
    } catch (err) {
      setError(err.message);
    }
  }, [name]);
  useEffect(() => { void load(); }, [load]);
  return { records, setRecords, error, load };
}

function RecordsStatus({ records, error, load, children }) {
  return <>
    {error && <p className="family-error" role="alert">{error} <button className="admin-btn" onClick={load}>Retry</button></p>}
    {records === null && !error && <p role="status">Loading…</p>}
    {records !== null && children}
  </>;
}

export function TeamAccounts() {
  const { records, setRecords, error, load } = useRecords('accounts');
  const dialog = useRef(null);
  const inFlight = useRef(false);
  const [editing, setEditing] = useState(null);
  const [formVersion, setFormVersion] = useState(0);
  const [query, setQuery] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const members = records?.filter((entry) => [entry.name, entry.email, entry.role].join(' ').toLowerCase().includes(query.trim().toLowerCase()));

  function open(member) {
    setEditing(member ?? null);
    setFormVersion((version) => version + 1);
    setFormError('');
    dialog.current.showModal();
  }

  async function save(event) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setFormError('');
    try {
      const { account } = await request('accounts', editing ? 'PATCH' : 'POST', { ...fields, id: editing?.id });
      setRecords((previous) => editing ? previous.map((entry) => entry.id === account.id ? account : entry) : [...previous, account]);
      dialog.current.close();
      void showDashboardToast('success', editing ? 'Team account updated' : 'Team account saved', { kind: editing ? 'edit' : 'save' });
    } catch (err) {
      setFormError(err.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function sync() {
    setSyncing(true);
    setSyncResult(null);
    try {
      const { count } = await request('team-sync', 'POST');
      setSyncResult({ ok: true, message: `Synced ${count} encrypted team records to GitHub.` });
    } catch (err) {
      setSyncResult({ ok: false, message: err.message });
    } finally {
      setSyncing(false);
    }
  }

  return <section className="admin-panel editor-page directory-page">
    <EditorIntro title="People & roles" icon="people" tone="purple" actions={<div className="quick-actions">
      <button disabled={!records || syncing} className="admin-btn" type="button" onClick={sync}><i className="bi bi-github" aria-hidden="true" /> {syncing ? 'Syncing…' : 'Sync team to GitHub'}</button>
      <button disabled={!records} className="admin-btn blue" type="button" onClick={() => open()}><i className="bi bi-person-plus" aria-hidden="true" /> Add member</button>
    </div>}>
      {records?.length ?? 0} team accounts
    </EditorIntro>
    <p className="editor-note">Admins can manage the farm workspace and inquiries. Users can sign in to their own account page.</p>
    {syncResult && <p role={syncResult.ok ? 'status' : 'alert'} className={syncResult.ok ? 'editor-note' : 'family-error'}>{syncResult.message}</p>}
    <RecordsStatus records={records} error={error} load={load}>
      <label className="directory-search">Search team<input type="search" placeholder="Name, email or role" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="admin-table-scroll editor-table">
        <table className="admin-table">
          <caption className="sr-only">Team directory</caption>
          <thead><tr><th>Member</th><th>Contact</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{members?.map((member) => <tr key={member.id}>
            <td><strong>{member.name}</strong></td>
            <td>{member.email}{member.mobile && <small className="directory-mobile">{member.mobile}</small>}</td>
            <td><span className="role-badge">{member.role === 'admin' ? 'Admin' : 'User'}</span></td>
            <td>{member.status === 'active' ? 'Active' : 'Inactive'}</td>
            <td><button className="admin-btn" type="button" onClick={() => open(member)}>Edit</button></td>
          </tr>)}</tbody>
        </table>
        {members?.length === 0 && <p className="editor-empty">{query ? 'No accounts match your search.' : 'Your team directory is empty. Add your first member.'}</p>}
      </div>
    </RecordsStatus>
    <dialog className="admin-dialog" ref={dialog} aria-labelledby="account-heading" onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <form key={formVersion} onSubmit={save}>
        <h2 id="account-heading">{editing ? 'Edit team account' : 'Add team member'}</h2>
        <label>Full name<input name="name" required maxLength={120} defaultValue={editing?.name} /></label>
        <label>Email<input name="email" type="email" required maxLength={254} defaultValue={editing?.email} /></label>
        <label>Mobile number<input name="mobile" type="tel" maxLength={24} defaultValue={editing?.mobile} /></label>
        <label>Status<select name="status" defaultValue={editing?.status ?? 'active'}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        <label>Role<select name="role" defaultValue={editing?.role ?? 'user'}><option value="user">User</option><option value="admin">Admin</option></select></label>
        <label>{editing ? 'New password' : 'Password'}<input aria-describedby="account-password-note" name="password" type="password" autoComplete="new-password" required={!editing} minLength={12} maxLength={128} /></label>
        <p id="account-password-note" className="editor-note">{editing ? 'Leave blank to keep the current password.' : 'Use at least 12 characters.'}</p>
        {formError && <p role="alert" className="family-error">{formError}</p>}
        <div className="quick-actions">
          <button type="submit" disabled={busy} className="admin-btn blue"><i className="bi bi-check2-circle" aria-hidden="true" /> {busy ? 'Saving…' : 'Save member'}</button>
          <button type="button" disabled={busy} className="admin-btn" onClick={() => dialog.current.close()}>Cancel</button>
        </div>
      </form>
    </dialog>
  </section>;
}

const inquiryDate = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
});

function InquiryContact({ label, icon, children }) {
  return <div className="inquiry-contact">
    <dt><i className={`bi bi-${icon}`} aria-hidden="true" />{label}</dt>
    <dd>{children}</dd>
  </div>;
}

export function InquiryInbox() {
  const { records, setRecords, load, error } = useRecords('inquiries');
  const [filter, setFilter] = useState('open');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const dialog = useRef(null);
  const current = records?.find((entry) => entry.id === selected);
  const shown = records?.filter((entry) => filter === 'open' ? entry.status !== 'archived' : entry.status === filter);

  useEffect(() => {
    const popup = dialog.current;
    if (selected && popup && !popup.open) popup.showModal();
  }, [selected]);

  function open(entry) {
    setSelected(entry.id);
    setActionError('');
  }

  async function update(status) {
    if (busy || !current) return;
    setBusy(true);
    setActionError('');
    try {
      const { inquiry } = await request('inquiries', 'PATCH', { id: current.id, status });
      setRecords((entries) => entries.map((entry) => entry.id === inquiry.id ? inquiry : entry));
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <section className="admin-panel editor-page directory-page">
    <EditorIntro title="Inquiry inbox" icon="envelope-paper" tone="blue" actions={<button className="admin-btn" type="button" onClick={load}><i className="bi bi-arrow-clockwise" aria-hidden="true" /> Refresh</button>}>
      {records?.filter((entry) => entry.status === 'new').length ?? 0} new inquiries
    </EditorIntro>
    <RecordsStatus records={records} error={error} load={load}>
      <label className="directory-search">Filter inquiries<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="open">Open</option><option value="new">New</option><option value="read">Read</option><option value="archived">Archived</option></select></label>
      <div className="admin-table-scroll editor-table">
        <table className="admin-table">
          <caption className="sr-only">Website inquiries</caption>
          <thead><tr><th>Subject</th><th>Contact</th><th>Location</th><th>Received</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{shown?.map((entry) => <tr key={entry.id}>
            <td><strong>{entry.subject}</strong></td>
            <td>{entry.name}<small className="directory-mobile">{entry.email}</small><small className="directory-mobile">{entry.mobile}</small></td>
            <td>{entry.location}</td><td><time dateTime={entry.createdAt}>{inquiryDate.format(new Date(entry.createdAt))}</time></td>
            <td className="inquiry-status"><span className="role-badge">{entry.status}</span></td>
            <td><button className="admin-btn" type="button" onClick={() => open(entry)}>View inquiry</button></td>
          </tr>)}</tbody>
        </table>
        {shown?.length === 0 && <p className="editor-empty">No inquiries in this view.</p>}
      </div>
    </RecordsStatus>
    <dialog className="admin-dialog inquiry-detail" ref={dialog} aria-labelledby="inquiry-detail-heading"
      onClose={() => setSelected('')} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      {current && <div className="inquiry-detail-layout">
        <header className="inquiry-detail-header">
          <div className="inquiry-detail-top">
            <span className="inquiry-detail-icon"><i className="bi bi-envelope-paper" aria-hidden="true" /></span>
            <span className="inquiry-detail-kind">Website inquiry</span>
            <span className="inquiry-state" data-state={current.status} role="status">{current.status}</span>
            <button className="inquiry-close" aria-label="Close" type="button" disabled={busy} onClick={() => dialog.current.close()}>
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </div>
          <h2 id="inquiry-detail-heading">{current.subject}</h2>
          <p className="inquiry-date"><i className="bi bi-clock" aria-hidden="true" />
            <time dateTime={current.createdAt}>{inquiryDate.format(new Date(current.createdAt))} IST</time>
          </p>
        </header>
        <div className="inquiry-detail-body" tabIndex={0} role="region" aria-label="Contact and message">
          <h3>Contact details</h3>
          <dl className="inquiry-contact-grid">
            <InquiryContact label="From" icon="person">{current.name}</InquiryContact>
            <InquiryContact label="Location" icon="geo-alt">{current.location}</InquiryContact>
            <InquiryContact label="Email" icon="envelope"><a href={'mailto:' + current.email}>{current.email}</a></InquiryContact>
            <InquiryContact label="Mobile" icon="telephone"><a href={'tel:' + current.mobile.replace(/[^+\d]/g, '')}>{current.mobile}</a></InquiryContact>
          </dl>
          <h3>Message</h3>
          <p className="inquiry-message">{current.message}</p>
        </div>
        <footer className="inquiry-detail-footer">
          {actionError && <p className="family-error" role="alert">{actionError}</p>}
          <a className="admin-btn inquiry-reply" href={`mailto:${current.email}?subject=${encodeURIComponent('Re: ' + current.subject)}`}>
            <i className="bi bi-reply" aria-hidden="true" /> Reply by email
          </a>
          {current.status === 'new' && <button className="admin-btn" type="button" disabled={busy} onClick={() => update('read')}>
            <i className="bi bi-check2" aria-hidden="true" /> Mark as read
          </button>}
          <button className="admin-btn" type="button" disabled={busy} onClick={() => update(current.status === 'archived' ? 'read' : 'archived')}>
            <i className={current.status === 'archived' ? 'bi bi-arrow-counterclockwise' : 'bi bi-archive'} aria-hidden="true" />
            {current.status === 'archived' ? 'Reopen' : 'Archive'}
          </button>
        </footer>
      </div>}
    </dialog>
  </section>;
}

export function FarmInquiry() {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function send(event) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = event.currentTarget;
    setBusy(true);
    setResult(null);
    try {
      await request('inquiry', 'POST', Object.fromEntries(new FormData(form)));
      form.reset();
      setResult({ sent: true, text: 'तुमचा संदेश मिळाला. Our farm team will get back to you.' });
    } catch (err) {
      setResult({ sent: false, text: err.message });
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <section className="container section farm-inquiry" id="inquiry" aria-labelledby="farm-inquiry-title">
    <div className="farm-inquiry-copy">
      <span className="farm-inquiry-icon" aria-hidden="true"><i className="bi bi-envelope-paper" /></span>
      <h2 id="farm-inquiry-title">शेतीबद्दल चौकशी करा</h2>
      <p>द्राक्षे, इतर पिके किंवा शेताला भेट देण्याबद्दल प्रश्न असल्यास आम्हाला लिहा.</p>
    </div>
    <form onSubmit={send}>
      <label>नाव <span lang="en">Full name</span><input name="name" required maxLength={120} autoComplete="name" /></label>
      <label>ईमेल <span lang="en">Email</span><input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
      <label>मोबाईल <span lang="en">Mobile</span><input name="mobile" type="tel" required maxLength={24} autoComplete="tel" /></label>
      <label>ठिकाण <span lang="en">Location</span><input name="location" required maxLength={160} placeholder="गाव किंवा शहर" /></label>
      <label className="farm-inquiry-wide">विषय <span lang="en">Subject</span><input name="subject" required maxLength={150} /></label>
      <label className="farm-inquiry-wide">संदेश <span lang="en">Message</span><textarea name="message" rows={4} required maxLength={2000} /></label>
      <label hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      <p className="farm-inquiry-wide">तुमची संपर्क माहिती फक्त या चौकशीला उत्तर देण्यासाठी वापरली जाईल.</p>
      <button type="submit" className="pill primary" disabled={busy}><i className="bi bi-send" aria-hidden="true" /> {busy ? 'पाठवत आहोत…' : 'चौकशी पाठवा'}</button>
      {result && <p className="farm-inquiry-wide inquiry-feedback" role={result.sent ? 'status' : 'alert'}>{result.text}</p>}
    </form>
  </section>;
}
