import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  FileText,
  HeartHandshake,
  Library,
  ListChecks,
  Megaphone,
  Plus,
  RefreshCcw,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useChurch } from '../church/ChurchProvider';
import StatCard from '../../components/StatCard';
import LoadingScreen from '../../components/LoadingScreen';
import QuickActionCard from '../../components/QuickActionCard';

function safeNumber(value) {
  return Number(value ?? 0);
}

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export default function DashboardPage() {
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isLeader,
    isContentManager,
  } = useChurch();

  const canManageYouth = isSuperAdmin || isYouthAdmin || isCommitteeMember;
  const canManageBibleStudy =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isLeader;
  const canManagePrograms =
    isSuperAdmin ||
    isYouthAdmin ||
    isCommitteeMember ||
    isContentManager ||
    isLeader;
  const canManageContent =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isContentManager;
  const canManageCare =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isLeader;

  const [stats, setStats] = useState(null);
  const [recentFollowUps, setRecentFollowUps] = useState([]);
  const [upcomingPrograms, setUpcomingPrograms] = useState([]);
  const [recentAnnouncements, setRecentAnnouncements] = useState([]);
  const [featuredResources, setFeaturedResources] = useState([]);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  async function loadDashboard() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const statsResult = await supabase.rpc('get_youth_dashboard_stats', {
      p_church_id: selectedChurch.id,
    });

    if (statsResult.error) {
      console.error(statsResult.error);
      setErrorMessage(statsResult.error.message);
      setLoading(false);
      return;
    }

    const [
      followUpsResult,
      programsResult,
      announcementsResult,
      resourcesResult,
    ] = await Promise.all([
      supabase
        .from('v_follow_up_case_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .in('status', ['open', 'in_progress'])
        .order('created_at', { ascending: false })
        .limit(6),

      supabase
        .from('v_program_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('status', 'upcoming')
        .gte('program_date', new Date().toISOString().slice(0, 10))
        .order('program_date', { ascending: true })
        .limit(6),

      supabase
        .from('announcements')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(4),

      supabase
        .from('v_library_item_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('is_published', true)
        .eq('is_featured', true)
        .order('created_at', { ascending: false })
        .limit(4),
    ]);

    setStats(statsResult.data);
    setRecentFollowUps(followUpsResult.data ?? []);
    setUpcomingPrograms(programsResult.data ?? []);
    setRecentAnnouncements(announcementsResult.data ?? []);
    setFeaturedResources(resourcesResult.data ?? []);

    if (
      followUpsResult.error ||
      programsResult.error ||
      announcementsResult.error ||
      resourcesResult.error
    ) {
      console.warn('Some dashboard panels failed to load:', {
        followUps: followUpsResult.error?.message,
        programs: programsResult.error?.message,
        announcements: announcementsResult.error?.message,
        resources: resourcesResult.error?.message,
      });
    }

    setLoading(false);
  }

  useEffect(() => {
    loadDashboard();
  }, [selectedChurch?.id]);

  const parsed = useMemo(() => {
    return {
      youth: stats?.youth ?? {},
      bibleStudy: stats?.bible_study ?? {},
      programs: stats?.programs ?? {},
      care: stats?.care ?? {},
      library: stats?.library ?? {},
      serving: stats?.serving ?? {},
      discipleship: stats?.discipleship ?? {},
    };
  }, [stats]);

  const attentionItems = useMemo(() => {
    const items = [];

    if (safeNumber(parsed.care.open_follow_ups) > 0) {
      items.push({
        title: 'Open follow-ups',
        value: safeNumber(parsed.care.open_follow_ups),
        description: 'Youth care cases need attention.',
        to: '/follow-up',
        icon: HeartHandshake,
        tone: 'warning',
      });
    }

    if (safeNumber(parsed.care.open_prayer_requests) > 0) {
      items.push({
        title: 'Prayer requests',
        value: safeNumber(parsed.care.open_prayer_requests),
        description: 'Prayer/care requests are still active.',
        to: '/prayer-requests',
        icon: Bell,
        tone: 'soft',
      });
    }

    if (safeNumber(parsed.youth.needs_follow_up) > 0) {
      items.push({
        title: 'Youth needing follow-up',
        value: safeNumber(parsed.youth.needs_follow_up),
        description: 'Youth profiles are marked as needing follow-up.',
        to: '/youth-members',
        icon: Users,
        tone: 'warning',
      });
    }

    if (safeNumber(parsed.programs.upcoming) === 0) {
      items.push({
        title: 'No upcoming programs',
        value: 0,
        description: 'Create a youth program or training event.',
        to: '/programs',
        icon: CalendarDays,
        tone: 'default',
      });
    }

    if (items.length === 0) {
      items.push({
        title: 'Everything looks calm',
        value: '✓',
        description: 'No urgent dashboard alerts right now.',
        to: '/reports',
        icon: TrendingUp,
        tone: 'good',
      });
    }

    return items;
  }, [parsed]);

  const quickActions = useMemo(() => {
    const actions = [];

    if (canManageYouth) {
      actions.push({
        to: '/youth-members',
        icon: UserPlus,
        title: 'Add Youth',
        description: 'Register a new youth profile.',
        meta: 'Profiles',
        tone: 'soft',
      });
    }

    if (canManageBibleStudy) {
      actions.push({
        to: '/bible-study',
        icon: BookOpen,
        title: 'Bible Study',
        description: 'Create groups, sessions, and attendance.',
        meta: `${safeNumber(parsed.bibleStudy.active_groups)} active groups`,
        tone: 'default',
      });
    }

    if (canManageCare) {
      actions.push({
        to: '/follow-up',
        icon: HeartHandshake,
        title: 'Follow-Up',
        description: 'Handle youth care cases and next actions.',
        meta: `${safeNumber(parsed.care.open_follow_ups)} open`,
        tone: 'warning',
      });
    }

    if (canManagePrograms) {
      actions.push({
        to: '/programs',
        icon: CalendarDays,
        title: 'New Program',
        description: 'Create events, registrations, and attendance.',
        meta: `${safeNumber(parsed.programs.upcoming)} upcoming`,
        tone: 'good',
      });
    }

    if (canManageContent) {
      actions.push({
        to: '/announcements',
        icon: Megaphone,
        title: 'Announcement',
        description: 'Post updates and reminders.',
        meta: 'Communication',
        tone: 'soft',
      });

      actions.push({
        to: '/library',
        icon: Library,
        title: 'Add Resource',
        description: 'Upload or link discipleship materials.',
        meta: `${safeNumber(parsed.library.published_items)} published`,
        tone: 'default',
      });
    }

    actions.push({
      to: '/reports',
      icon: FileText,
      title: 'Reports',
      description: 'View monthly leadership summaries.',
      meta: 'Insights',
      tone: 'default',
    });

    return actions;
  }, [
    canManageYouth,
    canManageBibleStudy,
    canManageCare,
    canManagePrograms,
    canManageContent,
    parsed,
  ]);

  const moduleCards = [
    {
      title: 'Youth Members',
      value: safeNumber(parsed.youth.total),
      subtitle: `${safeNumber(parsed.youth.active)} active youth`,
      icon: Users,
      to: '/youth-members',
    },
    {
      title: 'Bible Study',
      value: safeNumber(parsed.bibleStudy.active_groups),
      subtitle: `${safeNumber(parsed.bibleStudy.sessions_this_month)} sessions this month`,
      icon: BookOpen,
      to: '/bible-study',
    },
    {
      title: 'Programs',
      value: safeNumber(parsed.programs.upcoming),
      subtitle: `${safeNumber(parsed.programs.registrations_for_upcoming)} upcoming registrations`,
      icon: CalendarDays,
      to: '/programs',
    },
    {
      title: 'Serving Teams',
      value: safeNumber(parsed.serving.active_serving_youth),
      subtitle: 'Youth currently serving',
      icon: ShieldCheck,
      to: '/serving-teams',
    },
    {
      title: 'Library',
      value: safeNumber(parsed.library.published_items),
      subtitle: `${safeNumber(parsed.library.completed_reads)} completed reads`,
      icon: Library,
      to: '/library',
    },
    {
      title: 'Discipleship',
      value: safeNumber(parsed.discipleship.completed_progress_records),
      subtitle: `${safeNumber(parsed.discipleship.total_steps)} total steps`,
      icon: ListChecks,
      to: '/discipleship',
    },
  ];

  if (loading) {
    return <LoadingScreen message="Loading dashboard..." />;
  }

  if (errorMessage) {
    return (
      <section className="page-stack">
        <div className="page-header">
          <div>
            <p className="eyebrow">Dashboard</p>
            <h1>Something needs fixing</h1>
            <p className="muted">{errorMessage}</p>
          </div>

          <button className="primary-button small" onClick={loadDashboard}>
            <RefreshCcw size={17} />
            Try Again
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="page-stack">
      <div className="dashboard-hero-v2">
        <div>
          <p className="eyebrow">Youth Ministry Pulse</p>
          <h1>
            {selectedChurch?.name ?? 'Youth Hub'} is tracking{' '}
            {safeNumber(parsed.youth.active)} active youth.
          </h1>
          <p>
            Manage discipleship, care, Bible study, programs, communication, and
            service from one place.
          </p>
        </div>

        <div className="hero-command-card">
          <span>Today’s Focus</span>
          <strong>
            {safeNumber(parsed.care.open_follow_ups) > 0
              ? `${safeNumber(parsed.care.open_follow_ups)} follow-ups open`
              : 'Keep building momentum'}
          </strong>
          <button className="primary-button small" onClick={loadDashboard}>
            <RefreshCcw size={17} />
            Refresh
          </button>
        </div>
      </div>

      <div className="stat-grid">
        <StatCard
          title="Total Youth"
          value={parsed.youth.total}
          subtitle="Registered youth profiles"
        />
        <StatCard
          title="Active Youth"
          value={parsed.youth.active}
          subtitle="Currently active"
          tone="good"
        />
        <StatCard
          title="Open Follow-Ups"
          value={parsed.care.open_follow_ups}
          subtitle="Care cases"
          tone="warning"
        />
        <StatCard
          title="Upcoming Programs"
          value={parsed.programs.upcoming}
          subtitle="Scheduled events"
          tone="soft"
        />
      </div>

      <div className="dashboard-section">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">Quick Actions</p>
            <h2>Move fast from the dashboard</h2>
          </div>
        </div>

        <div className="quick-action-grid">
          {quickActions.map((action) => (
            <QuickActionCard key={action.title} {...action} />
          ))}
        </div>
      </div>

      <div className="dashboard-v2-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Needs Attention</p>
              <h2>Priority ministry signals</h2>
            </div>
            <TrendingUp size={22} />
          </div>

          <div className="attention-list">
            {attentionItems.map((item) => {
              const Icon = item.icon;

              return (
                <a className={`attention-card attention-${item.tone}`} href={item.to} key={item.title}>
                  <div className="attention-icon">
                    <Icon size={21} />
                  </div>

                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.description}</p>
                  </div>

                  <span>{item.value}</span>
                </a>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Modules</p>
              <h2>System overview</h2>
            </div>
            <ShieldCheck size={22} />
          </div>

          <div className="module-mini-grid">
            {moduleCards.map((module) => {
              const Icon = module.icon;

              return (
                <a href={module.to} className="module-mini-card" key={module.title}>
                  <Icon size={22} />
                  <div>
                    <strong>{module.value}</strong>
                    <span>{module.title}</span>
                    <p>{module.subtitle}</p>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </div>

      <div className="dashboard-v2-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Care</p>
              <h2>Recent follow-ups</h2>
            </div>
            <HeartHandshake size={22} />
          </div>

          {recentFollowUps.length === 0 ? (
            <div className="compact-empty-state">
              <HeartHandshake size={32} />
              <strong>No open follow-up cases</strong>
              <p>Beautiful. Keep caring before cases become urgent.</p>
            </div>
          ) : (
            <div className="list-stack">
              {recentFollowUps.map((item) => (
                <a className="list-item clickable-list-item" href="/follow-up" key={item.id}>
                  <div>
                    <strong>{item.youth_name}</strong>
                    <p>{item.reason}</p>
                  </div>
                  <span className={`badge badge-${item.priority}`}>
                    {labelFromValue(item.priority)}
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Programs</p>
              <h2>Upcoming programs</h2>
            </div>
            <CalendarDays size={22} />
          </div>

          {upcomingPrograms.length === 0 ? (
            <div className="compact-empty-state">
              <CalendarDays size={32} />
              <strong>No upcoming programs</strong>
              <p>Create a training, prayer night, retreat, or Bible study event.</p>
            </div>
          ) : (
            <div className="list-stack">
              {upcomingPrograms.map((program) => (
                <a className="list-item clickable-list-item" href="/programs" key={program.id}>
                  <div>
                    <strong>{program.title}</strong>
                    <p>
                      {program.program_date}
                      {program.location ? ` • ${program.location}` : ''}
                    </p>
                  </div>
                  <span className="badge badge-default">
                    {program.coming_count ?? 0} coming
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="dashboard-v2-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Communication</p>
              <h2>Recent announcements</h2>
            </div>
            <Megaphone size={22} />
          </div>

          {recentAnnouncements.length === 0 ? (
            <div className="compact-empty-state">
              <Megaphone size={32} />
              <strong>No announcements yet</strong>
              <p>Post reminders, updates, and volunteer calls.</p>
            </div>
          ) : (
            <div className="announcement-mini-list">
              {recentAnnouncements.map((item) => (
                <a className="announcement-mini-card" href="/announcements" key={item.id}>
                  <span>{labelFromValue(item.announcement_type)}</span>
                  <strong>{item.title}</strong>
                  <p>{item.body}</p>
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">E-Library</p>
              <h2>Featured resources</h2>
            </div>
            <Library size={22} />
          </div>

          {featuredResources.length === 0 ? (
            <div className="compact-empty-state">
              <Library size={32} />
              <strong>No featured resources</strong>
              <p>Feature devotionals, PDFs, audio, or Bible study materials.</p>
            </div>
          ) : (
            <div className="announcement-mini-list">
              {featuredResources.map((item) => (
                <a
                  className="announcement-mini-card"
                  href={item.file_url || item.external_url || '/library'}
                  target={item.file_url || item.external_url ? '_blank' : '_self'}
                  rel="noreferrer"
                  key={item.id}
                >
                  <span>{labelFromValue(item.resource_type)}</span>
                  <strong>{item.title}</strong>
                  <p>{item.description || 'Featured discipleship resource.'}</p>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="final-system-strip">
        <Plus size={18} />
        <span>
          System flow: Youth Profile → Bible Study → Attendance → Follow-Up →
          Prayer → Programs → Library → Serving → Discipleship → Reports
        </span>
      </div>
    </section>
  );
}