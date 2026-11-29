import { useEffect, useRef, useState } from 'react';
import { ProfileAvatar } from './ProfileAvatar.jsx';

const NAV_ICONS = {
  overview: 'bi-grid-1x2',
  hero: 'bi-house',
  farm: 'bi-flower1',
  crops: 'bi-basket2',
  gallery: 'bi-images',
  'family-tree': 'bi-diagram-3',
  members: 'bi-person-vcard',
  team: 'bi-people',
  inquiries: 'bi-envelope-paper',
  tasks: 'bi-calendar-check',
  notifications: 'bi-bell',
  activity: 'bi-activity',
  profile: 'bi-person-circle',
  settings: 'bi-sliders',
  visit: 'bi-geo-alt',
};

const NAV_ICON_COLORS = {
  overview: '#8de0ad',
  hero: '#ffd166',
  farm: '#72d58c',
  crops: '#f2b84b',
  gallery: '#73c9ef',
  'family-tree': '#c1a0f4',
  members: '#7fc8ff',
  team: '#87d7cf',
  inquiries: '#93c5fd',
  tasks: '#ffd166',
  notifications: '#ff9389',
  activity: '#73d7c4',
  profile: '#c4b5fd',
  settings: '#b2c4b8',
  visit: '#83c9ef',
};

export function AdminSidebar({ open, collapsed, sections, active, onNavigate, onClose, profileName, profilePhoto, t }) {
  return <>
    {open && <button className="dashboard-overlay lg:hidden" aria-label="Close navigation" onClick={onClose} />}
    <aside data-open={open} data-collapsed={collapsed} className="admin-sidebar">
      <div className="sidebar-brand">
        <span className="sidebar-farm-brand" role="img" aria-label="Aishwary Farms">
          <img className="sidebar-vineyard-banner" src={`${import.meta.env.BASE_URL}assets/Logo/AishwaryBanner.png`} alt="" />
          <img className="sidebar-compact-brand" src={`${import.meta.env.BASE_URL}assets/Logo/Aishwary.png`} alt="" />
        </span>
        <button className="sidebar-close lg:hidden" type="button" aria-label="Close menu" onClick={onClose}><i className="bi bi-x-lg" /></button>
      </div>
      <nav id="admin-sections" className="sidebar-navigation" aria-label={t('एडिटरचे विभाग')}>
        <p className="sidebar-caption">WORKSPACE &amp; WEBSITE</p>
        {sections.map(([id, label]) => {
          const translated = t(label);
          return <button
            key={id}
            aria-label={translated}
            aria-pressed={active === id}
            title={collapsed ? translated : undefined}
            className="dashboard-nav-item"
            type="button"
            onClick={() => onNavigate(id)}
          >
            <i className={`bi ${NAV_ICONS[id] || 'bi-circle'} menu-symbol`} aria-hidden="true" />
            <span>{translated}</span>
          </button>;
        })}
      </nav>
      <div className="sidebar-footer">
        <ProfileAvatar name={profileName} photo={profilePhoto} className="sidebar-avatar" />
        <span className="sidebar-profile">
          <strong>{profileName || 'Administrator'}</strong>
          <small>Family administrator</small>
        </span>
      </div>
    </aside>
  </>;
}

