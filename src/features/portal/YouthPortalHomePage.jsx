import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Flame,
  HeartHandshake,
  Library,
  Megaphone,
  RefreshCcw,
  Sparkles,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

function labelFromValue(value) {
  if (!value) return 'General';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatDate(value) {
  if (!value) return 'Date not set';

  return new Date(value).toLocaleDateString('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function YouthPortalHomePage() {
  const { selectedChurch } = useChurch();

  const [announcements, setAnnouncements] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [resources, setResources] = useState([]);
  const [devotionals, setDevotionals] = useState([]);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  async function loadPortal() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const today = new Date().toISOString().slice(0, 10);

    const [
      announcementsResult,
      programsResult,
      resourcesResult,
      devotionalsResult,
    ] = await Promise.all([
      supabase
        .from('announcements')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('is_published', true)
        .order('created_at', { ascending: false })
        .limit(6),

      supabase
        .from('v_program_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('status', 'upcoming')
        .gte('program_date', today)
        .order('program_date', { ascending: true })
        .limit(6),

      supabase
        .from('v_library_item_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('is_published', true)
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(6),

      supabase
        .from('devotionals')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('is_published', true)
        .order('devotional_date', { ascending: false })
        .limit(4),
    ]);

    const firstError =
      announcementsResult.error ||
      programsResult.error ||
      resourcesResult.error ||
      devotionalsResult.error;

    if (firstError) {
      setErrorMessage(firstError.message);
      setLoading(false);
      return;
    }

    setAnnouncements(announcementsResult.data ?? []);
    setPrograms(programsResult.data ?? []);
    setResources(resourcesResult.data ?? []);
    setDevotionals(devotionalsResult.data ?? []);

    setLoading(false);
  }

  useEffect(() => {
    loadPortal();
  }, [selectedChurch?.id]);

  const heroStats = useMemo(
    () => ({
      announcements: announcements.length,
      programs: programs.length,
      resources: resources.length,
      devotionals: devotionals.length,
    }),
    [announcements, programs, resources, devotionals]
  );

  if (loading) {
    return <LoadingScreen message="Loading youth portal..." />;
  }

  return (
    <section className="portal-stack">
      <div className="portal-hero">
        <div>
          <p className="eyebrow">Youth Portal</p>
          <h1>Stay connected. Grow in faith. Serve with purpose.</h1>
          <p>
            This is your youth ministry space for announcements, programs,
            devotionals, and discipleship resources.
          </p>

          <div className="portal-hero-actions">
            <a href="#programs" className="primary-button small">
              <CalendarDays size={17} />
              See Programs
            </a>

            <a href="#resources" className="ghost-button">
              <BookOpen size={17} />
              Open Resources
            </a>
          </div>
        </div>

        <div className="portal-hero-card">
          <Sparkles size={38} />
          <span>Today’s encouragement</span>
          <strong>God is forming you, not wasting your season.</strong>
          <p>Keep showing up. Keep growing. Keep serving.</p>
        </div>
      </div>

      {errorMessage && <div className="error-box">{errorMessage}</div>}

      <div className="portal-stat-grid">
        <article>
          <Megaphone size={22} />
          <strong>{heroStats.announcements}</strong>
          <span>Announcements</span>
        </article>

        <article>
          <CalendarDays size={22} />
          <strong>{heroStats.programs}</strong>
          <span>Upcoming Programs</span>
        </article>

        <article>
          <Library size={22} />
          <strong>{heroStats.resources}</strong>
          <span>Resources</span>
        </article>

        <article>
          <Flame size={22} />
          <strong>{heroStats.devotionals}</strong>
          <span>Devotionals</span>
        </article>
      </div>

      <section id="announcements" className="portal-section">
        <div className="portal-section-header">
          <div>
            <p className="eyebrow">Announcements</p>
            <h2>Latest updates</h2>
          </div>

          <button className="ghost-button" onClick={loadPortal}>
            <RefreshCcw size={17} />
            Refresh
          </button>
        </div>

        {announcements.length === 0 ? (
          <div className="portal-empty-card">
            <Megaphone size={34} />
            <strong>No announcements yet</strong>
            <p>When leaders publish updates, they will appear here.</p>
          </div>
        ) : (
          <div className="portal-card-grid">
            {announcements.map((item) => (
              <article className="portal-card" key={item.id}>
                {item.image_url && (
                  <img
                    className="portal-card-image"
                    src={item.image_url}
                    alt={item.title}
                  />
                )}

                <div className="portal-card-body">
                  <span className="portal-tag">
                    {labelFromValue(item.announcement_type)}
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="programs" className="portal-section">
        <div className="portal-section-header">
          <div>
            <p className="eyebrow">Programs</p>
            <h2>Upcoming youth programs</h2>
          </div>
        </div>

        {programs.length === 0 ? (
          <div className="portal-empty-card">
            <CalendarDays size={34} />
            <strong>No upcoming programs</strong>
            <p>New youth events, trainings, and gatherings will appear here.</p>
          </div>
        ) : (
          <div className="portal-card-grid">
            {programs.map((program) => (
              <article className="portal-card" key={program.id}>
                {program.poster_url && (
                  <img
                    className="portal-card-image"
                    src={program.poster_url}
                    alt={program.title}
                  />
                )}

                <div className="portal-card-body">
                  <span className="portal-tag">{formatDate(program.program_date)}</span>
                  <h3>{program.title}</h3>
                  <p>{program.description || 'Program details will be shared soon.'}</p>

                  <div className="portal-meta-list">
                    <span>{program.location || 'Location not set'}</span>
                    <span>{program.coming_count ?? 0} coming</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section id="resources" className="portal-section">
        <div className="portal-section-header">
          <div>
            <p className="eyebrow">E-Library</p>
            <h2>Featured resources</h2>
          </div>
        </div>

        {resources.length === 0 ? (
          <div className="portal-empty-card">
            <Library size={34} />
            <strong>No resources yet</strong>
            <p>PDFs, audio teachings, links, and study materials will appear here.</p>
          </div>
        ) : (
          <div className="portal-card-grid">
            {resources.map((item) => (
              <a
                className="portal-card"
                key={item.id}
                href={item.file_url || item.external_url || '#'}
                target={item.file_url || item.external_url ? '_blank' : '_self'}
                rel="noreferrer"
              >
                <div className="portal-resource-icon">
                  <BookOpen size={34} />
                </div>

                <div className="portal-card-body">
                  <span className="portal-tag">{labelFromValue(item.resource_type)}</span>
                  <h3>{item.title}</h3>
                  <p>{item.description || 'Open this discipleship resource.'}</p>

                  <div className="portal-meta-list">
                    <span>{item.language || 'Language not set'}</span>
                    <span>{item.category_name || 'Uncategorized'}</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="portal-section">
        <div className="portal-section-header">
          <div>
            <p className="eyebrow">Devotionals</p>
            <h2>Recent devotionals</h2>
          </div>
        </div>

        {devotionals.length === 0 ? (
          <div className="portal-empty-card">
            <Flame size={34} />
            <strong>No devotionals yet</strong>
            <p>Daily devotionals and reflections will appear here.</p>
          </div>
        ) : (
          <div className="portal-devotional-list">
            {devotionals.map((item) => (
              <article className="portal-devotional-card" key={item.id}>
                {item.image_url ? (
                  <img src={item.image_url} alt={item.title} />
                ) : (
                  <div className="portal-devotional-placeholder">
                    <Flame size={28} />
                  </div>
                )}

                <div>
                  <span>{formatDate(item.devotional_date)}</span>
                  <h3>{item.title}</h3>

                  {item.verse_reference && <strong>{item.verse_reference}</strong>}

                  <p>{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="portal-closing-strip">
        <HeartHandshake size={20} />
        <span>
          You are not just attending youth ministry — you are being discipled,
          formed, and sent.
        </span>
      </div>
    </section>
  );
}