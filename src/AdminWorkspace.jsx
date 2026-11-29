import { useEffect, useRef, useState } from 'react';
import { showDashboardToast, confirmDashboardAction } from './dashboardToast.js';
import FamilyBackup from './FamilyBackup.jsx';
import EditorIntro from './EditorIntro.jsx';
import TaskCalendar, {formatTaskDay, taskDayKey} from './TaskCalendar.jsx';
import './settings.css';
import { ProfileAvatar } from './ProfileAvatar.jsx';
import { imageTypes } from './mediaUpload.js';
import { notificationStyles, playNotificationSound, setSoundEnabled, soundEnabled, unlockNotificationAudio } from './dashboardSound.js';

/* =========================================================
   Constants
   ========================================================= */
const STORAGE_KEY = 'farm-workspace-v1';
const NOTIFICATION_LIMIT = 50;
const BACKUP_FORMAT = 'aishwary-workspace-v1';

/* FIX #3 — factory so DEFAULT_STATE is never returned by reference */
const createDefaultState = () => ({
  profile: { name: 'Akash Jadhav', bio: '', photo: '' },
  tasks: [],
  notifications: [],
});
const DEFAULT_STATE = createDefaultState();

/* =========================================================
   Validation predicates — shared by readWorkspace & previewFile
   FIX #2 — one source of truth, strict inner-field checks
   ========================================================= */
const isTask = (t) =>
  t &&
  typeof t.id === 'string' &&
  typeof t.title === 'string' &&
  typeof t.date === 'string' &&
  typeof t.done === 'boolean';

const isNotification = (n) =>
  n &&
  typeof n.id === 'string' &&
  typeof n.text === 'string' &&
  typeof n.read === 'boolean' &&
  Number.isFinite(Date.parse(n.time));

/* FIX #1 — hardened photo validator (length first, strict base64) */
const safeProfilePhoto = (value) => {
  if (typeof value !== 'string' || value.length <= 22 || value.length > 900_000) return '';
  return /^data:image\/(?:jpeg|png|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    ? value
    : '';
};

/* =========================================================
   Storage normalization
   ========================================================= */
function readWorkspace() {
  if (typeof window === 'undefined') return createDefaultState();
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!parsed || typeof parsed !== 'object') return createDefaultState();
    return {
      profile: {
        name:
          typeof parsed.profile?.name === 'string' && parsed.profile.name.trim()
            ? parsed.profile.name
            : DEFAULT_STATE.profile.name,
        bio: typeof parsed.profile?.bio === 'string' ? parsed.profile.bio : '',
        photo: safeProfilePhoto(parsed.profile?.photo),
      },
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks.filter(isTask) : [],
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications.filter(isNotification).slice(0, NOTIFICATION_LIMIT)
        : [],
    };
  } catch {
    return createDefaultState();
  }
}

