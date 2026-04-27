import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  HeartHandshake,
  RefreshCcw,
  Star,
  UserCircle2,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatDate(value) {
  if (!value) return '—';

  return new Date(value).toLocaleDateString('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(value) {
  if (!value) return '—';

  return new Date(value).toLocaleString('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function YouthPortalMyJourneyPage() {
  const { user, profile } = useAuth();
  const { selectedChurch } = useChurch();

  const [registrations, setRegistrations] = useState([]);
  const [prayers, setPrayers] = useState([]);
  const [resources, setResources] = useState([]);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  async function loadJourney() {
    if (!selectedChurch?.id || !user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const [registrationsResult, prayersResult, resourcesResult] =
      await Promise.all([
        supabase
          .from('v_portal_program_registration_overview')
          .select('*')
          .eq('church_id', selectedChurch.id)
          .eq('profile_id', user.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('portal_prayer_requests')
          .select('*')
          .eq('church_id', selectedChurch.id)
          .eq('profile_id', user.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('v_portal_resource_activity_overview')
          .select('*')
          .eq('church_id', selectedChurch.id)
          .eq('profile_id', user.id)
          .order('updated_at', { ascending: false }),
      ]);

    const firstError =
      registrationsResult.error || prayersResult.error || resourcesResult.error;

    if (firstError) {
      setErrorMessage(firstError.message);
      setLoading(false);
      return;
    }

    setRegistrations(registrationsResult.data ?? []);
    setPrayers(prayersResult.data ?? []);
    setResources(resourcesResult.data ?? []);

    setLoading(false);
  }

  useEffect(() => {
    loadJourney();
  }, [selectedChurch?.id, user?.id]);

  const stats = useMemo(
    () => ({
      registeredPrograms: registrations.filter(
        (item) => item.registration_status === 'registered'
      ).length,
      cancelledPrograms: registrations.filter(
        (item) => item.registration_status === 'cancelled'
      ).length,
      openPrayers: prayers.filter((item) =>
        ['open', 'praying'].includes(item.status)
      ).length,
      answeredPrayers: prayers.filter((item) => item.status === 'answered')
        .length,
      bookmarkedResources: resources.filter((item) => item.is_bookmarked).length,
      completedResources: resources.filter((item) => item.completed_at).length,
    }),
    [registrations, prayers, resources]
  );

  const bookmarkedResources = resources.filter((item) => item.is_bookmarked);
  const completedResources = resources.filter((item) => item.completed_at);

  if (loading) {
    return <LoadingScreen message="Loading your journey..." />;
  }

  return (
    <section className="portal-stack">
      <div className="journey-hero">
        <div>
          <p className="eyebrow">My Journey</p>
          <h1>{profile?.full_name || 'Youth Member'}, keep growing.</h1>
          <p>
            This is your personal youth ministry space — your programs, prayer
            requests, bookmarks, and completed resources.
          </p>
        </div>

        <div className="journey-profile-card">
          <UserCircle2 size={46} />
          <span>Logged in as</span>
          <strong>{profile?.full_name || 'Youth Member'}</strong>
          <p>{profile?.phone || 'No phone added yet'}</p>
        </div>
      </div>

      <div className="portal-section-header">
        <div>
          <p className="eyebrow">Overview</p>
          <h2>Personal activity</h2>
        </div>

        <button className="ghost-button" onClick={loadJourney}>
          <RefreshCcw size={17} />
          Refresh
        </button>
      </div>

      {errorMessage && <div className="error-box">{errorMessage}</div>}

      <div className="portal-stat-grid journey-stat-grid">
        <article>
          <CalendarDays size={22} />
          <strong>{stats.registeredPrograms}</strong>
          <span>Registered Programs</span>
        </article>

        <article>
          <HeartHandshake size={22} />
          <strong>{stats.openPrayers}</strong>
          <span>Open Prayers</span>
        </article>

        <article>
          <Star size={22} />
          <strong>{stats.bookmarkedResources}</strong>
          <span>Bookmarked</span>
        </article>

        <article>
          <CheckCircle2 size={22} />
          <strong>{stats.completedResources}</strong>
          <span>Completed</span>
        </article>
      </div>

      <div className="journey-grid">
        <section className="journey-panel">
          <div className="journey-panel-header">
            <div>
              <p className="eyebrow">Programs</p>
              <h2>My registered programs</h2>
            </div>
            <CalendarDays size={22} />
          </div>

          {registrations.length === 0 ? (
            <div className="portal-empty-card small-empty">
              <CalendarDays size={32} />
              <strong>No program activity yet</strong>
              <p>Register for youth programs and they will appear here.</p>
            </div>
          ) : (
            <div className="journey-list">
              {registrations.slice(0, 6).map((item) => (
                <article className="journey-list-card" key={item.id}>
                  <div>
                    <strong>{item.program_title}</strong>
                    <span>{formatDate(item.program_date)}</span>
                    <p>{item.location || 'Location not set'}</p>
                  </div>

                  <span
                    className={`portal-status-pill ${item.registration_status}`}
                  >
                    {labelFromValue(item.registration_status)}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="journey-panel">
          <div className="journey-panel-header">
            <div>
              <p className="eyebrow">Prayer</p>
              <h2>My prayer requests</h2>
            </div>
            <HeartHandshake size={22} />
          </div>

          {prayers.length === 0 ? (
            <div className="portal-empty-card small-empty">
              <HeartHandshake size={32} />
              <strong>No prayer requests yet</strong>
              <p>When you submit prayer requests, they will appear here.</p>
            </div>
          ) : (
            <div className="journey-list">
              {prayers.slice(0, 6).map((item) => (
                <article className="journey-list-card" key={item.id}>
                  <div>
                    <strong>{item.title}</strong>
                    <span>{formatDateTime(item.created_at)}</span>
                    <p>{item.body}</p>
                  </div>

                  <span className={`portal-status-pill ${item.status}`}>
                    {labelFromValue(item.status)}
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="journey-grid">
        <section className="journey-panel">
          <div className="journey-panel-header">
            <div>
              <p className="eyebrow">Bookmarks</p>
              <h2>Saved resources</h2>
            </div>
            <Star size={22} />
          </div>

          {bookmarkedResources.length === 0 ? (
            <div className="portal-empty-card small-empty">
              <Star size={32} />
              <strong>No bookmarks yet</strong>
              <p>Bookmark helpful resources from the e-library.</p>
            </div>
          ) : (
            <div className="journey-list">
              {bookmarkedResources.slice(0, 6).map((item) => {
                const link = item.file_url || item.external_url;

                return (
                  <article className="journey-list-card" key={item.id}>
                    <div>
                      <strong>{item.resource_title}</strong>
                      <span>{labelFromValue(item.resource_type)}</span>
                      <p>{item.category_name || 'Uncategorized'}</p>
                    </div>

                    {link && (
                      <a
                        className="ghost-button"
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink size={16} />
                        Open
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="journey-panel">
          <div className="journey-panel-header">
            <div>
              <p className="eyebrow">Completed</p>
              <h2>Completed resources</h2>
            </div>
            <CheckCircle2 size={22} />
          </div>

          {completedResources.length === 0 ? (
            <div className="portal-empty-card small-empty">
              <CheckCircle2 size={32} />
              <strong>No completed resources yet</strong>
              <p>Mark resources complete when you finish studying them.</p>
            </div>
          ) : (
            <div className="journey-list">
              {completedResources.slice(0, 6).map((item) => {
                const link = item.file_url || item.external_url;

                return (
                  <article className="journey-list-card" key={item.id}>
                    <div>
                      <strong>{item.resource_title}</strong>
                      <span>
                        Completed {formatDateTime(item.completed_at)}
                      </span>
                      <p>{item.category_name || 'Uncategorized'}</p>
                    </div>

                    {link && (
                      <a
                        className="ghost-button"
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <BookOpen size={16} />
                        Open
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="portal-closing-strip">
        <CheckCircle2 size={20} />
        <span>
          Your journey is not measured only by attendance, but by growth,
          faithfulness, service, and obedience.
        </span>
      </div>
    </section>
  );
}