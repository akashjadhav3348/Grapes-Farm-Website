import { useEffect, useMemo, useRef, useState } from 'react';
import AdminLayout from './AdminLayout.jsx';
import CropCreate from './CropCreate.jsx';
import EditorIntro from './EditorIntro.jsx';
import { HomepageNoticeEditor } from './HomepageNotice.jsx';
import { RichDescription, RichTextEditor } from './RichText.jsx';
import SaveDestinations from './SaveDestinations.jsx';
import GalleryLibrary, { GalleryUpload } from './GalleryLibrary.jsx';
import { preparePublication, publishToGitHub, publishingTarget } from './githubPublish.js';
import { saveProjectFolder } from './projectFolderSave.js';
import { readMedia, videoTypes } from './mediaUpload.js';
import { planMediaDeletion } from './mediaReferences.js';
import { familyData } from './localFamily.js';
import { FarmRegister } from './FarmRegister.jsx';
import NetlifyActivity from './NetlifyActivity.jsx';
import { deploymentSaveStatus, useNetlifyAlerts } from './netlifyAlerts.js';
import AdminOverview, { TeamDirectory } from './AdminOverview.jsx';
import { useWorkspace, WorkspacePage } from './AdminWorkspace.jsx';
import { InquiryInbox, TeamAccounts } from './WorkspaceAccounts.jsx';
import FamilyManager, { generationsFor } from './FamilyManager.jsx';
import { dashboardText } from './dashboardText.js';
import { showDashboardToast, confirmDashboardAction } from './dashboardToast.js';
import { playNotificationSound } from './dashboardSound.js';
import {
  browserChannel, browserContent, browserContentSavedAt, browserSaveFolder, contentFile,
  initialContent, parseContent, photoTypes, photoSource,
} from './content.js';
import './homepage-editor.css';
const mediaDeleteToast = { timer: 1000 };
const mediaTrashToast = { ...mediaDeleteToast, kind: 'delete', sound: 'trash' };

const input = 'w-full min-w-0 rounded-xl border border-emerald-900/15 bg-white px-3 py-2.5 text-sm';
const action = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-900/15 bg-white px-3 py-2 text-sm font-bold hover:bg-emerald-50';
const primary = 'inline-flex min-h-11 items-center justify-center rounded-xl border-0 bg-indigo-700 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-800';
const card = 'rounded-2xl border border-emerald-900/10 bg-white p-4 shadow-sm sm:p-6';
const accept = photoTypes.join(',');

function formatSavedAt(value, lang) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(lang === 'mr' ? 'mr-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const sections = [
  ['overview', 'Overview'], ['hero', 'Homepage'], ['farm', 'Farm'],
  ['crops', 'Crops'], ['gallery', 'Gallery'], ['family-tree', 'Family tree'],
  ['members', 'Members'], ['team', 'Team directory'], ['tasks', 'Tasks & calendar'],
  ['notifications', 'Notifications'], ['inquiries', 'Inquiries'], ['activity', 'Netlify activity'],
  ['profile', 'My profile'], ['settings', 'Settings'],
  ['visit', 'Contact'],
];

/* CHANGE #1 — expanded so every section is deep-linkable */
const ROUTES = {
  overview: '/admin',
  'family-tree': '/admin/family-tree',
  members: '/admin/members',
  profile: '/admin/profile',
  settings: '/admin/settings',
  tasks: '/admin/tasks',
  notifications: '/admin/notifications',
  inquiries: '/admin/inquiries',
  team: '/admin/team',
  activity: '/admin/activity',
  hero: '/admin/hero',
  farm: '/admin/farm',
  crops: '/admin/crops',
  gallery: '/admin/gallery',
  visit: '/admin/visit',
};

function sectionFromLocation() {
  const path = window.location.pathname.replace(/\/$/, '') || '/admin';
  if (path === '/admin/family') return 'family-tree';
  const match = Object.entries(ROUTES).find(([, value]) => value === path);
  return match ? match[0] : 'overview';
}