/* FIX #3 (cont.) — tiny UUID fallback for insecure contexts */
function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/* FIX #9 — Marathi-first date formatting with graceful fallback */
function formatTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown time';
  try {
    return date.toLocaleString('mr-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return date.toLocaleString(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}

/* =========================================================
   useWorkspace
   ========================================================= */
export function useWorkspace() {
  const [data, setData] = useState(readWorkspace);
  const [error, setError] = useState('');
  const dataRef = useRef(data);
  dataRef.current = data;

  /* FIX #4 — keep dataRef in sync on cross-tab storage updates */
  useEffect(() => {
    function onStorage(event) {
      if (event.key !== STORAGE_KEY) return;
      const next = readWorkspace();
      dataRef.current = next;
      setData(next);
    }
    function recordAlert({ detail }) {
      const previous = dataRef.current;
      const next = {
        ...previous,
        notifications: [{
          id: newId(), text: detail.title, kind: detail.kind,
          actor: detail.kind === 'netlify' ? 'Netlify' : previous.profile.name,
          time: new Date().toISOString(), read: false,
        }, ...previous.notifications].slice(0, NOTIFICATION_LIMIT),
      };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        dataRef.current = next;
        setData(next);
      } catch {
        setError('Unable to save notifications to browser storage.');
      }
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener('dashboard-notification', recordAlert);
    window.addEventListener('pointerdown', unlockNotificationAudio, true);
    window.addEventListener('keydown', unlockNotificationAudio, true);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('dashboard-notification', recordAlert);
      window.removeEventListener('pointerdown', unlockNotificationAudio, true);
      window.removeEventListener('keydown', unlockNotificationAudio, true);
    };
  }, []);

  /* update() — accepts value OR prev=>value */
  function update(nextOrFn, successTitle = 'Changes saved', kind = 'save') {
    const prev = dataRef.current;
    const next = typeof nextOrFn === 'function' ? nextOrFn(prev) : nextOrFn;
    if (!next || typeof next !== 'object') return false;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setError('');
      dataRef.current = next;
      setData(next);
      void showDashboardToast('success', successTitle, { kind, record: false });
      return true;
    } catch {
      setError('Unable to save to browser storage.');
      void showDashboardToast('error', 'Unable to save changes');
      return false;
    }
  }

  /* FIX #5 — record actor from merged profile, not stale prev */
  /* FIX #8 — accept function form so callers can map from latest state */
  function save(valuesOrFn, message) {
    const kind = /removed|deleted/i.test(message) ? 'delete' : /edited|updated|reopened|completed/i.test(message) ? 'edit' : 'save';
    return update((prev) => {
      const values =
        typeof valuesOrFn === 'function' ? valuesOrFn(prev) : valuesOrFn;
      const next = { ...prev, ...values };
      const actor = next.profile?.name ?? prev.profile?.name ?? 'Unknown';
      return {
        ...next,
        notifications: [
          {
            id: newId(),
            text: message,
            kind,
            actor,
            time: new Date().toISOString(),
            read: false,
          },
          ...prev.notifications,
        ].slice(0, NOTIFICATION_LIMIT),
      };
    }, message, kind);
  }

  return { data, update, save, error };
}

/* =========================================================
   Shared headings
   ========================================================= */
const TITLES = {
  profile: 'My profile',
  tasks: 'Farm tasks',
  settings: 'Settings',
  notifications: 'Notifications',
};

/* =========================================================
   SettingsPanel
   ========================================================= */
