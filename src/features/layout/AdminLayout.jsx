import { Outlet, useLocation } from 'react-router-dom';
import {
  CalendarDays,
  Church,
  LogOut,
  Menu,
  RefreshCcw,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import Sidebar from './Sidebar';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';

const pageTitles = {
  '/dashboard': {
    title: 'Dashboard',
    subtitle: 'Ministry overview and quick actions',
  },
  '/youth-members': {
    title: 'Youth Members',
    subtitle: 'Profiles, status, care leaders, and involvement',
  },
  '/bible-study': {
    title: 'Bible Study',
    subtitle: 'Groups, sessions, attendance, and participation',
  },
  '/announcements': {
    title: 'Announcements',
    subtitle: 'Updates, reminders, urgent notices, and ministry communication',
  },
  '/programs': {
    title: 'Programs',
    subtitle: 'Events, registration, and attendance',
  },
  '/library': {
    title: 'E-Library',
    subtitle: 'Resources, categories, and devotionals',
  },
  '/prayer-requests': {
    title: 'Prayer Requests',
    subtitle: 'Prayer care, privacy, updates, and answers',
  },
  '/follow-up': {
    title: 'Follow-Up',
    subtitle: 'Care cases, notes, next actions, and resolution',
  },
  '/serving-teams': {
    title: 'Serving Teams',
    subtitle: 'Teams, assignments, training, and service involvement',
  },
  '/discipleship': {
    title: 'Discipleship',
    subtitle: 'Growth levels, steps, and youth progress',
  },
  '/reports': {
    title: 'Reports',
    subtitle: 'Monthly summaries and leadership insights',
  },
  '/settings': {
    title: 'Settings',
    subtitle: 'Workspace settings, roles, and role requests',
  },
};

function formatRole(role) {
  if (!role) return '';

  return role
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export default function AdminLayout() {
  const location = useLocation();

  const { profile, signOut } = useAuth();
  const {
    churches,
    selectedChurch,
    setSelectedChurch,
    selectedChurchRoles,
    reloadChurchContext,
  } = useChurch();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pageInfo = useMemo(() => {
    return pageTitles[location.pathname] ?? {
      title: 'Youth Hub',
      subtitle: 'Youth ministry management workspace',
    };
  }, [location.pathname]);

  const todayLabel = new Intl.DateTimeFormat('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="admin-shell">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="admin-main">
        <header className="topbar premium-topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>

            <div className="topbar-title-block">
              <p className="eyebrow">{pageInfo.subtitle}</p>
              <h2>{pageInfo.title}</h2>
            </div>
          </div>

          <div className="topbar-actions premium-topbar-actions">
            <div className="date-pill">
              <CalendarDays size={17} />
              <span>{todayLabel}</span>
            </div>

            {churches.length > 1 ? (
              <select
                className="select workspace-select"
                value={selectedChurch?.id ?? ''}
                onChange={(event) => {
                  const church = churches.find(
                    (item) => item.id === event.target.value
                  );
                  setSelectedChurch(church ?? null);
                }}
              >
                {churches.map((church) => (
                  <option key={church.id} value={church.id}>
                    {church.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="workspace-pill">
                <Church size={17} />
                <span>{selectedChurch?.name ?? 'No church selected'}</span>
              </div>
            )}

            <button
              className="icon-button"
              onClick={reloadChurchContext}
              title="Reload workspace"
            >
              <RefreshCcw size={18} />
            </button>

            <div className="user-pill premium-user-pill">
              <span>{profile?.full_name ?? 'User'}</span>
              <small>
                <ShieldCheck size={13} />
                {selectedChurchRoles.length
                  ? selectedChurchRoles.map(formatRole).join(', ')
                  : 'No role'}
              </small>
            </div>

            <button className="icon-button" onClick={signOut} title="Sign out">
              <LogOut size={20} />
            </button>
          </div>
        </header>

        <main className="content-area premium-content-area">
          <Outlet />
        </main>
      </div>
    </div>
  );
}