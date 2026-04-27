import { useEffect, useMemo, useState } from 'react';
import { Flame, RefreshCcw, Search } from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

function formatDate(value) {
  if (!value) return '—';

  return new Date(value).toLocaleDateString('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function YouthPortalDevotionalsPage() {
  const { selectedChurch } = useChurch();

  const [devotionals, setDevotionals] = useState([]);
  const [searchText, setSearchText] = useState('');

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  async function loadDevotionals() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('devotionals')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .eq('is_published', true)
      .order('devotional_date', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setDevotionals(data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadDevotionals();
  }, [selectedChurch?.id]);

  const filteredDevotionals = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    if (!query) return devotionals;

    return devotionals.filter((item) => {
      return (
        item.title?.toLowerCase().includes(query) ||
        item.body?.toLowerCase().includes(query) ||
        item.verse_reference?.toLowerCase().includes(query) ||
        item.verse_text?.toLowerCase().includes(query)
      );
    });
  }, [devotionals, searchText]);

  if (loading) {
    return <LoadingScreen message="Loading devotionals..." />;
  }

  return (
    <section className="portal-stack">
      <div className="devotional-page-hero">
        <div>
          <p className="eyebrow">Devotionals</p>
          <h1>Daily encouragement for your walk with God.</h1>
          <p>
            Read, reflect, pray, and keep growing. These devotionals are here to
            help you stay spiritually awake and grounded.
          </p>
        </div>

        <div className="devotional-hero-icon">
          <Flame size={52} />
        </div>
      </div>

      <div className="portal-section-header">
        <div>
          <p className="eyebrow">Latest</p>
          <h2>Published devotionals</h2>
        </div>

        <button className="ghost-button" onClick={loadDevotionals}>
          <RefreshCcw size={17} />
          Refresh
        </button>
      </div>

      {errorMessage && <div className="error-box">{errorMessage}</div>}

      <div className="portal-search-row devotional-search-row">
        <Search size={18} />
        <input
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder="Search devotionals, verses, topics..."
        />
      </div>

      {filteredDevotionals.length === 0 ? (
        <div className="portal-empty-card">
          <Flame size={38} />
          <strong>No devotionals found</strong>
          <p>Published devotionals will appear here.</p>
        </div>
      ) : (
        <div className="devotional-reader-list">
          {filteredDevotionals.map((item) => (
            <article className="devotional-reader-card" key={item.id}>
              {item.image_url ? (
                <img src={item.image_url} alt={item.title} />
              ) : (
                <div className="devotional-reader-placeholder">
                  <Flame size={36} />
                </div>
              )}

              <div className="devotional-reader-body">
                <span>{formatDate(item.devotional_date)}</span>
                <h2>{item.title}</h2>

                {item.verse_reference && (
                  <strong className="verse-ref">{item.verse_reference}</strong>
                )}

                {item.verse_text && (
                  <p className="devotional-reader-verse">{item.verse_text}</p>
                )}

                <p>{item.body}</p>

                {item.reflection_question && (
                  <div className="note-box">
                    <span>Reflection Question</span>
                    <p>{item.reflection_question}</p>
                  </div>
                )}

                {item.prayer_point && (
                  <div className="note-box">
                    <span>Prayer Point</span>
                    <p>{item.prayer_point}</p>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}