function ProfileDropdown({ profileName, profilePhoto, unreadCount, navigate, onLogout, t }) {
  const [expanded, setExpanded] = useState(false);
  const dropdown = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    if (!expanded) return;
    function dismissOutside(event) {
      if (!dropdown.current?.contains(event.target)) setExpanded(false);
    }
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [expanded]);

  function close() {
    trigger.current?.focus();
    setExpanded(false);
  }

  function openSection(section) {
    close();
    navigate(section);
  }

  return <div className="toolbar-profile-dropdown" ref={dropdown}
    onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
    }}
    onKeyDown={(event) => {
      if (expanded && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }}>
    <button ref={trigger} className="toolbar-avatar toolbar-profile toolbar-profile-trigger" type="button"
      aria-label="Profile menu" aria-expanded={expanded} aria-controls="dashboard-profile-dropdown"
      onClick={() => setExpanded((value) => !value)}>
      <ProfileAvatar name={profileName} photo={profilePhoto} />
      <span className="toolbar-profile-name">{profileName}</span>
      <i className="bi bi-chevron-down toolbar-profile-chevron" aria-hidden="true" />
    </button>
    <div id="dashboard-profile-dropdown" className="dashboard-profile-dropdown" hidden={!expanded}>
      <div className="dashboard-profile-identity">
        <ProfileAvatar name={profileName} photo={profilePhoto} />
        <strong>{profileName || 'Administrator'}</strong>
      </div>
      <div className="dashboard-profile-group">
        <button type="button" onClick={() => openSection('profile')}><i className="bi bi-person-circle" aria-hidden="true" /><span>{t('My profile')}</span></button>
        <button type="button" onClick={() => openSection('settings')}><i className="bi bi-sliders" aria-hidden="true" /><span>{t('Settings')}</span></button>
        <button type="button" onClick={() => openSection('notifications')}>
          <i className="bi bi-bell" aria-hidden="true" /><span>{t('Notifications')}</span>
          {unreadCount > 0 && <small className="profile-unread">{unreadCount} unread</small>}
        </button>
      </div>
      <div className="dashboard-profile-group">
        <a href="/" target="_blank" rel="noopener" onClick={close}><i className="bi bi-box-arrow-up-right" aria-hidden="true" /><span>{t('मुख्य साइट')}</span></a>
        <button type="button" className="dashboard-profile-signout" onClick={() => { close(); void onLogout(); }}>
          <i className="bi bi-box-arrow-right" aria-hidden="true" /><span>{t('Sign out')}</span>
        </button>
      </div>
    </div>
  </div>;
}

export function AdminTopbar({
  open, setOpen, collapsed, onToggleCollapsed, search, setSearch,
  unreadCount, theme, toggleTheme, profileName, profilePhoto, navigate, onLogout, t,
}) {
  const searchInput = useRef(null);
  const mobileToggle = useRef(null);
  const dark = theme === 'dark';

  useEffect(() => {
    function onShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInput.current?.focus();
      }
    }
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event) {
      if (event.key === 'Escape' && mobileToggle.current?.offsetWidth) {
        setOpen(false);
        mobileToggle.current.focus();
      }
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, setOpen]);

  return <header className="dashboard-topbar">
    <button
      className="sidebar-collapse-button"
      type="button"
      aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      onClick={onToggleCollapsed}
    >
      <i className={`bi ${collapsed ? 'bi-layout-sidebar' : 'bi-layout-sidebar-inset'}`} aria-hidden="true" />
    </button>
    <button ref={mobileToggle} className="mobile-menu-button lg:hidden" type="button" aria-label="Sections" aria-expanded={open} aria-controls="admin-sections" onClick={() => setOpen(!open)}>
      <i className="bi bi-list" /><span>Sections</span>
    </button>
    <label className="dashboard-search">
      <i className="bi bi-search" aria-hidden="true" />
      <input
        ref={searchInput}
        aria-label={t('Search sidebar menus')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('Search menus…')}
      />
      <kbd>Ctrl K</kbd>
    </label>
    <div className="dashboard-toolbar">
      <span className="toolbar-language" aria-label="Current language: English">
        <i className="bi bi-globe2" aria-hidden="true" /><span>English</span>
      </span>
      <button className="toolbar-circle theme-toggle" type="button" aria-label={`Switch to ${dark ? 'light' : 'dark'} theme`}
        aria-pressed={dark} onClick={toggleTheme}>
        <i className={`bi ${dark ? 'bi-sun' : 'bi-moon-stars'}`} aria-hidden="true" />
      </button>
      <ProfileDropdown profileName={profileName} profilePhoto={profilePhoto}
        unreadCount={unreadCount} navigate={navigate} onLogout={onLogout} t={t} />
    </div>
  </header>;
}

