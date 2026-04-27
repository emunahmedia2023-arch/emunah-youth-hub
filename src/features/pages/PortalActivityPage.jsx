import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  HeartHandshake,
  RefreshCcw,
  ShieldCheck,
  Star,
  UserCheck,
  Users,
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

const prayerStatusOptions = [
  { value: 'open', label: 'Open' },
  { value: 'praying', label: 'Praying' },
  { value: 'answered', label: 'Answered' },
  { value: 'closed', label: 'Closed' },
];

const careStatusOptions = [
  { value: 'none', label: 'No Care Action' },
  { value: 'needs_follow_up', label: 'Needs Follow-Up' },
  { value: 'in_care', label: 'In Care' },
  { value: 'resolved', label: 'Resolved' },
];

export default function PortalActivityPage() {
  const { user } = useAuth();

  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isLeader,
    isContentManager,
  } = useChurch();

  const canViewActivity =
    isSuperAdmin ||
    isYouthAdmin ||
    isCommitteeMember ||
    isLeader ||
    isContentManager;

  const canUpdatePrayer =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isLeader;

  const [activeTab, setActiveTab] = useState('registrations');

  const [stats, setStats] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [prayers, setPrayers] = useState([]);
  const [resourceActivities, setResourceActivities] = useState([]);
  const [leaders, setLeaders] = useState([]);

  const [registrationFilter, setRegistrationFilter] = useState('all');
  const [prayerFilter, setPrayerFilter] = useState('all');
  const [careFilter, setCareFilter] = useState('all');
  const [resourceFilter, setResourceFilter] = useState('all');

  const [noteInputs, setNoteInputs] = useState({});

  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function loadLeaders() {
    if (!selectedChurch?.id) return;

    const { data: roleRows, error: roleError } = await supabase
      .from('user_roles')
      .select('profile_id, role')
      .eq('church_id', selectedChurch.id)
      .eq('is_active', true)
      .in('role', ['super_admin', 'youth_admin', 'committee_member', 'bible_study_leader']);

    if (roleError) {
      console.warn('Could not load leaders:', roleError.message);
      setLeaders([]);
      return;
    }

    const profileIds = Array.from(
      new Set((roleRows ?? []).map((row) => row.profile_id).filter(Boolean))
    );

    if (profileIds.length === 0) {
      setLeaders([]);
      return;
    }

    const { data: profileRows, error: profileError } = await supabase
      .from('profiles')
      .select('id, full_name, phone')
      .in('id', profileIds)
      .order('full_name', { ascending: true });

    if (profileError) {
      console.warn('Could not load leader profiles:', profileError.message);
      setLeaders([]);
      return;
    }

    setLeaders(profileRows ?? []);
  }

  async function loadActivity() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    if (!canViewActivity) {
      setErrorMessage('You do not have permission to view portal activity.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setSuccessMessage('');

    const [
      statsResult,
      registrationsResult,
      prayersResult,
      resourceActivitiesResult,
    ] = await Promise.all([
      supabase.rpc('get_portal_activity_stats', {
        p_church_id: selectedChurch.id,
      }),

      supabase
        .from('v_portal_program_registration_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .order('created_at', { ascending: false }),

      supabase
        .from('v_portal_prayer_request_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .order('created_at', { ascending: false }),

      supabase
        .from('v_portal_resource_activity_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .order('updated_at', { ascending: false }),
    ]);

    const firstError =
      statsResult.error ||
      registrationsResult.error ||
      prayersResult.error ||
      resourceActivitiesResult.error;

    if (firstError) {
      setErrorMessage(firstError.message);
      setLoading(false);
      return;
    }

    setStats(statsResult.data);
    setRegistrations(registrationsResult.data ?? []);
    setPrayers(prayersResult.data ?? []);
    setResourceActivities(resourceActivitiesResult.data ?? []);

    await loadLeaders();

    setLoading(false);
  }

  useEffect(() => {
    loadActivity();
  }, [selectedChurch?.id]);

  const filteredRegistrations = useMemo(() => {
    if (registrationFilter === 'all') return registrations;

    return registrations.filter(
      (item) => item.registration_status === registrationFilter
    );
  }, [registrations, registrationFilter]);

  const filteredPrayers = useMemo(() => {
    return prayers.filter((item) => {
      const matchesPrayer =
        prayerFilter === 'all' || item.status === prayerFilter;

      const matchesCare =
        careFilter === 'all' || item.care_status === careFilter;

      return matchesPrayer && matchesCare;
    });
  }, [prayers, prayerFilter, careFilter]);

  const filteredResourceActivities = useMemo(() => {
    if (resourceFilter === 'bookmarked') {
      return resourceActivities.filter((item) => item.is_bookmarked);
    }

    if (resourceFilter === 'completed') {
      return resourceActivities.filter((item) => item.completed_at);
    }

    return resourceActivities;
  }, [resourceActivities, resourceFilter]);

  function updateNoteInput(prayerId, value) {
    setNoteInputs((current) => ({
      ...current,
      [prayerId]: value,
    }));
  }

  async function updatePrayerStatus(prayer, status) {
    if (!canUpdatePrayer) {
      setErrorMessage('You do not have permission to update prayer status.');
      return;
    }

    setSavingId(prayer.id);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('portal_prayer_requests')
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', prayer.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSavingId('');
      return;
    }

    setSavingId('');
    setSuccessMessage(`Prayer request marked as ${labelFromValue(status)}.`);
    await loadActivity();
  }

  async function updatePrayerCare(prayer, patch) {
    if (!canUpdatePrayer) {
      setErrorMessage('You do not have permission to update prayer care.');
      return;
    }

    const finalPatch = {
      ...patch,
      care_updated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (patch.care_status === 'resolved') {
      finalPatch.resolved_at = new Date().toISOString();
    }

    if (patch.care_status && patch.care_status !== 'resolved') {
      finalPatch.resolved_at = null;
    }

    setSavingId(prayer.id);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('portal_prayer_requests')
      .update(finalPatch)
      .eq('id', prayer.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSavingId('');
      return;
    }

    setSavingId('');
    setSuccessMessage('Prayer care updated.');
    await loadActivity();
  }

  async function addCareNote(prayer) {
    const note = noteInputs[prayer.id]?.trim();

    if (!note) {
      setErrorMessage('Write a care note first.');
      return;
    }

    setSavingId(prayer.id);
    setErrorMessage('');
    setSuccessMessage('');

    const { error: noteError } = await supabase
      .from('portal_prayer_care_notes')
      .insert({
        church_id: selectedChurch.id,
        portal_prayer_request_id: prayer.id,
        note,
        created_by: user?.id ?? null,
      });

    if (noteError) {
      setErrorMessage(noteError.message);
      setSavingId('');
      return;
    }

    const { error: updateError } = await supabase
      .from('portal_prayer_requests')
      .update({
        care_note: note,
        care_updated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', prayer.id)
      .eq('church_id', selectedChurch.id);

    if (updateError) {
      setErrorMessage(updateError.message);
      setSavingId('');
      return;
    }

    setNoteInputs((current) => ({
      ...current,
      [prayer.id]: '',
    }));

    setSavingId('');
    setSuccessMessage('Care note added.');
    await loadActivity();
  }

  if (loading) {
    return <LoadingScreen message="Loading portal activity..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Portal Activity</p>
          <h1>Youth portal inbox</h1>
          <p className="muted">
            Review youth registrations, prayer submissions, bookmarks, completed
            resources, and care actions from the youth portal.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadActivity}>
            <RefreshCcw size={17} />
            Refresh
          </button>
        </div>
      </div>

      {!canViewActivity && (
        <div className="error-box">
          You do not have permission to view this activity inbox.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Registered</p>
          <h3>{stats?.program_registrations ?? 0}</h3>
          <span>Program signups</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Needs Follow-Up</p>
          <h3>{stats?.needs_follow_up_prayers ?? 0}</h3>
          <span>Prayer care alerts</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>In Care</p>
          <h3>{stats?.in_care_prayers ?? 0}</h3>
          <span>Being followed up</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Completed</p>
          <h3>{stats?.completed_resources ?? 0}</h3>
          <span>Completed resources</span>
        </article>
      </div>

      <div className="tab-row">
        <button
          className={
            activeTab === 'registrations' ? 'tab-button active-tab' : 'tab-button'
          }
          onClick={() => setActiveTab('registrations')}
        >
          <CalendarDays size={17} />
          Registrations
        </button>

        <button
          className={activeTab === 'prayers' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('prayers')}
        >
          <HeartHandshake size={17} />
          Prayer Inbox
        </button>

        <button
          className={
            activeTab === 'resources' ? 'tab-button active-tab' : 'tab-button'
          }
          onClick={() => setActiveTab('resources')}
        >
          <BookOpen size={17} />
          Resource Activity
        </button>
      </div>

      {activeTab === 'registrations' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Program Registrations</p>
              <h2>Youth signups from portal</h2>
            </div>

            <select
              className="select compact-select"
              value={registrationFilter}
              onChange={(event) => setRegistrationFilter(event.target.value)}
            >
              <option value="all">All</option>
              <option value="registered">Registered</option>
              <option value="interested">Interested</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {filteredRegistrations.length === 0 ? (
            <div className="empty-state">
              <Users size={44} />
              <h2>No registrations found</h2>
              <p>Youth program registrations will appear here.</p>
            </div>
          ) : (
            <div className="portal-admin-card-grid">
              {filteredRegistrations.map((item) => (
                <article className="portal-admin-card" key={item.id}>
                  <div className="portal-admin-card-top">
                    <div>
                      <strong>{item.youth_name || 'Unknown youth'}</strong>
                      <span>{item.youth_phone || 'No phone'}</span>
                    </div>

                    <span
                      className={`portal-status-pill ${item.registration_status}`}
                    >
                      {labelFromValue(item.registration_status)}
                    </span>
                  </div>

                  <h3>{item.program_title}</h3>

                  <div className="portal-admin-meta">
                    <span>Program Date: {formatDate(item.program_date)}</span>
                    <span>Location: {item.location || 'Not set'}</span>
                    <span>Program Status: {labelFromValue(item.program_status)}</span>
                    <span>Registered: {formatDateTime(item.created_at)}</span>
                  </div>

                  {item.note && <p>{item.note}</p>}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'prayers' && (
        <div className="panel">
          <div className="panel-header portal-filter-header">
            <div>
              <p className="eyebrow">Prayer Inbox</p>
              <h2>Youth prayer requests and care actions</h2>
            </div>

            <div className="portal-filter-row">
              <select
                className="select compact-select"
                value={prayerFilter}
                onChange={(event) => setPrayerFilter(event.target.value)}
              >
                <option value="all">All Prayer Status</option>
                {prayerStatusOptions.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>

              <select
                className="select compact-select"
                value={careFilter}
                onChange={(event) => setCareFilter(event.target.value)}
              >
                <option value="all">All Care Status</option>
                {careStatusOptions.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredPrayers.length === 0 ? (
            <div className="empty-state">
              <HeartHandshake size={44} />
              <h2>No prayer requests found</h2>
              <p>Youth prayer submissions will appear here.</p>
            </div>
          ) : (
            <div className="portal-admin-card-grid prayer-care-card-grid">
              {filteredPrayers.map((item) => (
                <article className="portal-admin-card prayer-admin-card" key={item.id}>
                  <div className="portal-admin-card-top">
                    <div>
                      <strong>{item.youth_name || 'Unknown youth'}</strong>
                      <span>{item.youth_phone || 'No phone'}</span>
                    </div>

                    <div className="portal-activity-icons">
                      <span className={`portal-status-pill ${item.status}`}>
                        {labelFromValue(item.status)}
                      </span>

                      <span className={`portal-status-pill care-${item.care_status}`}>
                        {labelFromValue(item.care_status)}
                      </span>
                    </div>
                  </div>

                  <h3>{item.title}</h3>
                  <p>{item.body}</p>

                  <div className="portal-admin-meta">
                    <span>
                      Privacy: {item.is_private ? 'Private leaders only' : 'Can be shared'}
                    </span>
                    <span>Submitted: {formatDateTime(item.created_at)}</span>
                    <span>Assigned To: {item.assigned_to_name || 'Not assigned'}</span>
                    <span>Care Notes: {item.care_note_count ?? 0}</span>
                    <span>Latest Note: {item.latest_care_note || '—'}</span>
                    <span>
                      Resolved: {item.resolved_at ? formatDateTime(item.resolved_at) : 'No'}
                    </span>
                  </div>

                  {canUpdatePrayer && (
                    <div className="portal-care-controls">
                      <div className="portal-care-row">
                        <label>
                          Prayer Status
                          <select
                            value={item.status}
                            onChange={(event) =>
                              updatePrayerStatus(item, event.target.value)
                            }
                            disabled={savingId === item.id}
                          >
                            {prayerStatusOptions.map((status) => (
                              <option key={status.value} value={status.value}>
                                {status.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label>
                          Care Status
                          <select
                            value={item.care_status || 'none'}
                            onChange={(event) =>
                              updatePrayerCare(item, {
                                care_status: event.target.value,
                              })
                            }
                            disabled={savingId === item.id}
                          >
                            {careStatusOptions.map((status) => (
                              <option key={status.value} value={status.value}>
                                {status.label}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <label>
                        Assign To
                        <select
                          value={item.assigned_to || ''}
                          onChange={(event) =>
                            updatePrayerCare(item, {
                              assigned_to: event.target.value || null,
                            })
                          }
                          disabled={savingId === item.id}
                        >
                          <option value="">Not assigned</option>
                          {leaders.map((leader) => (
                            <option key={leader.id} value={leader.id}>
                              {leader.full_name || 'Unnamed leader'} —{' '}
                              {leader.phone || 'No phone'}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Internal Care Note
                        <textarea
                          value={noteInputs[item.id] ?? ''}
                          onChange={(event) =>
                            updateNoteInput(item.id, event.target.value)
                          }
                          placeholder="Write an internal care note..."
                          rows={3}
                        />
                      </label>

                      <div className="card-actions">
                        <button
                          className="ghost-button"
                          onClick={() =>
                            updatePrayerCare(item, {
                              care_status: 'needs_follow_up',
                            })
                          }
                          disabled={savingId === item.id}
                        >
                          <ShieldCheck size={16} />
                          Needs Follow-Up
                        </button>

                        <button
                          className="ghost-button"
                          onClick={() =>
                            updatePrayerCare(item, {
                              care_status: 'in_care',
                            })
                          }
                          disabled={savingId === item.id}
                        >
                          <UserCheck size={16} />
                          In Care
                        </button>

                        <button
                          className="ghost-button"
                          onClick={() =>
                            updatePrayerCare(item, {
                              care_status: 'resolved',
                              status: item.status === 'open' ? 'closed' : item.status,
                            })
                          }
                          disabled={savingId === item.id}
                        >
                          <CheckCircle2 size={16} />
                          Resolved
                        </button>

                        <button
                          className="primary-button small"
                          onClick={() => addCareNote(item)}
                          disabled={savingId === item.id}
                        >
                          Add Note
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'resources' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Resource Activity</p>
              <h2>Bookmarks and completed resources</h2>
            </div>

            <select
              className="select compact-select"
              value={resourceFilter}
              onChange={(event) => setResourceFilter(event.target.value)}
            >
              <option value="all">All activity</option>
              <option value="bookmarked">Bookmarked</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {filteredResourceActivities.length === 0 ? (
            <div className="empty-state">
              <BookOpen size={44} />
              <h2>No resource activity found</h2>
              <p>Youth bookmarks and completed resources will appear here.</p>
            </div>
          ) : (
            <div className="portal-admin-card-grid">
              {filteredResourceActivities.map((item) => {
                const link = item.file_url || item.external_url;

                return (
                  <article className="portal-admin-card" key={item.id}>
                    <div className="portal-admin-card-top">
                      <div>
                        <strong>{item.youth_name || 'Unknown youth'}</strong>
                        <span>{item.youth_phone || 'No phone'}</span>
                      </div>

                      <div className="portal-activity-icons">
                        {item.is_bookmarked && (
                          <span className="portal-status-pill open">
                            <Star size={15} />
                            Bookmarked
                          </span>
                        )}

                        {item.completed_at && (
                          <span className="portal-status-pill success">
                            <CheckCircle2 size={15} />
                            Completed
                          </span>
                        )}
                      </div>
                    </div>

                    <h3>{item.resource_title}</h3>

                    <div className="portal-admin-meta">
                      <span>Type: {labelFromValue(item.resource_type)}</span>
                      <span>Category: {item.category_name || 'Uncategorized'}</span>
                      <span>Language: {item.language || '—'}</span>
                      <span>Updated: {formatDateTime(item.updated_at)}</span>
                      <span>
                        Completed:{' '}
                        {item.completed_at ? formatDateTime(item.completed_at) : 'No'}
                      </span>
                    </div>

                    {link && (
                      <div className="card-actions">
                        <a
                          className="ghost-button"
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <ExternalLink size={16} />
                          Open Resource
                        </a>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}