function SettingsPanel({ workspace, navigate }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [restoring, setRestoring] = useState(false);

  async function previewFile(file) {
    setPreview(null);
    setError('');
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      const raw = backup?.workspace;
      if (
        backup?.format !== BACKUP_FORMAT ||
        typeof raw?.profile?.name !== 'string' ||
        typeof raw.profile.bio !== 'string' ||
        !Array.isArray(raw.tasks) ||
        !Array.isArray(raw.notifications) ||
        !raw.tasks.every(isTask) ||
        !raw.notifications.every(isNotification)
      ) {
        throw new Error('invalid');
      }
      /* FIX #10 — sanitize photo through safeProfilePhoto before accepting */
      setPreview({
        profile: {
          name: raw.profile.name.trim() || DEFAULT_STATE.profile.name,
          bio: raw.profile.bio,
          photo: safeProfilePhoto(raw.profile.photo),
        },
        tasks: raw.tasks,
        notifications: raw.notifications.slice(0, NOTIFICATION_LIMIT),
      });
    } catch {
      setError('Select a valid Aishwary workspace backup.');
    }
  }

  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify({ format: BACKUP_FORMAT, workspace: workspace.data }, null, 2)],
        { type: 'application/json' }
      )
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'aishwary-workspace.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function restore() {
    if (!preview || restoring) return;
    const ok = await confirmDashboardAction(
      'Replace the profile, tasks and notifications in this browser?'
    );
    if (!ok) return;
    setRestoring(true);
    try {
      if (workspace.update(preview, 'Workspace restored')) setPreview(null);
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="settings-summary">
      <article className="settings-data-card">
        <h3><i className="bi bi-box-arrow-down" aria-hidden="true" /> Workspace backup</h3>
        <p>
          Export this browser’s profile, tasks and notifications. Public website
          content has a separate JSON export in its editor.
        </p>
        <button className="admin-btn" type="button" onClick={download}>
          <i className="bi bi-download" aria-hidden="true" /> Download workspace backup
        </button>
        <label className="settings-upload">
          Preview a backup
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files[0];
              e.target.value = '';
              void previewFile(file);
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {preview && (
          <div className="settings-preview">
            <strong>Ready to restore</strong>
            <p>
              {preview.profile.name} · {preview.tasks.length} tasks ·{' '}
              {preview.notifications.length} notifications
            </p>
            <button
              className="admin-btn blue"
              type="button"
              disabled={restoring}
              onClick={() => void restore()}
            >
              {restoring ? 'Restoring…' : 'Restore this backup'}
            </button>{' '}
            <button
              className="admin-btn"
              type="button"
              disabled={restoring}
              onClick={() => setPreview(null)}
            >
              Cancel
            </button>
          </div>
        )}
      </article>

      <FamilyBackup />

      <article className="settings-info-card">
        <h3><i className="bi bi-shield-lock" aria-hidden="true" /> Sign-in</h3>
        <p>
          This site uses its existing administrator sign-in. Password recovery is
          not configured for this account.
        </p>
      </article>

      <article className="settings-info-card">
        <h3><i className="bi bi-person-circle" aria-hidden="true" /> Profile</h3>
        <p>
          Update your dashboard photo, display name and profile note.
          These settings are saved in this browser.
        </p>
        <button className="admin-btn" type="button" onClick={()=>navigate('profile')}><i className="bi bi-person" aria-hidden="true" /> Open profile</button>
      </article>

      <article className="settings-info-card">
        <h3><i className="bi bi-cloud-arrow-up" aria-hidden="true" /> Browser saves &amp; publishing</h3>
        <p>
          Connect GitHub and the project folder under Save destinations in a website editor. A single Save keeps the browser draft and updates the connected destinations.
        </p>
        <button className="admin-btn" type="button" onClick={()=>navigate('hero')}><i className="bi bi-pencil-square" aria-hidden="true" /> Open homepage editor</button>
      </article>
    </div>
  );
}

/* =========================================================
   ProfileForm
   ========================================================= */
