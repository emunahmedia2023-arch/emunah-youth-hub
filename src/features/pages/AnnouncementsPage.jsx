import FileUploadField from '../../components/FileUploadField';
import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Edit3,
  Megaphone,
  Plus,
  RefreshCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const emptyAnnouncementForm = {
  title: '',
  body: '',
  announcement_type: 'general',
  image_url: '',
  target_group_id: '',
  is_important: false,
  is_published: true,
  expires_at: '',
};

const announcementTypeOptions = [
  { value: 'general', label: 'General' },
  { value: 'bible_study', label: 'Bible Study' },
  { value: 'event', label: 'Event' },
  { value: 'volunteer_call', label: 'Volunteer Call' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'training', label: 'Training' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function cleanAnnouncementPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    title: form.title.trim(),
    body: form.body.trim(),
    announcement_type: form.announcement_type || 'general',
    image_url: form.image_url.trim() || null,
    target_group_id: form.target_group_id || null,
    is_important: Boolean(form.is_important),
    is_published: Boolean(form.is_published),
    expires_at: form.expires_at || null,
    created_by: userId || null,
  };
}

export default function AnnouncementsPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isContentManager,
  } = useChurch();

  const canManageAnnouncements =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isContentManager;

  const canDeleteAnnouncements = isSuperAdmin || isYouthAdmin;

  const [announcements, setAnnouncements] = useState([]);
  const [groups, setGroups] = useState([]);

  const [searchText, setSearchText] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [publishedFilter, setPublishedFilter] = useState('published');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState(null);
  const [form, setForm] = useState(emptyAnnouncementForm);

  async function loadAnnouncements() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('announcements')
      .select(
        `
        *,
        profiles:created_by (
          full_name
        ),
        bible_study_groups:target_group_id (
          name
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Announcement load error:', error.message);
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setAnnouncements(data ?? []);
    setLoading(false);
  }

  async function loadGroups() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('bible_study_groups')
      .select('id, name, is_active')
      .eq('church_id', selectedChurch.id)
      .order('name', { ascending: true });

    if (error) {
      console.error('Group load error:', error.message);
      return;
    }

    setGroups(data ?? []);
  }

  async function loadAll() {
    await Promise.all([loadAnnouncements(), loadGroups()]);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  const filteredAnnouncements = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return announcements.filter((item) => {
      const matchesSearch =
        !query ||
        item.title?.toLowerCase().includes(query) ||
        item.body?.toLowerCase().includes(query) ||
        item.profiles?.full_name?.toLowerCase().includes(query) ||
        item.bible_study_groups?.name?.toLowerCase().includes(query);

      const matchesType =
        typeFilter === 'all' || item.announcement_type === typeFilter;

      const matchesPublished =
        publishedFilter === 'all' ||
        (publishedFilter === 'published'
          ? item.is_published === true
          : item.is_published === false);

      return matchesSearch && matchesType && matchesPublished;
    });
  }, [announcements, searchText, typeFilter, publishedFilter]);

  const stats = useMemo(() => {
    return announcements.reduce(
      (acc, item) => {
        acc.total += 1;

        if (item.is_published) acc.published += 1;
        if (!item.is_published) acc.draft += 1;
        if (item.is_important) acc.important += 1;
        if (item.announcement_type === 'urgent') acc.urgent += 1;

        return acc;
      },
      {
        total: 0,
        published: 0,
        draft: 0,
        important: 0,
        urgent: 0,
      }
    );
  }, [announcements]);

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openCreateModal() {
    setEditingAnnouncement(null);
    setForm(emptyAnnouncementForm);
    setErrorMessage('');
    setSuccessMessage('');
    setModalOpen(true);
  }

  function openEditModal(item) {
    setEditingAnnouncement(item);
    setForm({
      title: item.title ?? '',
      body: item.body ?? '',
      announcement_type: item.announcement_type ?? 'general',
      image_url: item.image_url ?? '',
      target_group_id: item.target_group_id ?? '',
      is_important: item.is_important ?? false,
      is_published: item.is_published ?? true,
      expires_at: item.expires_at ? item.expires_at.slice(0, 16) : '',
    });
    setErrorMessage('');
    setSuccessMessage('');
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingAnnouncement(null);
    setForm(emptyAnnouncementForm);
  }

  async function handleSaveAnnouncement(event) {
    event.preventDefault();

    if (!selectedChurch?.id) {
      setErrorMessage('No church workspace selected.');
      return;
    }

    if (!form.title.trim()) {
      setErrorMessage('Announcement title is required.');
      return;
    }

    if (!form.body.trim()) {
      setErrorMessage('Announcement body is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanAnnouncementPayload(form, selectedChurch.id, user?.id);

    if (editingAnnouncement?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('announcements')
        .update(updatePayload)
        .eq('id', editingAnnouncement.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Announcement updated successfully.');
    } else {
      const { error } = await supabase.from('announcements').insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Announcement created successfully.');
    }

    setSaving(false);
    closeModal();
    await loadAnnouncements();
  }

  async function handleDeleteAnnouncement(item) {
    if (!canDeleteAnnouncements) {
      setErrorMessage('Only Youth Admin or Super Admin can delete announcements.');
      return;
    }

    const confirmed = window.confirm(
      `Delete announcement "${item.title}"? This cannot be undone.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('announcements')
      .delete()
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Announcement deleted successfully.');
    await loadAnnouncements();
  }

  async function togglePublished(item) {
    if (!canManageAnnouncements) return;

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('announcements')
      .update({ is_published: !item.is_published })
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(
      !item.is_published ? 'Announcement published.' : 'Announcement hidden.'
    );

    await loadAnnouncements();
  }

  if (loading) {
    return <LoadingScreen message="Loading announcements..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Announcements</p>
          <h1>Program and ministry updates</h1>
          <p className="muted">
            Post announcements, Bible study reminders, urgent updates, event
            notices, and volunteer calls.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManageAnnouncements && (
            <button className="primary-button small" onClick={openCreateModal}>
              <Plus size={17} />
              New Announcement
            </button>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can create and update announcements, but
          deleting is reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Total Announcements</p>
          <h3>{stats.total}</h3>
          <span>All posts</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Published</p>
          <h3>{stats.published}</h3>
          <span>Visible to youth</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Important</p>
          <h3>{stats.important}</h3>
          <span>Highlighted posts</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Urgent</p>
          <h3>{stats.urgent}</h3>
          <span>Urgent notices</span>
        </article>
      </div>

      <div className="panel">
        <div className="toolbar care-toolbar">
          <div className="search-box">
            <Search size={18} />
            <input
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search title, body, creator, or target group..."
            />
          </div>

          <select
            className="select"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
          >
            <option value="all">All types</option>
            {announcementTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={publishedFilter}
            onChange={(event) => setPublishedFilter(event.target.value)}
          >
            <option value="published">Published</option>
            <option value="draft">Hidden/Draft</option>
            <option value="all">All</option>
          </select>
        </div>

        {filteredAnnouncements.length === 0 ? (
          <div className="empty-state">
            <Megaphone size={48} />
            <h2>No announcements found</h2>
            <p>Create your first youth ministry announcement.</p>
          </div>
        ) : (
          <div className="announcement-grid">
            {filteredAnnouncements.map((item) => (
              <article className="announcement-card" key={item.id}>
                {item.image_url ? (
                  <img
                    className="announcement-image"
                    src={item.image_url}
                    alt={item.title}
                  />
                ) : (
                  <div className="announcement-image-placeholder">
                    <BellRing size={34} />
                  </div>
                )}

                <div className="announcement-body">
                  <div className="announcement-top">
                    <span className={`badge announcement-type-${item.announcement_type}`}>
                      {labelFromValue(item.announcement_type)}
                    </span>

                    {item.is_important && (
                      <span className="badge badge-medium">Important</span>
                    )}

                    {!item.is_published && (
                      <span className="badge status-inactive">Hidden</span>
                    )}
                  </div>

                  <h2>{item.title}</h2>
                  <p>{item.body}</p>

                  <div className="announcement-meta">
                    <span>
                      Created by: {item.profiles?.full_name || 'Unknown'}
                    </span>
                    <span>
                      Target:{' '}
                      {item.bible_study_groups?.name || 'All youth'}
                    </span>
                    <span>
                      Posted:{' '}
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                    <span>
                      Expires:{' '}
                      {item.expires_at
                        ? new Date(item.expires_at).toLocaleDateString()
                        : 'No expiry'}
                    </span>
                  </div>

                  <div className="card-actions">
                    {canManageAnnouncements && (
                      <>
                        <button
                          className="ghost-button"
                          onClick={() => openEditModal(item)}
                        >
                          <Edit3 size={16} />
                          Edit
                        </button>

                        <button
                          className="ghost-button"
                          onClick={() => togglePublished(item)}
                          disabled={saving}
                        >
                          {item.is_published ? 'Hide' : 'Publish'}
                        </button>
                      </>
                    )}

                    {canDeleteAnnouncements && (
                      <button
                        className="ghost-button danger-text"
                        onClick={() => handleDeleteAnnouncement(item)}
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingAnnouncement ? 'Edit Announcement' : 'New Announcement'}
                </p>
                <h2>
                  {editingAnnouncement
                    ? 'Update announcement'
                    : 'Create youth announcement'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveAnnouncement}>
              <label>
                Title *
                <input
                  value={form.title}
                  onChange={(event) => updateForm('title', event.target.value)}
                  placeholder="Youth Bible Study This Saturday"
                  required
                />
              </label>

              <label>
                Type
                <select
                  value={form.announcement_type}
                  onChange={(event) =>
                    updateForm('announcement_type', event.target.value)
                  }
                >
                  {announcementTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Target Group
                <select
                  value={form.target_group_id}
                  onChange={(event) =>
                    updateForm('target_group_id', event.target.value)
                  }
                >
                  <option value="">All youth</option>
                  {groups
                    .filter((group) => group.is_active)
                    .map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Expiry Date/Time
                <input
                  type="datetime-local"
                  value={form.expires_at}
                  onChange={(event) => updateForm('expires_at', event.target.value)}
                />
              </label>

              <label>
                Important
                <select
                  value={form.is_important ? 'yes' : 'no'}
                  onChange={(event) =>
                    updateForm('is_important', event.target.value === 'yes')
                  }
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </label>

              <label>
                Published
                <select
                  value={form.is_published ? 'yes' : 'no'}
                  onChange={(event) =>
                    updateForm('is_published', event.target.value === 'yes')
                  }
                >
                  <option value="yes">Yes</option>
                  <option value="no">No / Draft</option>
                </select>
              </label>

              <div className="span-2">
  <FileUploadField
    label="Announcement Image"
    value={form.image_url}
    onChange={(value) => updateForm('image_url', value)}
    bucket="youth-images"
    churchId={selectedChurch?.id}
    folder="announcements"
    accept="image/*"
    helperText="Upload an announcement image or paste a Google Drive / OneDrive / image link."
    placeholder="Paste image link or upload"
  />
</div>

              <label className="span-2">
                Body *
                <textarea
                  value={form.body}
                  onChange={(event) => updateForm('body', event.target.value)}
                  placeholder="Write the announcement details..."
                  rows={7}
                  required
                />
              </label>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button small"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingAnnouncement
                      ? 'Save Announcement'
                      : 'Create Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}