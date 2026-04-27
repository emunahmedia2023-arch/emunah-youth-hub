import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  Flame,
  HeartHandshake,
  Home,
  LayoutDashboard,
  LogOut,
  Sparkles,
  UserCircle2,
} from 'lucide-react';

import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';

export default function YouthPortalLayout() {
  const { profile, signOut } = useAuth();
  const { selectedChurch, selectedChurchRoles, isSuperAdmin, isYouthAdmin } =
    useChurch();

  const canOpenAdmin = isSuperAdmin || isYouthAdmin || selectedChurchRoles.length > 0;

  return (
    <div className="portal-shell">
      <header className="portal-topbar">
        <Link to="/portal" className="portal-brand">
          <div className="portal-logo">
            <Sparkles size={22} />
          </div>

          <div>
            <span>Emunah Youth</span>
            <strong>{selectedChurch?.name ?? 'Youth Portal'}</strong>
          </div>
        </Link>

        <nav className="portal-nav">
          <NavLink to="/portal" end>
            <Home size={17} />
            Home
          </NavLink>

          <NavLink to="/portal/programs">
            <CalendarDays size={17} />
            Programs
          </NavLink>

          <NavLink to="/portal/resources">
            <BookOpen size={17} />
            Resources
          </NavLink>

          <NavLink to="/portal/devotionals">
            <Flame size={17} />
            Devotionals
          </NavLink>

          <NavLink to="/portal/prayer">
            <HeartHandshake size={17} />
            Prayer
          </NavLink>

          <NavLink to="/portal/me">
            <UserCircle2 size={17} />
            My Journey
          </NavLink>
        </nav>

        <div className="portal-actions">
          {canOpenAdmin && (
            <Link to="/dashboard" className="ghost-button">
              <LayoutDashboard size={17} />
              Admin
            </Link>
          )}

          <div className="portal-user-pill">
            <span>{profile?.full_name ?? 'Youth Member'}</span>
          </div>

          <button className="icon-button" onClick={signOut} title="Sign out">
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="portal-content">
        <Outlet />
      </main>
    </div>
  );
}