function ProfileForm({ data, save }) {
  const [error, setError] = useState('');
  const [photoDraft, setPhotoDraft] = useState(null);
  const [reading, setReading] = useState(false);
  const readingRef = useRef(false);

  /* FIX #6 — controlled inputs so external updates reflect immediately */
  const [name, setName] = useState(data.profile?.name ?? '');
  const [bio, setBio] = useState(data.profile?.bio ?? '');

  /* If profile changes externally (cross-tab), sync the form */
  useEffect(() => {
    setName(data.profile?.name ?? '');
    setBio(data.profile?.bio ?? '');
    setPhotoDraft(null);
  }, [data.profile?.name, data.profile?.bio]);

  const photo = photoDraft ?? data.profile?.photo ?? '';

  /* FIX #7 — mirror `reading` in a ref for synchronous guard */
  function setReadingSafe(value) {
    readingRef.current = value;
    setReading(value);
  }

  async function uploadPhoto(file) {
    if (!file) return;
    setError('');
    if (!imageTypes.includes(file.type) || !file.size || file.size > 8 * 1024 * 1024) {
      setError('Choose a JPG, PNG, WebP or AVIF photo up to 8 MB.');
      return;
    }
    setReadingSafe(true);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const size = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 384;
      canvas.getContext('2d').drawImage(
        image,
        (image.naturalWidth - size) / 2,
        (image.naturalHeight - size) / 2,
        size,
        size,
        0,
        0,
        384,
        384
      );
      const next = safeProfilePhoto(canvas.toDataURL('image/webp', 0.86));
      if (!next) throw new Error('Invalid image');
      setPhotoDraft(next);
      playNotificationSound('upload');
    } catch {
      setError('This photo could not be opened. Choose a different image.');
    } finally {
      URL.revokeObjectURL(url);
      setReadingSafe(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    if (readingRef.current) return;
    const cleanName = name.trim();
    const cleanBio = bio.trim();
    if (!cleanName) {
      setError('Enter your display name.');
      return;
    }
    setError('');
    if (save({ profile: { name: cleanName, bio: cleanBio, photo: photo || '' } }, 'Profile updated')) {
      setPhotoDraft(null);
    }
  }

  return (
    <form className="profile-form" onSubmit={submit} noValidate>
      <div className="profile-cover">
        <img
          src={`${import.meta.env.BASE_URL}assets/Logo/AishwaryBanner.png`}
          alt="Aishwary Farms vineyard banner"
        />
      </div>

      <div className="profile-identity">
        {/* FIX #15 — eager load for the primary avatar */}
        <ProfileAvatar
          name={data.profile?.name}
          photo={photo}
          className="profile-avatar"
          loading="eager"
        />
        <div className="profile-identity-text">
          <h3>{name.trim() || data.profile?.name}</h3>
          <p>Dashboard profile</p>
        </div>
      </div>

      {/* FIX #7 — fieldset disables ALL controls during photo processing */}
      <fieldset className="profile-form-fields" disabled={reading}>
        <div className="profile-photo-actions">
          <label>
            <i className="bi bi-camera" aria-hidden="true" /> Profile photo
            <input
              type="file"
              accept={imageTypes.join(',')}
              onChange={(event) => {
                const file = event.target.files[0];
                event.target.value = '';
                void uploadPhoto(file);
              }}
            />
          </label>
          {photo && (
            <button className="admin-btn" type="button" onClick={() => setPhotoDraft('')}>
              Remove photo
            </button>
          )}
        </div>

        <label className="profile-form-row">
          Display name
          <input
            name="name"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label className="profile-form-row">
          About you
          <textarea
            name="bio"
            maxLength={500}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
        </label>

        {error && <p role="alert">{error}</p>}

        <button className="admin-btn blue" type="submit">
          {reading ? 'Preparing photo…' : 'Save profile'}
        </button>
      </fieldset>

      <p>Display settings do not change your login credentials.</p>
    </form>
  );
}

/* =========================================================
   TasksPanel
   ========================================================= */
function TasksPanel({ data, save }) {
  const [error, setError] = useState('');
  const [selected,setSelected] = useState('');
  const [filter,setFilter] = useState('all');
  const today = taskDayKey(new Date());
  const completed = task => task.done || task.status === 'completed';
  const overdue = task => !completed(task) && task.date && task.date < today;
  const counts = new Map();
  data.tasks.forEach(task=>counts.set(task.date,(counts.get(task.date) || 0)+1));
  const visible = data.tasks.filter(task => (!selected || task.date === selected) &&
    (filter==='all' || (filter==='open' && !completed(task)) || (filter==='done' && completed(task)) || (filter==='overdue' && overdue(task))));

  function addTask(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get('title') ?? '').trim();
    const date = String(form.get('date') ?? '');
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Enter a task title and valid due date.');
      return;
    }
    setError('');
    const status = String(form.get('status') || 'pending');
    const saved = save(
      (prev) => ({
        tasks: [
          ...prev.tasks,
          {
            id: newId(),
            title,
            date,
            done: status === 'completed',
            status,
            priority: String(form.get('priority') || 'Normal'),
            assignee: String(form.get('assignee') || '').trim(),
          },
        ],
      }),
      'New farm task added'
    );
    if (saved) {
      event.currentTarget.reset();
      setSelected('');
      setFilter('all');
    }
  }

  /* FIX #8 — all mutations use prev=> to avoid stale-closure clobber */
  const toggleDone = (task) =>
    save(
      (prev) => ({
        tasks: prev.tasks.map((t) =>
          t.id === task.id
            ? { ...t, done: !t.done, status: !t.done ? 'completed' : 'pending' }
            : t
        ),
      }),
      task.done ? `Task reopened: ${task.title}` : `Task completed: ${task.title}`
    );

  const updateStatus = (task, status) =>
    save(
      (prev) => ({
        tasks: prev.tasks.map((t) =>
          t.id === task.id ? { ...t, status, done: status === 'completed' } : t
        ),
      }),
      'Task status updated'
    );

  const removeTask = async (task) => {
    if (!(await confirmDashboardAction(`Delete "${task.title}"?`))) return;
    save((prev) => ({ tasks: prev.tasks.filter((t) => t.id !== task.id) }), 'Task removed');
  };

  return (
    <div className="task-workspace">
      <dl className="task-summary">
        {[
          ['Total tasks', data.tasks.length, 'list-task', 'blue'],
          ['Open', data.tasks.filter(task => !completed(task)).length, 'hourglass-split', 'amber'],
          ['Completed', data.tasks.filter(completed).length, 'check2-circle', 'green'],
          ['Overdue', data.tasks.filter(overdue).length, 'exclamation-circle', 'rose'],
        ].map(([label, total, icon, tone]) => <div key={label} data-tone={tone}>
          <dt><i className={`bi bi-${icon} task-mark`} aria-hidden="true" />{label}</dt><dd>{total}</dd>
        </div>)}
      </dl>
      <div className="task-workspace-grid">
        <form className="task-form task-card" onSubmit={addTask}>
          <header className="task-card-heading"><i className="bi bi-pencil-square task-mark" aria-hidden="true" /><h3>New farm task</h3></header>
          <div className="task-fields">
            <label className="task-title-field">Task<input name="title" required maxLength={200} placeholder="e.g. Check vineyard irrigation" /></label>
            <label>Due date<input name="date" type="date" required /></label>
            <label>Assigned to<input name="assignee" maxLength={100} placeholder="Optional name" /></label>
            <label>
              Priority
              <select name="priority" defaultValue="Normal">
                <option>Low</option>
                <option>Normal</option>
                <option>High</option>
              </select>
            </label>
            <label>
              Status
              <select name="status" defaultValue="pending">
                <option value="pending">Pending</option>
                <option value="in-progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
            </label>
          </div>
          {error && <p className="task-form-error" role="alert">{error}</p>}
          <button className="admin-btn blue" type="submit">
            <i className="bi bi-plus-lg" aria-hidden="true" /> Add task
          </button>
        </form>
        <TaskCalendar counts={counts} selected={selected} onSelect={setSelected} />
      </div>
      <section className="task-card task-table-card" aria-labelledby="task-list-title">
        <header className="task-list-heading">
          <div className="task-card-heading">
            <i className="bi bi-list-check task-mark" aria-hidden="true" />
            <div><h3 id="task-list-title">Task list</h3><small aria-live="polite">{visible.length} of {data.tasks.length} shown</small></div>
          </div>
          <label>Filter status<select value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">All statuses</option><option value="open">Open</option><option value="done">Completed</option><option value="overdue">Overdue</option></select></label>
        </header>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <caption className="sr-only">Farm tasks</caption>
            <thead>
              <tr>
                <th>Completed</th>
                <th>Task</th>
                <th>Assigned to</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Due date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((task) => (
                <tr key={task.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={task.done}
                      aria-label={
                        task.done
                          ? `Mark "${task.title}" incomplete`
                          : `Mark "${task.title}" complete`
                      }
                      onChange={() => toggleDone(task)}
                    />
                  </td>
                  <td><strong>{task.title}</strong></td>
                  <td>{task.assignee || 'Unassigned'}</td>
                  <td>
                    <span className="task-priority" data-priority={task.priority}>{task.priority || 'Normal'}</span>
                  </td>
                  <td>
                    <select
                      aria-label={`Status for ${task.title}`}
                      value={
                        task.done
                          ? 'completed'
                          : task.status === 'in-progress'
                          ? 'in-progress'
                          : 'pending'
                      }
                      onChange={(e) => updateStatus(task, e.target.value)}
                    >
                      <option value="pending">Pending</option>
                      <option value="in-progress">In progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </td>
                  <td><time dateTime={task.date}>{task.date ? formatTaskDay(task.date) : '—'}</time>{overdue(task) && <small className="task-overdue">Overdue</small>}</td>
                  <td>
                    <button className="admin-btn" type="button" onClick={() => void removeTask(task)}>
                      <i className="bi bi-trash3" aria-hidden="true" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <div className="task-empty"><i className="bi bi-clipboard-check task-mark" aria-hidden="true" /><p>{data.tasks.length ? 'No tasks match this date or status.' : 'No tasks yet. Add your first farm task above.'}</p></div>
        )}
      </section>
    </div>
  );
}

