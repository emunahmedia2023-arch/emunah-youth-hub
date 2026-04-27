import { useEffect, useMemo, useState } from 'react';
import { HeartHandshake, Lock, RefreshCcw, Send } from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const emptyForm = {
  title: '',
  body: '',
  is_private: true,
};

function labelFromValue(value) {
  if (!value) return 'Open';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export default function YouthPortalPrayerPage() {
  const { user } = useAuth();
  const { selectedChurch } = useChurch();

  const [form, setForm] = useState(emptyForm);
  const [requests, setRequests] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function loadRequests() {
    if (!selectedChurch?.id || !user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('portal_prayer_requests')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .eq('profile_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setRequests(data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadRequests();
  }, [selectedChurch?.id, user?.id]);

  const stats = useMemo(
    () => ({
      total: requests.length,
      open: requests.filter((item) => item.status === 'open').length,
      answered: requests.filter((item) => item.status === 'answered').length,
    }),
    [requests]
  );

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!form.title.trim()) {
      setErrorMessage('Prayer request title is required.');
      return;
    }

    if (!form.body.trim()) {
      setErrorMessage('Please write your prayer request.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.from('portal_prayer_requests').insert({
      church_id: selectedChurch.id,
      profile_id: user.id,
      title: form.title.trim(),
      body: form.body.trim(),
      is_private: Boolean(form.is_private),
      status: 'open',
    });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setForm(emptyForm);
    setSaving(false);
    setSuccessMessage('Prayer request submitted.');
    await loadRequests();
  }

  if (loading) {
    return <LoadingScreen message="Loading prayer requests..." />;
  }

  return (
    <section className="portal-stack">
      <div className="portal-section-header">
        <div>
          <p className="eyebrow">Prayer</p>
          <h1 className="portal-page-title">Share a prayer request</h1>
          <p className="muted">
            Send prayer needs to your youth ministry leaders. You can keep the
            request private.
          </p>
        </div>

        <button className="ghost-button" onClick={loadRequests}>
          <RefreshCcw size={17} />
          Refresh
        </button>
      </div>

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="portal-stat-grid">
        <article>
          <HeartHandshake size={22} />
          <strong>{stats.total}</strong>
          <span>Total Requests</span>
        </article>

        <article>
          <Send size={22} />
          <strong>{stats.open}</strong>
          <span>Open</span>
        </article>

        <article>
          <Lock size={22} />
          <strong>{stats.answered}</strong>
          <span>Answered</span>
        </article>
      </div>

      <div className="portal-prayer-grid">
        <div className="portal-form-card">
          <p className="eyebrow">New Request</p>
          <h2>How can we pray for you?</h2>

          <form className="portal-form" onSubmit={handleSubmit}>
            <label>
              Title *
              <input
                value={form.title}
                onChange={(event) => updateForm('title', event.target.value)}
                placeholder="Example: Pray for my exams"
                required
              />
            </label>

            <label>
              Prayer Request *
              <textarea
                value={form.body}
                onChange={(event) => updateForm('body', event.target.value)}
                placeholder="Write your prayer request..."
                rows={7}
                required
              />
            </label>

            <label>
              Privacy
              <select
                value={form.is_private ? 'private' : 'shared'}
                onChange={(event) =>
                  updateForm('is_private', event.target.value === 'private')
                }
              >
                <option value="private">Private — leaders only</option>
                <option value="shared">Can be shared with prayer team</option>
              </select>
            </label>

            <button className="primary-button small" type="submit" disabled={saving}>
              <Send size={17} />
              {saving ? 'Submitting...' : 'Submit Prayer Request'}
            </button>
          </form>
        </div>

        <div className="portal-form-card">
          <p className="eyebrow">My Requests</p>
          <h2>Prayer history</h2>

          {requests.length === 0 ? (
            <div className="portal-empty-card small-empty">
              <HeartHandshake size={32} />
              <strong>No prayer requests yet</strong>
              <p>Your submitted prayer requests will appear here.</p>
            </div>
          ) : (
            <div className="portal-prayer-list">
              {requests.map((request) => (
                <article className="portal-prayer-card" key={request.id}>
                  <div className="portal-prayer-top">
                    <strong>{request.title}</strong>
                    <span className={`portal-status-pill ${request.status}`}>
                      {labelFromValue(request.status)}
                    </span>
                  </div>

                  <p>{request.body}</p>

                  <div className="portal-meta-list">
                    <span>
                      {request.is_private ? 'Private request' : 'Can be shared'}
                    </span>
                    <span>
                      {new Date(request.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}