import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  RefreshCcw,
  Star,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

function labelFromValue(value) {
  if (!value) return 'Resource';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export default function YouthPortalResourcesPage() {
  const { user } = useAuth();
  const { selectedChurch } = useChurch();

  const [resources, setResources] = useState([]);
  const [activities, setActivities] = useState([]);
  const [searchText, setSearchText] = useState('');

  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function loadResources() {
    if (!selectedChurch?.id || !user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const [resourcesResult, activitiesResult] = await Promise.all([
      supabase
        .from('v_library_item_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('is_published', true)
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false }),

      supabase
        .from('portal_resource_activity')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('profile_id', user.id),
    ]);

    if (resourcesResult.error || activitiesResult.error) {
      setErrorMessage(
        resourcesResult.error?.message ||
          activitiesResult.error?.message ||
          'Could not load resources.'
      );
      setLoading(false);
      return;
    }

    setResources(resourcesResult.data ?? []);
    setActivities(activitiesResult.data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadResources();
  }, [selectedChurch?.id, user?.id]);

  const activityMap = useMemo(() => {
    const map = new Map();

    activities.forEach((activity) => {
      map.set(activity.library_item_id, activity);
    });

    return map;
  }, [activities]);

  const filteredResources = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return resources.filter((item) => {
      if (!query) return true;

      return (
        item.title?.toLowerCase().includes(query) ||
        item.description?.toLowerCase().includes(query) ||
        item.category_name?.toLowerCase().includes(query) ||
        item.resource_type?.toLowerCase().includes(query)
      );
    });
  }, [resources, searchText]);

  async function saveActivity(resource, patch) {
    const existing = activityMap.get(resource.id);

    setSavingId(resource.id);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = {
      church_id: selectedChurch.id,
      library_item_id: resource.id,
      profile_id: user.id,
      is_bookmarked: existing?.is_bookmarked ?? false,
      completed_at: existing?.completed_at ?? null,
      updated_at: new Date().toISOString(),
      ...patch,
    };

    const { error } = await supabase.from('portal_resource_activity').upsert(
      payload,
      {
        onConflict: 'church_id,library_item_id,profile_id',
      }
    );

    if (error) {
      setErrorMessage(error.message);
      setSavingId('');
      return;
    }

    setSavingId('');
    setSuccessMessage('Resource activity saved.');
    await loadResources();
  }

  if (loading) {
    return <LoadingScreen message="Loading resources..." />;
  }

  return (
    <section className="portal-stack">
      <div className="portal-section-header">
        <div>
          <p className="eyebrow">Resources</p>
          <h1 className="portal-page-title">Youth e-library</h1>
          <p className="muted">
            Open discipleship materials, bookmark helpful resources, and mark
            completed items.
          </p>
        </div>

        <button className="ghost-button" onClick={loadResources}>
          <RefreshCcw size={17} />
          Refresh
        </button>
      </div>

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="portal-search-row">
        <input
          value={searchText}
          onChange={(event) => setSearchText(event.target.value)}
          placeholder="Search resources..."
        />
      </div>

      {filteredResources.length === 0 ? (
        <div className="portal-empty-card">
          <BookOpen size={38} />
          <strong>No resources found</strong>
          <p>Published resources will appear here.</p>
        </div>
      ) : (
        <div className="portal-card-grid">
          {filteredResources.map((resource) => {
            const activity = activityMap.get(resource.id);
            const isBookmarked = Boolean(activity?.is_bookmarked);
            const isCompleted = Boolean(activity?.completed_at);
            const link = resource.file_url || resource.external_url;

            return (
              <article className="portal-card" key={resource.id}>
                <div className="portal-resource-icon">
                  <BookOpen size={38} />
                </div>

                <div className="portal-card-body">
                  <span className="portal-tag">
                    {labelFromValue(resource.resource_type)}
                  </span>

                  <h3>{resource.title}</h3>

                  <p>{resource.description || 'Open this discipleship resource.'}</p>

                  <div className="portal-meta-list">
                    <span>{resource.language || 'Language not set'}</span>
                    <span>{resource.category_name || 'Uncategorized'}</span>
                    {resource.is_featured && <span>Featured</span>}
                  </div>

                  <div className="portal-action-row">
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

                    <button
                      className={isBookmarked ? 'primary-button small' : 'ghost-button'}
                      onClick={() =>
                        saveActivity(resource, {
                          is_bookmarked: !isBookmarked,
                        })
                      }
                      disabled={savingId === resource.id}
                    >
                      <Star size={16} />
                      {isBookmarked ? 'Bookmarked' : 'Bookmark'}
                    </button>

                    <button
                      className={isCompleted ? 'primary-button small' : 'ghost-button'}
                      onClick={() =>
                        saveActivity(resource, {
                          completed_at: isCompleted ? null : new Date().toISOString(),
                        })
                      }
                      disabled={savingId === resource.id}
                    >
                      <CheckCircle2 size={16} />
                      {isCompleted ? 'Completed' : 'Mark Complete'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}