function Field({ label, value, onChange, multiline = false, className = '', required = false, type = 'text', icon }) {
  const Element = multiline ? 'textarea' : 'input';
  const symbol = icon ?? (multiline ? 'card-text' : type === 'number' ? 'hash' : 'type');
  return (
    <label className={`editor-icon-field grid min-w-0 gap-1.5 text-sm font-bold ${className}`}>
      <span className="editor-field-label"><i className={`bi bi-${symbol}`} aria-hidden="true" />{label}</span>
      <Element
        className={input}
        rows={multiline ? 3 : undefined}
        required={required}
        type={multiline ? undefined : type}
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' ? 'any' : undefined}
        maxLength={multiline ? 5000 : 200}
        value={value}
        onChange={(event) => {
          event.target.setCustomValidity(required && !event.target.value.trim() ? 'Enter a value.' : '');
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

function Upload({ onUpload, multiple = false, label = 'फोटो बदला', allowVideo = false }) {
  return (
    <label className={`${action} dashboard-upload-action cursor-pointer focus-within:outline-2`}>
      <i className="bi bi-cloud-arrow-up" aria-hidden="true" />
      {label}
      <input
        type="file"
        accept={allowVideo ? [...photoTypes, ...videoTypes].join(',') : accept}
        multiple={multiple}
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files);
          event.target.value = '';
          if (files.length) onUpload(files);
        }}
      />
    </label>
  );
}

function Remove({ onClick, label = 'काढा' }) {
  return <button className={`${action} text-rose-800`} type="button" onClick={async () => {
    if (await confirmDashboardAction('Remove this item from the current draft? Save the editor to keep this change.')) onClick();
  }}>{label}</button>;
}

const toDataURL = file => readMedia(file);

function replaceAt(items, index, value) {
  return items.map((item, position) => (position === index ? value : item));
}

function storedTheme() {
  try {
    return window.localStorage.getItem('family-admin-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

let hasDisplayedFamilyOverview = false;

function FamilyOverview({ content, navigate, tasks, notifications, profileName, lang }) {
  const [family, setFamily] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let delayTimer;
    const shouldDelay = !hasDisplayedFamilyOverview;
    const started = performance.now();

    async function load() {
      setLoading(true);
      setError('');
      try {
        const response = await familyData({ cache: 'no-store', signal: controller.signal });
        const result = await response.json().catch(() => null);
        if (!response.ok) throw new Error(result?.message || 'Family data could not be loaded.');
        if (active) setFamily(result);
      } catch (loadError) {
        if (active && loadError.name !== 'AbortError') setError(loadError.message);
      } finally {
        if (!active) return;
        const remaining = shouldDelay ? Math.max(0, 2000 - (performance.now() - started)) : 0;
        delayTimer = window.setTimeout(() => {
          if (!active) return;
          hasDisplayedFamilyOverview = true;
          setLoading(false);
        }, remaining);
      }
    }
    void load();
    return () => {
      active = false;
      window.clearTimeout(delayTimer);
      controller.abort();
    };
  }, [reload]);

  if (loading) return <section className="dashboard-loading" aria-live="polite">
    <header className="overview-welcome">
      <div><span className="overview-eyebrow">CONTROL CENTER</span><h1 id="admin-title">Welcome back, {profileName}</h1><p>Loading your live farm and family data…</p></div>
      <span className="overview-live"><i /> Live workspace</span>
    </header>
    <div className="dashboard-loading-hero" />
    <div className="dashboard-loading-kpis">{Array.from({ length: 6 }, (_, index) => <span key={index} />)}</div>
    <div className="dashboard-loading-panels"><span /><span /></div>
  </section>;
  if (error) return (
    <section className="admin-panel family-overview-error">
      <h1 id="admin-title">Welcome back, {profileName}</h1>
      <h2>Family overview unavailable</h2>
      <p role="alert">{error}</p>
      <button className="admin-btn blue" type="button" onClick={() => setReload((value) => value + 1)}>Try again</button>
    </section>
  );

  const members = family?.members ?? [];
  const generations = members.length ? generationsFor(members) : [];
  return <AdminOverview
    content={content}
    navigate={navigate}
    members={members}
    generations={generations}
    tasks={tasks}
    notifications={notifications}
    profileName={profileName}
    lang={lang}
  />;
}

export default function Admin({ content, onChange, ready, lang, user, onLogout, logoutError }) {
  const t = (value) => dashboardText(lang, value);
  const [section, setSection] = useState(sectionFromLocation);
  const [selectedMemberId, setSelectedMemberId] = useState(
    () => new URLSearchParams(window.location.search).get('member') || ''
  );
  const workspace = useWorkspace();
  const deviceWorkspace = user?.role !== 'admin';
  const [netlifyAlert, dismissNetlifyAlert, netlifyDeployment] = useNetlifyAlerts(!deviceWorkspace);
  const accountOwner = user?.id === 'owner';
  const dashboardName = !deviceWorkspace && !accountOwner ? user.name : workspace.data.profile.name;
  const [navSearch, setNavSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState(storedTheme);
  const [themeWarning, setThemeWarning] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState('');
  const [folder, setFolder] = useState(null);
  const [githubConnected, setGitHubConnected] = useState(false);
  const [saveResults, setSaveResults] = useState(null);
  const githubToken = useRef('');
  const saving = useRef(false);
  const publishedSave = useRef(null);
  const [galleryIndex, setGalleryIndex] = useState(0);

  /* CHANGE #2 — safe clamp: -1 only when gallery is empty, and group is checked */
  const groupIndex = content.gallery.length
    ? Math.min(galleryIndex, content.gallery.length - 1)
    : -1;
  const group = groupIndex >= 0 ? content.gallery[groupIndex] : null;

  const patch = (values) => onChange((current) => ({ ...current, ...values }));
  const set = (key, value) => patch({ [key]: value });
  const field = (sectionName, key, value) => onChange((current) => ({
    ...current,
    [sectionName]: { ...current[sectionName], [key]: value },
  }));

  /* CHANGE #3 — route paths sourced from ROUTES map */
  function navigate(nextSection, memberId = '', action = '') {
    setSection(nextSection);
    setSelectedMemberId(nextSection === 'members' ? memberId : '');
    const path = ROUTES[nextSection] ?? '/admin';
    const query = nextSection === 'members' && memberId
      ? `?member=${encodeURIComponent(memberId)}`
      : action ? '?action=' + encodeURIComponent(action) : '';
    window.history.pushState({ adminSection: nextSection }, '', `${path}${query}`);
  }

  useEffect(() => {
    if (new URLSearchParams(location.search).get('action') !== 'add') return;
    const target = section === 'crops' ? '#create-crop input'
      : section === 'gallery' ? '#gallery-upload button'
      : section === 'tasks' ? '.task-form input'
      : section === 'farm' ? '.farm-register input' : '';
    if (!target) return;
    const field = document.querySelector(target);
    field?.scrollIntoView({ block:'center' });
    field?.focus({preventScroll:true});
  }, [section]);

  useEffect(() => {
    function syncRoute() {
      if (window.location.pathname.replace(/\/$/, '') === '/admin/family') {
        window.history.replaceState(window.history.state, '', ROUTES['family-tree']);
      }
      setSection(sectionFromLocation());
      setSelectedMemberId(new URLSearchParams(window.location.search).get('member') || '');
    }
    syncRoute();
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    let active = true;
    browserContentSavedAt().then((value) => {
      if (active && typeof value === 'string') setSavedAt(value);
    }).catch((error) => {
      if (active) setStatus(error.message || 'Saved time could not be loaded.');
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    browserSaveFolder().then((handle) => {
      if (active && handle) setFolder(handle);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function perform(callback) {
    setBusy(true);
    setStatus('');
    try {
      await callback();
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return null;
      setStatus(error.message || 'बदल पूर्ण झाले नाहीत.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function upload(files, update) {
    return perform(async () => {
      update(await Promise.all(files.map(toDataURL)));
      playNotificationSound('upload');
    });
  }

  function validatedContent() {
    for (const editor of document.querySelectorAll('.admin-page-content [data-rich-required]')) {
      if (!editor.textContent.trim()) {
        editor.focus();
        throw new Error('Complete the highlighted description before saving.');
      }
    }
    const controls = document.querySelectorAll('.admin-page-content > fieldset input, .admin-page-content > fieldset textarea');
    for (const control of controls) {
      if (control.closest('.dashboard-entry-form,.save-destinations-dialog')) continue;
      if (!control.reportValidity()) throw new Error('Complete the highlighted field before saving.');
    }
    if (content.crops.some(crop => !crop.name.trim())) throw new Error('Every crop needs a name.');
    if (content.gallery.some(group => !group.label.trim())) throw new Error('Every gallery group needs a name.');
    return parseContent(content);
  }

  async function storeInBrowser(next = validatedContent()) {
    const timestamp = new Date().toISOString();
    await browserContent(next, timestamp);
    setSavedAt(timestamp);
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel(browserChannel);
      channel.postMessage('saved');
      channel.close();
    }
  }

  async function forceDeleteMedia(items, groupId, sync = false) {
    let removed = false;
    let nextDraft;
    const result = await perform(async () => {
      const { references, next } = await planMediaDeletion(content, items);
      const warning = [
        'These references will be removed:',
        ...references.map((location) => '• ' + location),
        '',
        'Save with GitHub and your project folder connected to remove these files from the project and the next Netlify deploy.',
      ].join('\n');
      if (!sync || references.length > 1) {
        const confirmed = await confirmDashboardAction(warning, {
          title: 'Force delete media?', label: 'Force delete', color: '#a52a31', detailsClass: 'media-delete-references',
        });
        if (!confirmed) return;
      }
      if (groupId) next.gallery = next.gallery.filter((entry) => entry.id !== groupId);
      if (sync) {
        nextDraft = parseContent(next);
        return;
      }
      await storeInBrowser(parseContent(next));
      onChange(next);
      setStatus('Media deleted from this draft. Use Save to sync the deletion.');
      removed = true;
    });
    if (nextDraft) await save({ deletion: nextDraft });
    else if (removed) void showDashboardToast('success', 'Media removed from this draft', mediaTrashToast);
    else if (result === false) void showDashboardToast('error', 'Unable to delete media', mediaDeleteToast);
  }

  async function save({ deletion } = {}) {
    if (saving.current) return;
    let draft;
    try {
      draft = deletion ?? validatedContent();
    } catch (error) {
      setSaveResults(null);
      setStatus(error.message);
      void showDashboardToast('error', 'Unable to save changes');
      return;
    }
    saving.current = true;
    const token = githubToken.current;
    const publicFolder = folder?.publicFolder ?? folder;
    const permission = publicFolder ? (async () => {
      try {
        const access = { mode: 'readwrite' };
        const handle = folder.projectRoot ?? publicFolder;
        return await (deletion ? handle.queryPermission?.(access) ?? 'granted' : handle.requestPermission?.(access) ?? 'granted');
      }
      catch { return 'denied'; }
    })() : null;
    const results = {
      browser: 'Saving…',
      github: token ? 'Waiting…' : 'Connect GitHub to publish',
      folder: folder ? 'Waiting…' : 'Choose a project folder to update its files',
    };
    setSaveResults({ ...results });
    await perform(async () => {
      const alreadyPublished = publishedSave.current?.draft === draft ? publishedSave.current : null;
      let prepared = alreadyPublished?.prepared;
      let publication = alreadyPublished?.publication;
      let folderSaved = false;
      let pendingRemovals = [];
      let partial = false;
      try {
        await storeInBrowser(draft);
        results.browser = 'Saved';
        if (deletion) onChange(draft);
      } catch {
        results.browser = 'Could not write browser storage';
        partial = true;
      }
      setSaveResults({ ...results });

      if ((token || folder) && !prepared) {
        try {
          prepared = await preparePublication(draft);
        } catch (error) {
          if (token) results.github = error.message;
          if (folder) results.folder = error.message;
          partial = true;
        }
      }
      if (token && prepared) {
        try {
          publication ??= await publishToGitHub(draft, token, (message) => setSaveResults({ ...results, github: message }), prepared);
          results.github = 'Committed. Netlify updates after its production deploy succeeds.';
          results.commit = publication.sha;
        } catch (error) {
          results.github = error.message;
          partial = true;
        }
      }
      if (folder && prepared) {
        try {
          if (await permission !== 'granted') throw new Error('Write access was declined. Allow access and save again.');
          pendingRemovals = await saveProjectFolder(publicFolder, prepared, draft, publication, folder.projectRoot);
          folderSaved = pendingRemovals.length === 0;
          results.folder = folderSaved ? publicFolder.name + '/content.json and media saved' : 'Content saved. Some old media files could not be removed. Save again to retry.';
          partial ||= !folderSaved;
        } catch (error) {
          results.folder = error.message;
          partial = true;
        }
      }
      if (publication || pendingRemovals.length) {
        const next = { ...draft, ...(publication && { publicationId: publication.publicationId }) };
        if (publication && folderSaved) delete next.deletedMedia;
        else if (pendingRemovals.length) next.deletedMedia = [...new Set([...(draft.deletedMedia ?? []), ...pendingRemovals])];
        if (publication) publishedSave.current = { draft: next, prepared, publication };
        onChange(next);
        try {
          await storeInBrowser(next);
          results.browser = 'Saved';
        } catch {
          results.browser = 'Could not save the sync status in browser storage';
          partial = true;
        }
      }
      setSaveResults({ ...results });
      const pending = deletion && (!token || !folder);
      setStatus(partial ? 'Some destinations need attention.' : pending ? 'Connect the remaining destinations and save to finish removal.' : '');
      const title = partial ? 'Review save results' : deletion ? 'Media removed' : 'Changes saved';
      const toastOptions = deletion ? (partial && results.browser !== 'Saved' ? mediaDeleteToast : mediaTrashToast) : undefined;
      void showDashboardToast(partial ? 'warning' : 'success', title, toastOptions);
    }).finally(() => {
      saving.current = false;
    });
  }

  function connectGitHub(token) {
    githubToken.current = token;
    setGitHubConnected(Boolean(token));
  }

  async function exportFile() {
    const result = await perform(async () => {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(validatedContent(), null, 2)], { type: 'application/json' })
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = contentFile;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('content.json डाउनलोड सुरू आहे.');
    });
    if (result !== null) {
      void showDashboardToast(result ? 'success' : 'error', result ? 'JSON download started' : 'Unable to download JSON');
    }
    return result;
  }

  function importFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) {
      void perform(async () => {
        onChange(parseContent(JSON.parse(await file.text())));
        setStatus('फाइल प्रिव्ह्यूमध्ये उघडली. बदल ठेवण्यासाठी Save करा.');
      }).then((result) => {
        if (result !== null) {
          void showDashboardToast(result ? 'info' : 'error', result ? 'JSON opened for preview' : 'Unable to import JSON');
        }
      });
    }
  }

  const editCrop = (index, values) => onChange((current) => ({
    ...current,
    crops: replaceAt(current.crops, index, { ...current.crops[index], ...values }),
  }));
  const editGroup = (index, update) => onChange((current) => ({
    ...current,
    gallery: replaceAt(current.gallery, index, update(current.gallery[index])),
  }));
  const editItem = (galleryGroupIndex, index, values) => editGroup(galleryGroupIndex, (current) => ({
    ...current,
    items: replaceAt(current.items, index, { ...current.items[index], ...values }),
  }));

  function moveGalleryItem(galleryGroupIndex, index, step) {
    editGroup(galleryGroupIndex, (current) => {
      const items = [...current.items];
      [items[index], items[index + step]] = [items[index + step], items[index]];
      return { ...current, items };
    });
  }

  function addGalleryMedia(files) {
    return perform(async () => {
      const uploadedAt = Date.now();
      const items = await Promise.all(files.map(async (file) => ({
        id: crypto.randomUUID(), src: await readMedia(file, true),
        thumb: '', caption: '', filename: file.name, uploadedAt, video: videoTypes.includes(file.type),
      })));
      if (group) editGroup(groupIndex, (current) => ({ ...current, items: [...current.items, ...items] }));
      else set('gallery', [{ id: crypto.randomUUID(), label: 'Farm media', description: '', items }]);
      playNotificationSound('upload');
    });
  }

  const fields = {
    hero: [
      ['eyebrow', 'वरची ओळ', 'tag'], ['title', 'मुख्य शीर्षक', 'type-h1'], ['accent', 'ठळक शब्द', 'stars'],
      ['description', 'वर्णन'], ['caption', 'फोटोखालील मजकूर', 'image-alt'],
    ],
    farm: [['title', 'शीर्षक', 'type-h1'], ['description', 'शेतीची माहिती']],
    visit: [
      ['title', 'शीर्षक', 'type-h1'], ['address', 'पत्ता', 'geo-alt'],
      ['description', 'भेटीची माहिती'], ['security', 'सुरक्षा माहिती', 'shield-check'],
    ],
  };

  const sectionTitle = t(sections.find(([id]) => id === section)?.[1] ?? 'Overview');

  /* CHANGE #4 — translate metric labels once, not twice */
  const photoCount = content.gallery.reduce(
    (total, entry) => total + entry.items.filter((item) => !item.video).length, 0
  );
  const metrics = useMemo(() => ([
    [t('पिके'), content.crops.length, 'bg-teal-100 text-teal-900'],
    [t('गॅलरी गट'), content.gallery.length, 'bg-sky-100 text-sky-900'],
    [t('गॅलरी फोटो'), photoCount, 'bg-violet-100 text-violet-900'],
  ]), [content.crops.length, content.gallery.length, photoCount, lang]);

  const unreadCount = workspace.data.notifications.filter((n) => !n.read).length;

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      window.localStorage.setItem('family-admin-theme', next);
      setThemeWarning('');
    } catch {
      setThemeWarning('Theme changed, but this browser could not save the preference.');
    }
  }

  /* CHANGE #5 — sidebar filter also matches the raw label */
  const visibleSections = sections.filter(([id, label]) => {
    if (id === 'team' && !deviceWorkspace && !accountOwner) return false;
    if (id === 'inquiries' && deviceWorkspace) return false;
    const needle = navSearch.trim().toLowerCase();
    if (!needle) return true;
    return (
      t(label).toLowerCase().includes(needle) ||
      label.toLowerCase().includes(needle) ||
      id.toLowerCase().includes(needle)
    );
  });

  const headerTitle = section === 'overview' ? 'Family Dashboard' : sectionTitle;

  return (
    <AdminLayout
      lang={lang} theme={theme} section={section} menuOpen={menuOpen} setMenuOpen={setMenuOpen}
      sidebarCollapsed={sidebarCollapsed} setSidebarCollapsed={setSidebarCollapsed}
      sections={visibleSections} navigate={navigate} search={navSearch} setSearch={setNavSearch}
      unreadCount={unreadCount} toggleTheme={toggleTheme} profileName={dashboardName}
      netlifyAlert={netlifyAlert} dismissNetlifyAlert={dismissNetlifyAlert}
      profilePhoto={accountOwner || deviceWorkspace ? workspace.data.profile.photo : ''}
      onLogout={onLogout} logoutError={logoutError} themeWarning={themeWarning} title={headerTitle}
      metrics={metrics} showMetrics={!['overview', 'hero', 'family-tree', 'members', 'settings', 'profile', 'tasks','farm','crops','gallery','team','notifications','inquiries'].includes(section)} t={t}
    >
          {['profile', 'tasks', 'notifications', 'settings'].includes(section) ? (
            <WorkspacePage key={section} section={section} workspace={workspace} navigate={navigate} />
          ) : ['family-tree', 'members'].includes(section) ? (
            <FamilyManager
              view={section}
              selectedId={selectedMemberId}
              onSelectMember={setSelectedMemberId}
              onNavigate={navigate}
            />
          ) : section === 'overview' ? (
            <FamilyOverview
              content={content}
              navigate={navigate}
              tasks={workspace.data.tasks}
              notifications={workspace.data.notifications}
              profileName={dashboardName}
              lang={lang}
            />
          ) : section === 'team' ? (
            deviceWorkspace ? <TeamDirectory /> : accountOwner ? <TeamAccounts /> : <p role="status">Team accounts are managed by the owner.</p>
          ) : section === 'inquiries' ? (
            deviceWorkspace ? <p role="status">Sign in with an administrator account to open the inquiry inbox.</p> : <InquiryInbox />
          ) : section === 'activity' ? (
            <NetlifyActivity lang={lang} />
          ) : (
            <>
              {/* CHANGE #8 — disabled:opacity-60 (opacity-65 is not a default Tailwind step) */}
              <fieldset disabled={!ready || busy} className="m-0 min-w-0 border-0 p-0 disabled:opacity-60">
                <div key={section} className={`${card} content-editor-form grid min-w-0 gap-4 ${section === 'hero' ? 'homepage-editor-form' : ['farm','crops','gallery'].includes(section) ? 'editor-page' : ''}`}>
                  {section === 'hero' ? <>
                    <section className="homepage-draft homepage-field-span-all" aria-labelledby="homepage-preview-title">
                      <div className="homepage-draft-photo">
                        {content.hero.image ? <img src={photoSource(content.hero.image)} alt={content.hero.caption || 'Homepage photo'} /> : <p className="editor-empty">No homepage photo</p>}
                        {content.hero.image && content.hero.caption && <span>{content.hero.caption}</span>}
                      </div>
                      <div className="homepage-draft-copy">
                        <h2 id="homepage-preview-title"><i className="bi bi-eye" aria-hidden="true" /> Live draft preview</h2>
                        {content.hero.eyebrow && <p className="homepage-draft-eyebrow">{content.hero.eyebrow}</p>}
                        <p className="homepage-draft-title">{content.hero.title} <em>{content.hero.accent}</em></p>
                        <RichDescription className="homepage-draft-description" value={content.hero.description} />
                        <Upload label={t('फोटो बदला')} onUpload={files => upload(files, ([image]) => field('hero', 'image', image))} />
                        {content.hero.image && <button className={`${action} text-rose-800`} type="button" onClick={() => forceDeleteMedia([{ src: content.hero.image }])}>Force delete photo</button>}
                      </div>
                    </section>
                    <h3 className="homepage-editor-heading homepage-field-span-all"><i className="bi bi-pencil-square" aria-hidden="true" /> Hero text</h3>
                  </> : section === 'farm' ? <EditorIntro title="Farm details" icon="flower1">{content.farm.varieties.filter(value=>value.trim()).length} grape varieties · {1+(content.additionalFarms?.length ?? 0)} farm profiles</EditorIntro>
                    : section === 'crops' ? <EditorIntro title="Crop catalog" icon="basket2" tone="amber">{content.crops.length} crops · {content.crops.filter(crop=>crop.visible!==false).length} visible on the website</EditorIntro>
                    : section === 'gallery' ? null
                    : <h2 className="text-xl font-bold text-slate-900">{sectionTitle}</h2>}
                  {section === 'farm' && <section className="farm-editor-photo">
                    {content.farm.image ? <img src={photoSource(content.farm.image)} alt={content.farm.title || 'Farm photo'} /> : <p className="editor-empty">No farm cover photo</p>}
                    <div><h3>Farm cover photo</h3><Upload label={t('फोटो बदला')} onUpload={files=>upload(files,([image])=>field('farm','image',image))}/>
                      {content.farm.image && <button className={`${action} text-rose-800`} type="button" onClick={() => forceDeleteMedia([{ src: content.farm.image }])}>Force delete photo</button>}
                    </div>
                  </section>}
                  {fields[section]?.map(([key, label, icon]) => key === 'description' ? (
                    <RichTextEditor key={key} label={t(label)} value={content[section][key]} required
                      disabled={!ready || busy} className={section === 'hero' ? 'homepage-field-span-all' : ''}
                      onChange={(value) => field(section, key, value)} />
                  ) : (
                    <Field
                      key={key}
                      label={t(label)}
                      icon={icon}
                      value={content[section][key]}
                      required={['title','address'].includes(key)}
                      className={section === 'hero' && key === 'caption' ? 'homepage-field-span-all' : ''}
                      onChange={(value) => field(section, key, value)}
                    />
                  ))}

                  {section === 'hero' && (
                    <section className="homepage-acreage homepage-field-span-all">
                      <h3 className="homepage-editor-heading"><i className="bi bi-rulers" aria-hidden="true" /> Farm acreage</h3>
                      <div className="grid gap-3 sm:grid-cols-3">
                      {['एकूण एकर', 'द्राक्षबाग', 'इतर पिके'].map((label, index) => (
                        <Field
                          key={label}
                          label={t(label)}
                          value={content.hero.acres[index]}
                          type="number"
                          required
                          onChange={(value) => field('hero', 'acres', replaceAt(content.hero.acres, index, value))}
                        />
                      ))}
                      </div>
                    </section>
                  )}

                  {section === 'hero' && <HomepageNoticeEditor value={content.homepageNotice} onChange={(notice) => set('homepageNotice', notice)} />}

                  {section === 'farm' && <FarmRegister content={content} change={farms => set('additionalFarms', farms)} />}
                  {section === 'farm' && (
                    <Field
                      label={t('द्राक्षांचे वाण (प्रत्येक ओळीत एक)')}
                      multiline
                      value={content.farm.varieties.join('\n')}
                      onChange={(value) => field('farm', 'varieties', value.split('\n'))}
                    />
                  )}

                  {section === 'visit' && (
                    <Field
                      label={t('फोन नंबर (प्रत्येक ओळीत एक)')}
                      multiline
                      value={content.visit.phones.join('\n')}
                      onChange={(value) => field('visit', 'phones', value.split('\n'))}
                    />
                  )}

                  {section === 'crops' && (
                    <>
                      <CropCreate onCreate={crop => onChange(current => ({...current,crops:[...current.crops,crop]}))} />
                      <Field
                        label={t('पिके विभागाचे शीर्षक')}
                        value={content.cropTitle}
                        onChange={(value) => set('cropTitle', value)}
                      />
                      <h3 className="editor-group-title">Existing crops</h3>
                      {!content.crops.length && <p className="editor-empty">Add a crop to start your catalog.</p>}
                      <div className="editor-record-grid">
                        {content.crops.map((crop, index) => (
                          <div className="editor-record" key={crop.id}>
                            <h4><i className="bi bi-flower2" aria-hidden="true" /> {crop.name || 'New crop'}</h4>
                            <Field required label={t('पिकाचे नाव')} value={crop.name} onChange={(name) => editCrop(index, { name })} />
                            <Field label={t('English name')} value={crop.english} onChange={(english) => editCrop(index, { english })} />
                            <Field label="Growing season" value={crop.season || ''} onChange={season => editCrop(index, { season })} />
                            <label><input type="checkbox" checked={crop.visible !== false} onChange={e => editCrop(index,{visible:e.target.checked})}/> Show crop on website</label>
                            <RichTextEditor label={t('वर्णन')} value={crop.description} disabled={!ready || busy} onChange={(description) => editCrop(index, { description })} />
                            <Remove
                              label={t('पीक काढा')}
                              onClick={() => set('crops', content.crops.filter((item) => item.id !== crop.id))}
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {section === 'gallery' && (
                    <>
                      <GalleryLibrary groups={content.gallery} onItemChange={editItem}
                        onMove={moveGalleryItem} onDelete={(item) => forceDeleteMedia([item], undefined, true)}
                        onReplace={(target, index, file) => upload([file], ([src]) => editItem(target, index, { src, thumb: '' }))}
                        upload={<GalleryUpload groups={content.gallery} groupIndex={groupIndex}
                          onGroupChange={setGalleryIndex} onUpload={addGalleryMedia} />} />
                      <details className="gallery-settings">
                        <summary><i className="bi bi-sliders" aria-hidden="true" /> Gallery and group settings</summary>
                      <Field
                        label={t('गॅलरी शीर्षक')}
                        value={content.galleryTitle}
                        onChange={(value) => set('galleryTitle', value)}
                      />
                      <RichTextEditor
                        label={t('गॅलरी वर्णन')}
                        disabled={!ready || busy}
                        value={content.galleryDescription}
                        onChange={(value) => set('galleryDescription', value)}
                      />
                      <h3 className="editor-group-title">Gallery groups</h3>
                      <div className="editor-control-bar">
                        <label className="grid min-w-40 flex-1 gap-1 text-sm font-bold">
                          {t('फोटो गट')}
                          <select
                            className={input}
                            value={groupIndex >= 0 ? groupIndex : ''}
                            disabled={!group}
                            onChange={(event) => setGalleryIndex(Number(event.target.value))}
                          >
                            {content.gallery.map((item, index) => (
                              <option key={item.id} value={index}>{item.label || t('नवीन गट')}</option>
                            ))}
                          </select>
                        </label>
                        <button
                          className={`${action} self-end`}
                          type="button"
                          onClick={() => {
                            /* CHANGE #9 — append first, then point the select at the new entry */
                            onChange((current) => ({
                              ...current,
                              gallery: [...current.gallery, {
                                id: crypto.randomUUID(), label: 'नवीन गट', description: '', items: [],
                              }],
                            }));
                            setGalleryIndex(content.gallery.length);
                          }}
                        >
                          <i className="bi bi-plus-circle" aria-hidden="true" /> {t('गट जोडा')}
                        </button>
                      </div>

                      {group && (
                        <>
                          <Field
                            label={t('गटाचे नाव')}
                            required
                            value={group.label}
                            onChange={(label) => editGroup(groupIndex, (current) => ({ ...current, label }))}
                          />
                          <RichTextEditor
                            label={t('गटाचे वर्णन')}
                            disabled={!ready || busy}
                            value={group.description}
                            onChange={(description) => editGroup(groupIndex, (current) => ({ ...current, description }))}
                          />
                          {group.items.length ? <button className={`${action} text-rose-800`} type="button" onClick={() => forceDeleteMedia(group.items, group.id)}>Force delete group</button> : <Remove
                            label={t('गट काढा')}
                            onClick={() => set('gallery', content.gallery.filter((item) => item.id !== group.id))}
                          />}
                        </>
                      )}
                      </details>
                    </>
                  )}

                <div className={`editor-save-panel mt-4 grid gap-3 ${section === 'hero' ? 'homepage-field-span-all' : ''}`}>
                  <div className="editor-save-actions flex flex-wrap gap-2">
                    <button className={`${primary} editor-save-primary`} type="button" onClick={() => void save()}><i className="bi bi-check2-circle" aria-hidden="true" /> {busy ? 'Saving…' : 'Save'}</button>
                    <SaveDestinations connected={githubConnected} connectGitHub={connectGitHub} folder={folder} setFolder={setFolder}
                      onLoadLive={onChange} busy={busy} buttonClass={`${action} editor-save-secondary`} />
                    <button className={`${action} editor-save-secondary`} type="button" onClick={exportFile}>{t('Download JSON')}</button>
                    <label className={`${action} editor-save-secondary cursor-pointer focus-within:outline-2`}>
                      {t('Import JSON')}
                      <input className="sr-only" type="file" accept=".json,application/json" onChange={importFile} />
                    </label>
                    <button
                      className={`${action} editor-save-secondary`}
                      type="button"
                      onClick={() => {
                        onChange(initialContent);
                        setStatus('मूळ मजकूर प्रिव्ह्यूमध्ये आला. तो ठेवण्यासाठी Save करा.');
                      }}
                    >
                      {t('मूळ मजकूर प्रिव्ह्यू करा')}
                    </button>
                  </div>
                  <p role="status" className="m-0 text-sm text-emerald-950">
                    {!ready ? t('एडिटर लोड होत आहे…') : t(status)}
                  </p>
                  {savedAt && (
                    <p className="m-0 text-sm text-emerald-950/80">
                      <time dateTime={savedAt}>{t('शेवटचे जतन')}: {formatSavedAt(savedAt, lang)}</time>
                    </p>
                  )}
                  {saveResults ? <dl className="dashboard-save-results" aria-label="Save results" aria-live="polite">
                    <div><dt><i className="bi bi-check2-square" aria-hidden="true" /> Browser</dt><dd>{saveResults.browser}</dd></div>
                    <div><dt><i className="bi bi-github" aria-hidden="true" /> GitHub</dt><dd>{saveResults.github}
                      {saveResults.commit && <a href={`https://github.com/${publishingTarget.repository}/commit/${saveResults.commit}`} target="_blank" rel="noopener">View commit</a>}
                    </dd></div>
                    <div><dt><i className="bi bi-folder2-open" aria-hidden="true" /> Project folder</dt><dd>{saveResults.folder}</dd></div>
                    <div><dt><i className="bi bi-cloud-arrow-up" aria-hidden="true" /> Netlify</dt><dd>{deploymentSaveStatus(saveResults.commit, netlifyDeployment)}</dd></div>
                  </dl> : <p className="m-0 text-sm dashboard-save-caption">Save writes to this browser and any connected destinations.</p>}
                </div>
                </div>
              </fieldset>
            </>
          )}
    </AdminLayout>
  );
}
