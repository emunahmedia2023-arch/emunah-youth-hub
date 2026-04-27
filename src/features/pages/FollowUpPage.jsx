import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  HeartHandshake,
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

const emptyCaseForm = {
  youth_member_id: '',
  reason: '',
  source_type: 'other',
  priority: 'medium',
  status: 'open',
  assigned_leader_id: '',
  follow_up_date: '',
  next_action: '',
  notes: '',
};

const emptyUpdateForm = {
  update_note: '',
  next_action: '',
  next_follow_up_date: '',
  status_after_update: '',
};

const priorityOptions = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const statusOptions = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

const sourceOptions = [
  { value: 'attendance', label: 'Attendance' },
  { value: 'new_visitor', label: 'New Visitor' },
  { value: 'prayer_request', label: 'Prayer Request' },
  { value: 'counseling', label: 'Counseling' },
  { value: 'family_issue', label: 'Family Issue' },
  { value: 'spiritual_struggle', label: 'Spiritual Struggle' },
  { value: 'serving_interest', label: 'Serving Interest' },
  { value: 'discipleship', label: 'Discipleship' },
  { value: 'event', label: 'Event' },
  { value: 'other', label: 'Other' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function cleanCasePayload(form, churchId, userId) {
  return {
    church_id: churchId,
    youth_member_id: form.youth_member_id,
    reason: form.reason.trim(),
    source_type: form.source_type || 'other',
    priority: form.priority || 'medium',
    status: form.status || 'open',
    assigned_leader_id: form.assigned_leader_id || null,
    follow_up_date: form.follow_up_date || null,
    next_action: form.next_action.trim() || null,
    notes: form.notes.trim() || null,
    created_by: userId || null,
  };
}

export default function FollowUpPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isLeader,
  } = useChurch();

  const canManageFollowUp =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isLeader;

  const canDeleteFollowUp = isSuperAdmin || isYouthAdmin;

  const [cases, setCases] = useState([]);
  const [members, setMembers] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [updates, setUpdates] = useState([]);

  const [selectedCase, setSelectedCase] = useState(null);

  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('open_active');
  const [priorityFilter, setPriorityFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [caseModalOpen, setCaseModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState(null);
  const [caseForm, setCaseForm] = useState(emptyCaseForm);

  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateForm, setUpdateForm] = useState(emptyUpdateForm);

  async function loadCases() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('v_follow_up_case_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Follow-up load error:', error.message);
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setCases(data ?? []);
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
    await Promise.all([loadCases(), loadMembers(), loadLeaders()]);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  async function loadCaseUpdates(followUpCase) {
    if (!followUpCase?.id) {
      setUpdates([]);
      return;
    }

    setDetailsLoading(true);

    const { data, error } = await supabase
      .from('follow_up_updates')
      .select(
        `
        *,
        profiles:created_by (
          full_name
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .eq('follow_up_case_id', followUpCase.id)
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setDetailsLoading(false);
      return;
    }

    setUpdates(data ?? []);
    setDetailsLoading(false);
  }

  function selectCase(followUpCase) {
    setSelectedCase(followUpCase);
    loadCaseUpdates(followUpCase);
  }

  const filteredCases = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return cases.filter((item) => {
      const matchesSearch =
        !query ||
        item.youth_name?.toLowerCase().includes(query) ||
        item.youth_phone?.toLowerCase().includes(query) ||
        item.reason?.toLowerCase().includes(query) ||
        item.assigned_leader_name?.toLowerCase().includes(query) ||
        item.next_action?.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'open_active'
          ? ['open', 'in_progress'].includes(item.status)
          : item.status === statusFilter);

      const matchesPriority =
        priorityFilter === 'all' || item.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [cases, searchText, statusFilter, priorityFilter]);

  const stats = useMemo(() => {
    return cases.reduce(
      (acc, item) => {
        acc.total += 1;

        if (['open', 'in_progress'].includes(item.status)) {
          acc.openActive += 1;
        }

        if (item.priority === 'high' && ['open', 'in_progress'].includes(item.status)) {
          acc.highPriority += 1;
        }

        if (item.status === 'resolved') {
          acc.resolved += 1;
        }

        if (item.status === 'closed') {
          acc.closed += 1;
        }

        return acc;
      },
      {
        total: 0,
        openActive: 0,
        highPriority: 0,
        resolved: 0,
        closed: 0,
      }
    );
  }, [cases]);

  function updateCaseForm(field, value) {
    setCaseForm((current) => ({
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

  function openCreateCaseModal() {
    setEditingCase(null);
    setCaseForm(emptyCaseForm);
    setErrorMessage('');
    setSuccessMessage('');
    setCaseModalOpen(true);
  }

  function openEditCaseModal(item) {
    setEditingCase(item);
    setCaseForm({
      youth_member_id: item.youth_member_id ?? '',
      reason: item.reason ?? '',
      source_type: item.source_type ?? 'other',
      priority: item.priority ?? 'medium',
      status: item.status ?? 'open',
      assigned_leader_id: item.assigned_leader_id ?? '',
      follow_up_date: item.follow_up_date ?? '',
      next_action: item.next_action ?? '',
      notes: item.notes ?? '',
    });
    setErrorMessage('');
    setSuccessMessage('');
    setCaseModalOpen(true);
  }

  function closeCaseModal() {
    if (saving) return;

    setCaseModalOpen(false);
    setEditingCase(null);
    setCaseForm(emptyCaseForm);
  }

  async function handleSaveCase(event) {
    event.preventDefault();

    if (!selectedChurch?.id) {
      setErrorMessage('No church workspace selected.');
      return;
    }

    if (!caseForm.youth_member_id) {
      setErrorMessage('Please select a youth member.');
      return;
    }

    if (!caseForm.reason.trim()) {
      setErrorMessage('Reason is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanCasePayload(caseForm, selectedChurch.id, user?.id);

    if (editingCase?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('follow_up_cases')
        .update(updatePayload)
        .eq('id', editingCase.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Follow-up case updated successfully.');
    } else {
      const { error } = await supabase
        .from('follow_up_cases')
        .insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Follow-up case created successfully.');
    }

    setSaving(false);
    closeCaseModal();
    await loadCases();
  }

  async function handleDeleteCase(item) {
    if (!canDeleteFollowUp) {
      setErrorMessage('Only Youth Admin or Super Admin can delete follow-up cases.');
      return;
    }

    const confirmed = window.confirm(
      `Delete follow-up case for ${item.youth_name}? This cannot be undone.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('follow_up_cases')
      .delete()
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Follow-up case deleted successfully.');

    if (selectedCase?.id === item.id) {
      setSelectedCase(null);
      setUpdates([]);
    }

    await loadCases();
  }

  function openUpdateModal(item = selectedCase) {
    if (!item) return;

    setSelectedCase(item);
    loadCaseUpdates(item);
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

    if (!selectedCase?.id) {
      setErrorMessage('Select a follow-up case first.');
      return;
    }

    if (!updateForm.update_note.trim()) {
      setErrorMessage('Update note is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const updatePayload = {
      church_id: selectedChurch.id,
      follow_up_case_id: selectedCase.id,
      update_note: updateForm.update_note.trim(),
      next_action: updateForm.next_action.trim() || null,
      next_follow_up_date: updateForm.next_follow_up_date || null,
      status_after_update: updateForm.status_after_update || null,
      created_by: user?.id ?? null,
    };

    const { error: updateError } = await supabase
      .from('follow_up_updates')
      .insert(updatePayload);

    if (updateError) {
      setErrorMessage(updateError.message);
      setSaving(false);
      return;
    }

    const casePatch = {};

    if (updateForm.status_after_update) {
      casePatch.status = updateForm.status_after_update;
    }

    if (updateForm.next_action.trim()) {
      casePatch.next_action = updateForm.next_action.trim();
    }

    if (updateForm.next_follow_up_date) {
      casePatch.follow_up_date = updateForm.next_follow_up_date;
    }

    if (Object.keys(casePatch).length > 0) {
      const { error: caseError } = await supabase
        .from('follow_up_cases')
        .update(casePatch)
        .eq('id', selectedCase.id)
        .eq('church_id', selectedChurch.id);

      if (caseError) {
        setErrorMessage(caseError.message);
        setSaving(false);
        return;
      }
    }

    setSaving(false);
    setSuccessMessage('Follow-up update saved successfully.');
    closeUpdateModal();
    await loadCases();

    const refreshedCase = {
      ...selectedCase,
      ...casePatch,
    };

    setSelectedCase(refreshedCase);
    await loadCaseUpdates(refreshedCase);
  }

  if (loading) {
    return <LoadingScreen message="Loading follow-up cases..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Follow-Up</p>
          <h1>Youth care and follow-up</h1>
          <p className="muted">
            Track missing youth, new visitors, prayer-related care, spiritual
            struggles, and leader action steps.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManageFollowUp && (
            <button className="primary-button small" onClick={openCreateCaseModal}>
              <Plus size={17} />
              New Case
            </button>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can create and update follow-up records, but
          deleting is reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Total Cases</p>
          <h3>{stats.total}</h3>
          <span>All follow-up records</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Open / Active</p>
          <h3>{stats.openActive}</h3>
          <span>Needs attention</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>High Priority</p>
          <h3>{stats.highPriority}</h3>
          <span>Urgent care cases</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Resolved</p>
          <h3>{stats.resolved}</h3>
          <span>Resolved cases</span>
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
                placeholder="Search youth, reason, phone, leader, or action..."
              />
            </div>

            <select
              className="select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="open_active">Open + In Progress</option>
              <option value="all">All statuses</option>
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
            >
              <option value="all">All priorities</option>
              {priorityOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {filteredCases.length === 0 ? (
            <div className="empty-state">
              <HeartHandshake size={48} />
              <h2>No follow-up cases found</h2>
              <p>
                Create a case manually or generate follow-ups from Bible study
                attendance.
              </p>
            </div>
          ) : (
            <div className="care-list">
              {filteredCases.map((item) => (
                <button
                  key={item.id}
                  className={
                    selectedCase?.id === item.id
                      ? 'care-card active-care-card'
                      : 'care-card'
                  }
                  onClick={() => selectCase(item)}
                >
                  <div className="care-card-top">
                    <div>
                      <strong>{item.youth_name}</strong>
                      <span>{item.youth_phone || 'No phone'}</span>
                    </div>

                    <span className={`badge badge-${item.priority}`}>
                      {labelFromValue(item.priority)}
                    </span>
                  </div>

                  <p>{item.reason}</p>

                  <div className="care-card-meta">
                    <span>{labelFromValue(item.status)}</span>
                    <span>{labelFromValue(item.source_type)}</span>
                    <span>{item.days_open ?? 0} day(s)</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="panel care-detail-panel">
          {!selectedCase ? (
            <div className="empty-state">
              <HeartHandshake size={48} />
              <h2>Select a case</h2>
              <p>Choose a follow-up case to view details and updates.</p>
            </div>
          ) : (
            <>
              <div className="detail-header">
                <div>
                  <p className="eyebrow">Selected Case</p>
                  <h2>{selectedCase.youth_name}</h2>
                  <p className="muted">{selectedCase.reason}</p>
                </div>

                <div className="table-actions">
                  {canManageFollowUp && (
                    <button
                      className="icon-button"
                      onClick={() => openEditCaseModal(selectedCase)}
                      title="Edit case"
                    >
                      <Edit3 size={17} />
                    </button>
                  )}

                  {canDeleteFollowUp && (
                    <button
                      className="icon-button danger-icon"
                      onClick={() => handleDeleteCase(selectedCase)}
                      title="Delete case"
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>
              </div>

              <div className="detail-meta-grid">
                <div>
                  <span>Status</span>
                  <strong>{labelFromValue(selectedCase.status)}</strong>
                </div>
                <div>
                  <span>Priority</span>
                  <strong>{labelFromValue(selectedCase.priority)}</strong>
                </div>
                <div>
                  <span>Source</span>
                  <strong>{labelFromValue(selectedCase.source_type)}</strong>
                </div>
                <div>
                  <span>Assigned Leader</span>
                  <strong>{selectedCase.assigned_leader_name || '—'}</strong>
                </div>
                <div>
                  <span>Follow-Up Date</span>
                  <strong>{selectedCase.follow_up_date || '—'}</strong>
                </div>
                <div>
                  <span>Days Open</span>
                  <strong>{selectedCase.days_open ?? 0}</strong>
                </div>
              </div>

              {selectedCase.next_action && (
                <div className="note-box">
                  <span>Next Action</span>
                  <p>{selectedCase.next_action}</p>
                </div>
              )}

              {selectedCase.notes && (
                <div className="note-box">
                  <span>Notes</span>
                  <p>{selectedCase.notes}</p>
                </div>
              )}

              <div className="panel-header">
                <div>
                  <p className="eyebrow">Updates</p>
                  <h2>Care history</h2>
                </div>

                {canManageFollowUp && (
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

                        {item.next_action && (
                          <small>Next: {item.next_action}</small>
                        )}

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

      {caseModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingCase ? 'Edit Follow-Up' : 'New Follow-Up'}
                </p>
                <h2>
                  {editingCase ? 'Update care case' : 'Create follow-up case'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeCaseModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveCase}>
              <label>
                Youth Member *
                <select
                  value={caseForm.youth_member_id}
                  onChange={(event) =>
                    updateCaseForm('youth_member_id', event.target.value)
                  }
                  required
                >
                  <option value="">Select youth</option>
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
                  value={caseForm.assigned_leader_id}
                  onChange={(event) =>
                    updateCaseForm('assigned_leader_id', event.target.value)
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
                Reason *
                <input
                  value={caseForm.reason}
                  onChange={(event) =>
                    updateCaseForm('reason', event.target.value)
                  }
                  placeholder="Missed Bible study for two weeks..."
                  required
                />
              </label>

              <label>
                Source Type
                <select
                  value={caseForm.source_type}
                  onChange={(event) =>
                    updateCaseForm('source_type', event.target.value)
                  }
                >
                  {sourceOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Priority
                <select
                  value={caseForm.priority}
                  onChange={(event) =>
                    updateCaseForm('priority', event.target.value)
                  }
                >
                  {priorityOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Status
                <select
                  value={caseForm.status}
                  onChange={(event) =>
                    updateCaseForm('status', event.target.value)
                  }
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Follow-Up Date
                <input
                  type="date"
                  value={caseForm.follow_up_date}
                  onChange={(event) =>
                    updateCaseForm('follow_up_date', event.target.value)
                  }
                />
              </label>

              <label className="span-2">
                Next Action
                <textarea
                  value={caseForm.next_action}
                  onChange={(event) =>
                    updateCaseForm('next_action', event.target.value)
                  }
                  placeholder="Call, visit, invite, pray, assign leader..."
                  rows={3}
                />
              </label>

              <label className="span-2">
                Notes
                <textarea
                  value={caseForm.notes}
                  onChange={(event) =>
                    updateCaseForm('notes', event.target.value)
                  }
                  placeholder="Care notes..."
                  rows={4}
                />
              </label>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeCaseModal}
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
                    : editingCase
                      ? 'Save Case'
                      : 'Create Case'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {updateModalOpen && selectedCase && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <p className="eyebrow">Follow-Up Update</p>
                <h2>{selectedCase.youth_name}</h2>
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
                  placeholder="What happened during the follow-up?"
                  rows={5}
                  required
                />
              </label>

              <label>
                Next Action
                <textarea
                  value={updateForm.next_action}
                  onChange={(event) =>
                    updateUpdateForm('next_action', event.target.value)
                  }
                  placeholder="What should happen next?"
                  rows={3}
                />
              </label>

              <label>
                Next Follow-Up Date
                <input
                  type="date"
                  value={updateForm.next_follow_up_date}
                  onChange={(event) =>
                    updateUpdateForm('next_follow_up_date', event.target.value)
                  }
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