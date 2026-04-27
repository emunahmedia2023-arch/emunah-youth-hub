import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  HeartHandshake,
  Home,
  Library,
  ListChecks,
  Megaphone,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';

const navGroups = [
  {
    title: 'Overview',
    links: [
      {
        label: 'Dashboard',
        path: '/dashboard',
        icon: Home,
      },
      {
        label: 'Youth Portal',
        path: '/portal',
        icon: Sparkles,
      },
      {
        label: 'Portal Activity',
        path: '/portal-activity',
        icon: Activity,
      },
      {
        label: 'Reports',
        path: '/reports',
        icon: BarChart3,
      },
    ],
  },
  {
    title: 'Youth Care',
    links: [
      {
        label: 'Youth Members',
        path: '/youth-members',
        icon: Users,
      },
      {
        label: 'Follow-Up',
        path: '/follow-up',
        icon: HeartHandshake,
      },
      {
        label: 'Prayer Requests',
        path: '/prayer-requests',
        icon: Bell,
      },
    ],
  },
  {
    title: 'Growth',
    links: [
      {
        label: 'Bible Study',
        path: '/bible-study',
        icon: BookOpen,
      },
      {
        label: 'Discipleship',
        path: '/discipleship',
        icon: ListChecks,
      },
      {
        label: 'Serving Teams',
        path: '/serving-teams',
        icon: ShieldCheck,
      },
    ],
  },
  {
    title: 'Communication',
    links: [
      {
        label: 'Programs',
        path: '/programs',
        icon: CalendarDays,
      },
      {
        label: 'Announcements',
        path: '/announcements',
        icon: Megaphone,
      },
      {
        label: 'E-Library',
        path: '/library',
        icon: Library,
      },
    ],
  },
  {
    title: 'Admin',
    links: [
      {
        label: 'System Check',
        path: '/system-check',
        icon: Wrench,
      },
      {
        label: 'Test Plan',
        path: '/test-plan',
        icon: ClipboardCheck,
      },
      {
        label: 'Settings',
        path: '/settings',
        icon: Settings,
      },
    ],
  },
];

export default function Sidebar({ open, onClose }) {
  return (
    <>
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="sidebar-header premium-sidebar-header">
          <div className="sidebar-logo-wrap">
            <div className="sidebar-logo">
              <Sparkles size={22} />
            </div>

            <div>
              <p className="eyebrow">Emunah</p>
              <h1>Youth Hub</h1>
            </div>
          </div>

          <button className="icon-button sidebar-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav grouped-sidebar-nav">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.title}>
              <p className="nav-group-title">{group.title}</p>

              {group.links.map((link) => {
                const Icon = link.icon;

                return (
                  <NavLink
                    key={link.path}
                    to={link.path}
                    className={({ isActive }) =>
                      isActive ? 'nav-link nav-link-active' : 'nav-link'
                    }
                    onClick={onClose}
                  >
                    <Icon size={19} />
                    <span>{link.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer-card">
          <p className="eyebrow">Ministry Focus</p>
          <strong>Disciple. Care. Mobilize.</strong>
          <span>
            Built for tracking youth involvement, growth, service, and follow-up.
          </span>
        </div>
      </aside>

      {open && <button className="sidebar-backdrop" onClick={onClose} />}
    </>
  );
}