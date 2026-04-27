import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Heart,
  MessageSquarePlus,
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

const emptyPrayerForm = {
  youth_member_id: '',
  title: '',
  request_details: '',
  privacy_level: 'private',
  status: 'new',
  assigned_leader_id: '',
};

const emptyUpdateForm = {
  update_note: '',
  status_after_update: '',
};

const privacyOptions = [
  { value: 'private', label: 'Private' },
  { value: 'leaders_only', label: 'Leaders Only' },
  { value: 'public', label: 'Public' },
];

const statusOptions = [
  { value: 'new', label: 'New' },
  { value: 'being_prayed_for', label: 'Being Prayed For' },
  { value: 'follow_up_needed', label: 'Follow-Up Needed' },
  { value: 'answered', label: 'Answered' },
  { value: 'closed', label: 'Closed' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function cleanPrayerPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    youth_member_id: form.youth_member_id || null,
    title: form.title.trim(),
    request_details: form.request_details.trim(),
    privacy_level: form.privacy_level || 'private',
    status: form.status || 'new',
    assigned_leader_id: form.assigned_leader_id || null,
    created_by: userId || null,
  };
}

export default function PrayerRequestsPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isLeader,
  } = useChurch();

  const canManagePrayer =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isLeader;

  const canDeletePrayer = isSuperAdmin || isYouthAdmin;

  const [requests, setRequests] = useState([]);
  const [members, setMembers] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [updates, setUpdates] = useState([]);

  const [selectedRequest, setSelectedRequest] = useState(null);

  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('open_active');
  const [privacyFilter, setPrivacyFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [prayerModalOpen, setPrayerModalOpen] = useState(false);
  const [editingRequest, setEditingRequest] = useState(null);
  const [prayerForm, setPrayerForm] = useState(emptyPrayerForm);

  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateForm, setUpdateForm] = useState(emptyUpdateForm);

  async function loadRequests() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('v_prayer_request_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Prayer request load error:', error.message);
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setRequests(data ?? []);
    setLoading(false);
  }

  async function loadMembers() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_youth_member_overview')
      .select('id, full_name, phone, youth_status')
      .eq('church_id', selectedChurch.id)
      .order('full_name', { ascending: true });

    if (error) {
      console.error('Youth load error:', error.message);
      return;
    }

    setMembers(data ?? []);
  }

  async function loadLeaders() {
    if (!selectedChurch?.id) return;

    const { data: roleRows, error: roleError } = await supabase
      .from('user_roles')
      .select('profile_id, role')
      .eq('church_id', selectedChurch.id)
      .eq('is_active', true)
      .in('role', [
        'super_admin',
        'youth_admin',
        'committee_member',
        'bible_study_leader',
      ]);

    if (roleError) {
      console.error('Leader role load error:', roleError.message);
      return;
    }

    const profileIds = Array.from(
      new Set((roleRows ?? []).map((row) => row.profile_id).filter(Boolean))
    );

    if (profileIds.length === 0) {
      setLeaders([]);
      return;
    }

    const { data: profilesData, error: profilesError } = await supabase
      .from('profiles')
      .select('id, full_name, phone')
      .in('id', profileIds)
      .order('full_name', { ascending: true });

    if (profilesError) {
      console.error('Leader profile load error:', profilesError.message);
      return;
    }

    const rolesByProfile = new Map();

    (roleRows ?? []).forEach((row) => {
      const current = rolesByProfile.get(row.profile_id) ?? [];
      rolesByProfile.set(row.profile_id, [...current, row.role]);
    });

    setLeaders(
      (profilesData ?? []).map((profile) => ({
        ...profile,
        roles: rolesByProfile.get(profile.id) ?? [],
      }))
    );
  }

  async function loadAll() {
    await Promise.all([loadRequests(), loadMembers(), loadLeaders()]);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  async function loadRequestUpdates(request) {
    if (!request?.id) {
      setUpdates([]);
      return;
    }

    setDetailsLoading(true);

    const { data, error } = await supabase
      .from('prayer_request_updates')
      .select(
        `
        *,
        profiles:created_by (
          full_name
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .eq('prayer_request_id', request.id)
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setDetailsLoading(false);
      return;
    }

    setUpdates(data ?? []);
    setDetailsLoading(false);
  }

  function selectRequest(request) {
    setSelectedRequest(request);
    loadRequestUpdates(request);
  }

  const filteredRequests = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return requests.filter((item) => {
      const matchesSearch =
        !query ||
        item.youth_name?.toLowerCase().includes(query) ||
        item.title?.toLowerCase().includes(query) ||
        item.request_details?.toLowerCase().includes(query) ||
        item.assigned_leader_name?.toLowerCase().includes(query) ||
        item.created_by_name?.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'open_active'
          ? ['new', 'being_prayed_for', 'follow_up_needed'].includes(item.status)
          : item.status === statusFilter);

      const matchesPrivacy =
        privacyFilter === 'all' || item.privacy_level === privacyFilter;

      return matchesSearch && matchesStatus && matchesPrivacy;
    });
  }, [requests, searchText, statusFilter, privacyFilter]);

  const stats = useMemo(() => {
    return requests.reduce(
      (acc, item) => {
        acc.total += 1;

        if (['new', 'being_prayed_for', 'follow_up_needed'].includes(item.status)) {
          acc.openActive += 1;
        }

        if (item.status === 'follow_up_needed') {
          acc.followUpNeeded += 1;
        }

        if (item.status === 'answered') {
          acc.answered += 1;
        }

        if (item.privacy_level === 'private') {
          acc.privateCount += 1;
        }

        return acc;
      },
      {
        total: 0,
        openActive: 0,
        followUpNeeded: 0,
        answered: 0,
        privateCount: 0,
      }
    );
  }, [requests]);

  function updatePrayerForm(field, value) {
    setPrayerForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updateUpdateForm(field, value) {
    setUpdateForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openCreatePrayerModal() {
    setEditingRequest(null);
    setPrayerForm(emptyPrayerForm);
    setErrorMessage('');
    setSuccessMessage('');
    setPrayerModalOpen(true);
  }

  function openEditPrayerModal(item) {
    setEditingRequest(item);
    setPrayerForm({
      youth_member_id: item.youth_member_id ?? '',
      title: item.title ?? '',
      request_details: item.request_details ?? '',
      privacy_level: item.privacy_level ?? 'private',
      status: item.status ?? 'new',
      assigned_leader_id: item.assigned_leader_id ?? '',
    });
    setErrorMessage('');
    setSuccessMessage('');
    setPrayerModalOpen(true);
  }

  function closePrayerModal() {
    if (saving) return;

    setPrayerModalOpen(false);
    setEditingRequest(null);
    setPrayerForm(emptyPrayerForm);
  }

  async function handleSavePrayer(event) {
    event.preventDefault();

    if (!selectedChurch?.id) {
      setErrorMessage('No church workspace selected.');
      return;
    }

    if (!prayerForm.title.trim()) {
      setErrorMessage('Prayer request title is required.');
      return;
    }

    if (!prayerForm.request_details.trim()) {
      setErrorMessage('Prayer request details are required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanPrayerPayload(prayerForm, selectedChurch.id, user?.id);

    if (editingRequest?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('prayer_requests')
        .update(updatePayload)
        .eq('id', editingRequest.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Prayer request updated successfully.');
    } else {
      const { error } = await supabase
        .from('prayer_requests')
        .insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Prayer request created successfully.');
    }

    setSaving(false);
    closePrayerModal();
    await loadRequests();
  }

  async function handleDeletePrayer(item) {
    if (!canDeletePrayer) {
      setErrorMessage('Only Youth Admin or Super Admin can delete prayer requests.');
      return;
    }

    const confirmed = window.confirm(
      `Delete prayer request "${item.title}"? This cannot be undone.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('prayer_requests')
      .delete()
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Prayer request deleted successfully.');

    if (selectedRequest?.id === item.id) {
      setSelectedRequest(null);
      setUpdates([]);
    }

    await loadRequests();
  }

  function openUpdateModal(item = selectedRequest) {
    if (!item) return;

    setSelectedRequest(item);
    loadRequestUpdates(item);
    setUpdateForm(emptyUpdateForm);
    setErrorMessage('');
    setSuccessMessage('');
    setUpdateModalOpen(true);
  }

  function closeUpdateModal() {
    if (saving) return;

    setUpdateModalOpen(false);
    setUpdateForm(emptyUpdateForm);
  }

  async function handleSaveUpdate(event) {
    event.preventDefault();

    if (!selectedRequest?.id) {
      setErrorMessage('Select a prayer request first.');
      return;
    }

    if (!updateForm.update_note.trim()) {
      setErrorMessage('Update note is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = {
      church_id: selectedChurch.id,
      prayer_request_id: selectedRequest.id,
      update_note: updateForm.update_note.trim(),
      status_after_update: updateForm.status_after_update || null,
      created_by: user?.id ?? null,
    };

    const { error: updateError } = await supabase
      .from('prayer_request_updates')
      .insert(payload);

    if (updateError) {
      setErrorMessage(updateError.message);
      setSaving(false);
      return;
    }

    const requestPatch = {};

    if (updateForm.status_after_update) {
      requestPatch.status = updateForm.status_after_update;
    }

    if (Object.keys(requestPatch).length > 0) {
      const { error: requestError } = await supabase
        .from('prayer_requests')
        .update(requestPatch)
        .eq('id', selectedRequest.id)
        .eq('church_id', selectedChurch.id);

      if (requestError) {
        setErrorMessage(requestError.message);
        setSaving(false);
        return;
      }
    }

    setSaving(false);
    setSuccessMessage('Prayer update saved successfully.');
    closeUpdateModal();
    await loadRequests();

    const refreshedRequest = {
      ...selectedRequest,
      ...requestPatch,
    };

    setSelectedRequest(refreshedRequest);
    await loadRequestUpdates(refreshedRequest);
  }

  async function createFollowUpFromPrayer(item) {
    if (!item?.youth_member_id) {
      setErrorMessage('This prayer request is not connected to a youth profile.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.from('follow_up_cases').insert({
      church_id: selectedChurch.id,
      youth_member_id: item.youth_member_id,
      reason: `Follow-up from prayer request: ${item.title}`,
      source_type: 'prayer_request',
      priority: item.status === 'follow_up_needed' ? 'high' : 'medium',
      status: 'open',
      assigned_leader_id: item.assigned_leader_id || null,
      follow_up_date: new Date().toISOString().slice(0, 10),
      next_action: 'Contact the youth, pray with them, and check how they are doing.',
      notes: item.request_details,
      created_by: user?.id ?? null,
    });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    await supabase
      .from('prayer_requests')
      .update({ status: 'follow_up_needed' })
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    setSaving(false);
    setSuccessMessage('Follow-up case created from prayer request.');
    await loadRequests();
  }

  if (loading) {
    return <LoadingScreen message="Loading prayer requests..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Prayer Requests</p>
          <h1>Prayer and care requests</h1>
          <p className="muted">
            View, assign, update, and close prayer requests with privacy and care
            follow-up.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManagePrayer && (
            <button className="primary-button small" onClick={openCreatePrayerModal}>
              <Plus size={17} />
              New Request
            </button>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can create and update prayer records, but
          deleting is reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Total Requests</p>
          <h3>{stats.total}</h3>
          <span>All prayer requests</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Open / Active</p>
          <h3>{stats.openActive}</h3>
          <span>Needs prayer/care</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Follow-Up Needed</p>
          <h3>{stats.followUpNeeded}</h3>
          <span>Needs direct care</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Answered</p>
          <h3>{stats.answered}</h3>
          <span>Marked answered</span>
        </article>
      </div>

      <div className="care-grid">
        <div className="panel">
          <div className="toolbar care-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search title, youth, details, leader..."
              />
            </div>

            <select
              className="select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="open_active">Open + Active</option>
              <option value="all">All statuses</option>
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={privacyFilter}
              onChange={(event) => setPrivacyFilter(event.target.value)}
            >
              <option value="all">All privacy</option>
              {privacyOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {filteredRequests.length === 0 ? (
            <div className="empty-state">
              <Heart size={48} />
              <h2>No prayer requests found</h2>
              <p>Create a prayer request or change the filters.</p>
            </div>
          ) : (
            <div className="care-list">
              {filteredRequests.map((item) => (
                <button
                  key={item.id}
                  className={
                    selectedRequest?.id === item.id
                      ? 'care-card active-care-card'
                      : 'care-card'
                  }
                  onClick={() => selectRequest(item)}
                >
                  <div className="care-card-top">
                    <div>
                      <strong>{item.title}</strong>
                      <span>{item.youth_name || 'No youth linked'}</span>
                    </div>

                    <span className={`badge prayer-status-${item.status}`}>
                      {labelFromValue(item.status)}
                    </span>
                  </div>

                  <p>{item.request_details}</p>

                  <div className="care-card-meta">
                    <span>{labelFromValue(item.privacy_level)}</span>
                    <span>{item.assigned_leader_name || 'No leader'}</span>
                    <span>{item.update_count ?? 0} update(s)</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="panel care-detail-panel">
          {!selectedRequest ? (
            <div className="empty-state">
              <Heart size={48} />
              <h2>Select a prayer request</h2>
              <p>Choose a request to view details and updates.</p>
            </div>
          ) : (
            <>
              <div className="detail-header">
                <div>
                  <p className="eyebrow">Selected Request</p>
                  <h2>{selectedRequest.title}</h2>
                  <p className="muted">
                    {selectedRequest.youth_name || 'No youth linked'}
                  </p>
                </div>

                <div className="table-actions">
                  {canManagePrayer && selectedRequest.youth_member_id && (
                    <button
                      className="icon-button"
                      onClick={() => createFollowUpFromPrayer(selectedRequest)}
                      title="Create follow-up"
                    >
                      <CheckCircle2 size={17} />
                    </button>
                  )}

                  {canManagePrayer && (
                    <button
                      className="icon-button"
                      onClick={() => openEditPrayerModal(selectedRequest)}
                      title="Edit request"
                    >
                      <Edit3 size={17} />
                    </button>
                  )}

                  {canDeletePrayer && (
                    <button
                      className="icon-button danger-icon"
                      onClick={() => handleDeletePrayer(selectedRequest)}
                      title="Delete request"
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>
              </div>

              <div className="detail-meta-grid">
                <div>
                  <span>Status</span>
                  <strong>{labelFromValue(selectedRequest.status)}</strong>
                </div>
                <div>
                  <span>Privacy</span>
                  <strong>{labelFromValue(selectedRequest.privacy_level)}</strong>
                </div>
                <div>
                  <span>Assigned Leader</span>
                  <strong>{selectedRequest.assigned_leader_name || '—'}</strong>
                </div>
                <div>
                  <span>Created By</span>
                  <strong>{selectedRequest.created_by_name || '—'}</strong>
                </div>
                <div>
                  <span>Created</span>
                  <strong>
                    {new Date(selectedRequest.created_at).toLocaleDateString()}
                  </strong>
                </div>
                <div>
                  <span>Updates</span>
                  <strong>{selectedRequest.update_count ?? 0}</strong>
                </div>
              </div>

              <div className="note-box">
                <span>Prayer Details</span>
                <p>{selectedRequest.request_details}</p>
              </div>

              <div className="panel-header">
                <div>
                  <p className="eyebrow">Updates</p>
                  <h2>Prayer history</h2>
                </div>

                {canManagePrayer && (
                  <button className="primary-button small" onClick={() => openUpdateModal()}>
                    <MessageSquarePlus size={17} />
                    Add Update
                  </button>
                )}
              </div>

              {detailsLoading ? (
                <LoadingScreen message="Loading updates..." />
              ) : updates.length === 0 ? (
                <p className="empty-text">No updates added yet.</p>
              ) : (
                <div className="timeline-list">
                  {updates.map((item) => (
                    <div className="timeline-item" key={item.id}>
                      <div className="timeline-dot" />
                      <div>
                        <strong>{item.profiles?.full_name || 'Leader'}</strong>
                        <span>
                          {new Date(item.created_at).toLocaleString()}
                        </span>
                        <p>{item.update_note}</p>

                        {item.status_after_update && (
                          <small>
                            Status after update:{' '}
                            {labelFromValue(item.status_after_update)}
                          </small>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {prayerModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingRequest ? 'Edit Prayer Request' : 'New Prayer Request'}
                </p>
                <h2>
                  {editingRequest ? 'Update prayer request' : 'Create prayer request'}
                </h2>
              </div>

              <button className="icon-button" onClick={closePrayerModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSavePrayer}>
              <label>
                Youth Member
                <select
                  value={prayerForm.youth_member_id}
                  onChange={(event) =>
                    updatePrayerForm('youth_member_id', event.target.value)
                  }
                >
                  <option value="">No youth linked</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.full_name} — {member.phone || 'No phone'}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Assigned Leader
                <select
                  value={prayerForm.assigned_leader_id}
                  onChange={(event) =>
                    updatePrayerForm('assigned_leader_id', event.target.value)
                  }
                >
                  <option value="">No assigned leader</option>
                  {leaders.map((leader) => (
                    <option key={leader.id} value={leader.id}>
                      {leader.full_name || 'Unnamed leader'} —{' '}
                      {leader.roles.join(', ')}
                    </option>
                  ))}
                </select>
              </label>

              <label className="span-2">
                Title *
                <input
                  value={prayerForm.title}
                  onChange={(event) =>
                    updatePrayerForm('title', event.target.value)
                  }
                  placeholder="Prayer for exams, family, spiritual strength..."
                  required
                />
              </label>

              <label>
                Privacy Level
                <select
                  value={prayerForm.privacy_level}
                  onChange={(event) =>
                    updatePrayerForm('privacy_level', event.target.value)
                  }
                >
                  {privacyOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Status
                <select
                  value={prayerForm.status}
                  onChange={(event) =>
                    updatePrayerForm('status', event.target.value)
                  }
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="span-2">
                Request Details *
                <textarea
                  value={prayerForm.request_details}
                  onChange={(event) =>
                    updatePrayerForm('request_details', event.target.value)
                  }
                  placeholder="Write the prayer request details..."
                  rows={6}
                  required
                />
              </label>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closePrayerModal}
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
                    : editingRequest
                      ? 'Save Request'
                      : 'Create Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {updateModalOpen && selectedRequest && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <p className="eyebrow">Prayer Update</p>
                <h2>{selectedRequest.title}</h2>
              </div>

              <button className="icon-button" onClick={closeUpdateModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid single-column-form" onSubmit={handleSaveUpdate}>
              <label>
                Update Note *
                <textarea
                  value={updateForm.update_note}
                  onChange={(event) =>
                    updateUpdateForm('update_note', event.target.value)
                  }
                  placeholder="Prayer update, answer, encouragement, or care note..."
                  rows={5}
                  required
                />
              </label>

              <label>
                Status After Update
                <select
                  value={updateForm.status_after_update}
                  onChange={(event) =>
                    updateUpdateForm('status_after_update', event.target.value)
                  }
                >
                  <option value="">Do not change status</option>
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="form-actions">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeUpdateModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button small"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}