/* =========================================================
   NotificationsPanel
   ========================================================= */
function NotificationsPanel({ data, update }) {
  const [filter, setFilter] = useState('All');
  const [sound, setSound] = useState(soundEnabled);

  const rows = data.notifications
    .filter((n) => filter === 'All' || n.read === (filter === 'Read'))
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

  const markAllRead = () => {
    const unreadCount = data.notifications.filter((n) => !n.read).length;
    if (!unreadCount) return; // FIX #12 — no-op toast avoidance
    update(
      (prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read: true })),
      }),
      'All notifications marked read'
    );
  };

  const toggleRead = (n) =>
    update(
      (prev) => ({
        ...prev,
        notifications: prev.notifications.map((item) =>
          item.id === n.id ? { ...item, read: !item.read } : item
        ),
      }),
      n.read ? 'Notification marked unread' : 'Notification marked read'
    );

  return (
    <div className="editor-page notification-editor">
      <EditorIntro title="Notification inbox" icon="bell" tone="amber" actions={
        <div className="quick-actions"><button className="admin-btn" type="button" aria-pressed={sound} onClick={() => {
          setSoundEnabled(!sound);
          setSound(!sound);
        }}>
          <i className={`bi ${sound ? 'bi-volume-up' : 'bi-volume-mute'}`} aria-hidden="true" /> Notification sound
        </button><button className="admin-btn" type="button" disabled={!data.notifications.some(item=>!item.read)} onClick={markAllRead}>
          <i className="bi bi-check2-all" aria-hidden="true" /> Mark all read
        </button></div>}>
        {data.notifications.filter(item=>!item.read).length} unread · {data.notifications.length} total
      </EditorIntro>

      <label className="directory-search">
        Filter notifications
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option>All</option>
          <option>Unread</option>
          <option>Read</option>
        </select>
      </label>

      <div className="admin-table-scroll editor-table">
        <table className="admin-table">
          <caption className="sr-only">Workspace notifications</caption>
          <thead>
            <tr>
              <th>Notification</th>
              <th>User</th>
              <th>Date &amp; time</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((n) => {
              const kind = Object.hasOwn(notificationStyles, n.kind) ? n.kind : 'info';
              const { icon, label } = notificationStyles[kind];
              return (
              <tr key={n.id}>
                <td><div className={`notification-cell notice-${kind}`}>
                  <span className="notification-symbol"><i className={`bi bi-${icon}`} aria-hidden="true" /></span>
                  <div><small>{label}</small><div>{n.text}</div></div>
                </div></td>
                <td>{n.actor || '—'}</td>
                <td>{formatTime(n.time)}</td>
                <td><span className={`editor-status ${n.read?'':'is-unread'}`}>{n.read ? 'Read' : 'Unread'}</span></td>
                <td>
                  <button className="admin-btn" type="button" onClick={() => toggleRead(n)}>
                    Mark {n.read ? 'unread' : 'read'}
                  </button>
                </td>
              </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={5}><p className="editor-empty"><i className="bi bi-bell-slash" aria-hidden="true" /> No notifications to show.</p></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
   WorkspacePage
   ========================================================= */
export function WorkspacePage({ section, workspace, navigate }) {
  const { data, save, update, error } = workspace;
  const title = TITLES[section] ?? 'Workspace';

  /* FIX #14 — guard against unknown sections */
  if (!(section in TITLES)) {
    return (
      <section className="admin-panel">
        <h2>Unknown section</h2>
        <p>The requested workspace section does not exist.</p>
      </section>
    );
  }

  return (
    <section className="admin-panel">
      {section !== 'notifications' && <h2>{title}</h2>}
      {!['settings','notifications'].includes(section) && <p className="workspace-note">Saved on this browser.</p>}
      {error && <p role="alert">{error}</p>}

      {section === 'settings' && <SettingsPanel workspace={workspace} navigate={navigate} />}
      {section === 'profile' && <ProfileForm data={data} save={save} />}
      {section === 'tasks' && <TasksPanel data={data} save={save} />}
      {section === 'notifications' && <NotificationsPanel data={data} update={update} />}
    </section>
  );
}

/* =========================================================
   DashboardCharts
   ========================================================= */
const RING_COLORS = { vineyard: 'var(--brand, #4f46e5)', other: 'var(--accent, #14b8a6)' };
const BAR_COLORS = [
  'var(--brand, #4f46e5)',
  'var(--violet, #7c3aed)',
  'var(--accent, #14b8a6)',
  'var(--coral, #f97316)',
];

export function DashboardCharts({ content }) {
  /* FIX #16 — tolerate missing/non-array acres */
  const acres = Array.isArray(content?.hero?.acres) ? content.hero.acres : [];
  const total = Number(acres[0]) || 0;
  const grapes = Number(acres[1]) || 0;
  const other = Number(acres[2]) || 0;

  const denominator = total || grapes + other;
  const percentage = denominator
    ? Math.min(100, Math.max(0, (grapes / denominator) * 100))
    : 0;

  /* FIX #17 — tolerate missing gallery */
  const gallery = Array.isArray(content?.gallery) ? content.gallery : [];
  const maxItems = Math.max(1, ...gallery.map((g) => g?.items?.length ?? 0));

  return (
    <div className="dashboard-charts">
      <section className="admin-panel">
        <div className="panel-heading">
          <h2>Land distribution</h2>
          <span className="role-badge">Farm overview</span>
        </div>
        <div className="land-content">
          <div
            className="land-ring"
            role="img"
            aria-label={`Vineyard ${grapes} acres, other crops ${other} acres, total ${total} acres`}
            style={{
              background: `conic-gradient(${RING_COLORS.vineyard} 0 ${percentage}%, ${RING_COLORS.other} ${percentage}% 100%)`,
            }}
          >
            <div>
              <strong>{total}</strong>
              <span>Total acres</span>
            </div>
          </div>
          <div>
            <p>
              <i className="blue-dot" aria-hidden="true" />
              Vineyard <b>{grapes} acres</b>
            </p>
            <p>
              <i className="green-dot" aria-hidden="true" />
              Other crops <b>{other} acres</b>
            </p>
          </div>
        </div>
      </section>

      <section className="admin-panel">
        <h2>Media by collection</h2>
        <p className="workspace-note">Actual photos and videos in each collection</p>
        {gallery.length ? (
          <div className="collection-bars" role="img" aria-label="Media count by collection">
            {gallery.map((g, i) => {
              const count = g?.items?.length ?? 0;
              return (
                <div key={g?.id ?? i}>
                  <strong>{count}</strong>
                  <div
                    style={{
                      height: `${Math.max(3, (count / maxItems) * 130)}px`,
                      background: BAR_COLORS[i % BAR_COLORS.length],
                    }}
                  />
                  <span>{g?.label ?? 'Untitled'}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty-directory">No collections yet. Add one from the gallery section.</p>
        )}
      </section>
    </div>
  );
}