export function AdminPageHeader({ title, profileName, section }) {
  const iconColor = NAV_ICON_COLORS[section] || '#188653';
  return <div className="dashboard-page-title">
    <div className="dashboard-page-heading">
      <span className="dashboard-page-icon" style={{ color: iconColor, backgroundColor: `${iconColor}20` }} aria-hidden="true">
        <i className={`bi ${NAV_ICONS[section] || 'bi-grid-1x2'}`} />
      </span>
      <div>
        <span className="page-kicker">{section === 'overview' ? 'CONTROL CENTER' : 'AISHWARY FARMS ADMIN'}</span>
        <h1 id="admin-title">{title}</h1>
        <p>Welcome back, {profileName} · Aishwary Farms</p>
      </div>
    </div>
    <span className="page-status"><i /> Live workspace</span>
  </div>;
}

export function DashboardMetrics({ metrics }) {
  return <dl className="dashboard-metrics">{metrics.map(([label, value], index) => <div key={label}>
    <dt>{label}</dt><dd>{value}</dd><i className={`bi ${['bi-basket2', 'bi-collection', 'bi-images'][index] || 'bi-graph-up'}`} aria-hidden="true" />
  </div>)}</dl>;
}

export default function AdminLayout({
  lang, theme, section, menuOpen, setMenuOpen, sidebarCollapsed, setSidebarCollapsed,
  sections, navigate, search, setSearch, unreadCount, toggleTheme, profileName, profilePhoto,
  onLogout, logoutError, themeWarning, title, metrics, showMetrics, t, children,
  netlifyAlert, dismissNetlifyAlert,
}) {
  return <main lang={lang} aria-labelledby="admin-title" id="dashboard" data-theme={theme} data-section={section}>
    <div className="admin-shell" data-sidebar-collapsed={sidebarCollapsed}>
      <AdminSidebar
        open={menuOpen}
        collapsed={sidebarCollapsed}
        sections={sections}
        active={section}
        profileName={profileName}
        profilePhoto={profilePhoto}
        onNavigate={(id) => { navigate(id); setMenuOpen(false); }}
        onClose={() => setMenuOpen(false)}
        t={t}
      />
      <div className="admin-main">
        <AdminTopbar
          open={menuOpen}
          setOpen={setMenuOpen}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((value) => !value)}
          search={search}
          setSearch={setSearch}
          unreadCount={unreadCount}
          theme={theme}
          toggleTheme={toggleTheme}
          profileName={profileName}
          profilePhoto={profilePhoto}
          navigate={navigate}
          onLogout={onLogout}
          t={t}
        />
        {logoutError && <p role="alert" className="dashboard-alert error">{t('Sign-out failed. Try again.')}</p>}
        {themeWarning && <p role="status" className="dashboard-alert warning">{themeWarning}</p>}
        {netlifyAlert && <div className={`dashboard-deploy-alert notice-${netlifyAlert.state === 'failed' ? 'warning' : 'netlify'}`}>
          <span className="notification-symbol"><i className={`bi ${netlifyAlert.state === 'failed' ? 'bi-cloud-slash' : 'bi-cloud-arrow-up'}`} aria-hidden="true" /></span>
          <strong role="status">{netlifyAlert.title}</strong>
          <button className="admin-btn" type="button" onClick={() => { dismissNetlifyAlert(); navigate('activity'); }}>View deployment</button>
          <button className="admin-btn" type="button" aria-label="Dismiss Netlify alert" onClick={dismissNetlifyAlert}><i className="bi bi-x-lg" aria-hidden="true" /></button>
        </div>}
        {section !== 'overview' && <AdminPageHeader title={title} profileName={profileName} section={section} />}
        {showMetrics && <DashboardMetrics metrics={metrics} />}
        <div className="admin-page-content">{children}</div>
      </div>
    </div>
  </main>;
}
