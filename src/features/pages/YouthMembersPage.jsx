import { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Plus,
  RefreshCcw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const emptyForm = {
  full_name: '',
  gender: '',
  phone: '',
  address: '',
  education_level: '',
  school_or_work_status: '',
  baptism_status: 'unknown',
  membership_status: 'regular',
  youth_status: 'active',
  skills: '',
  gifts: '',
  ministry_notes: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  assigned_leader_id: '',
};

const statusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'occasional', label: 'Occasional' },
  { value: 'new_visitor', label: 'New Visitor' },
  { value: 'needs_follow_up', label: 'Needs Follow-Up' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'moved_away', label: 'Moved Away' },
  { value: 'graduated', label: 'Graduated' },
];

const baptismOptions = [
  { value: 'unknown', label: 'Unknown' },
  { value: 'baptized', label: 'Baptized' },
  { value: 'not_baptized', label: 'Not Baptized' },
];

const membershipOptions = [
  { value: 'visitor', label: 'Visitor' },
  { value: 'regular', label: 'Regular' },
  { value: 'member', label: 'Member' },
  { value: 'leader', label: 'Leader' },
  { value: 'unknown', label: 'Unknown' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function cleanPayload(form, selectedChurchId, createdBy) {
  return {
    church_id: selectedChurchId,
    full_name: form.full_name.trim(),
    gender: form.gender || null,
    phone: form.phone.trim() || null,
    address: form.address.trim() || null,
    education_level: form.education_level.trim() || null,
    school_or_work_status: form.school_or_work_status.trim() || null,
    baptism_status: form.baptism_status || 'unknown',
    membership_status: form.membership_status || 'regular',
    youth_status: form.youth_status || 'active',
    skills: form.skills.trim() || null,
    gifts: form.gifts.trim() || null,
    ministry_notes: form.ministry_notes.trim() || null,
    emergency_contact_name: form.emergency_contact_name.trim() || null,
    emergency_contact_phone: form.emergency_contact_phone.trim() || null,
    assigned_leader_id: form.assigned_leader_id || null,
    created_by: createdBy || null,
  };
}

export default function YouthMembersPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    canManageYouth,
    canDeleteYouth,
    isCommitteeMember,
  } = useChurch();

  const [members, setMembers] = useState([]);
  const [leaders, setLeaders] = useState([]);

  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [genderFilter, setGenderFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [form, setForm] = useState(emptyForm);

  async function loadMembers() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('v_youth_member_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('full_name', { ascending: true });

    if (error) {
      console.error('Youth members load error:', error);
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setMembers(data ?? []);
    setLoading(false);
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

    const merged = (profilesData ?? []).map((profile) => ({
      ...profile,
      roles: rolesByProfile.get(profile.id) ?? [],
    }));

    setLeaders(merged);
  }

  useEffect(() => {
    loadMembers();
    loadLeaders();
  }, [selectedChurch?.id]);

  const filteredMembers = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return members.filter((member) => {
      const matchesSearch =
        !query ||
        member.full_name?.toLowerCase().includes(query) ||
        member.phone?.toLowerCase().includes(query) ||
        member.education_level?.toLowerCase().includes(query) ||
        member.school_or_work_status?.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'all' || member.youth_status === statusFilter;

      const matchesGender =
        genderFilter === 'all' || member.gender === genderFilter;

      return matchesSearch && matchesStatus && matchesGender;
    });
  }, [members, searchText, statusFilter, genderFilter]);

  const statusCounts = useMemo(() => {
    return members.reduce(
      (acc, member) => {
        acc.total += 1;
        acc[member.youth_status] = (acc[member.youth_status] ?? 0) + 1;
        return acc;
      },
      { total: 0 }
    );
  }, [members]);

  function openCreateModal() {
    setEditingMember(null);
    setForm(emptyForm);
    setSuccessMessage('');
    setErrorMessage('');
    setModalOpen(true);
  }

  function openEditModal(member) {
    setEditingMember(member);
    setForm({
      full_name: member.full_name ?? '',
      gender: member.gender ?? '',
      phone: member.phone ?? '',
      address: member.address ?? '',
      education_level: member.education_level ?? '',
      school_or_work_status: member.school_or_work_status ?? '',
      baptism_status: member.baptism_status ?? 'unknown',
      membership_status: member.membership_status ?? 'regular',
      youth_status: member.youth_status ?? 'active',
      skills: member.skills ?? '',
      gifts: member.gifts ?? '',
      ministry_notes: member.ministry_notes ?? '',
      emergency_contact_name: '',
      emergency_contact_phone: '',
      assigned_leader_id: member.assigned_leader_id ?? '',
    });
    setSuccessMessage('');
    setErrorMessage('');
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingMember(null);
    setForm(emptyForm);
  }

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSave(event) {
    event.preventDefault();

    if (!selectedChurch?.id) {
      setErrorMessage('No church workspace selected.');
      return;
    }

    if (!form.full_name.trim()) {
      setErrorMessage('Full name is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanPayload(form, selectedChurch.id, user?.id);

    if (editingMember?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('youth_members')
        .update(updatePayload)
        .eq('id', editingMember.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Youth profile updated successfully.');
    } else {
      const { error } = await supabase
        .from('youth_members')
        .insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Youth member added successfully.');
    }

    setSaving(false);
    closeModal();
    await loadMembers();
  }

  async function handleDelete(member) {
    if (!canDeleteYouth) {
      setErrorMessage('You do not have permission to delete youth members.');
      return;
    }

    const confirmed = window.confirm(
      `Delete ${member.full_name}? This cannot be undone.`
    );

    if (!confirmed) return;

    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('youth_members')
      .delete()
      .eq('id', member.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Youth member deleted successfully.');
    await loadMembers();
  }

  if (loading) {
    return <LoadingScreen message="Loading youth members..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Youth Members</p>
          <h1>Youth member management</h1>
          <p className="muted">
            Add, search, filter, assign leaders, and manage youth profiles.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadMembers}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManageYouth && (
            <button className="primary-button small" onClick={openCreateModal}>
              <UserPlus size={17} />
              Add Youth
            </button>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can add and edit youth records, but deleting
          is reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Total Youth</p>
          <h3>{statusCounts.total}</h3>
          <span>Registered profiles</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Active</p>
          <h3>{statusCounts.active ?? 0}</h3>
          <span>Currently active</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>New Visitors</p>
          <h3>{statusCounts.new_visitor ?? 0}</h3>
          <span>Recently connected</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Needs Follow-Up</p>
          <h3>{statusCounts.needs_follow_up ?? 0}</h3>
          <span>Care attention needed</span>
        </article>
      </div>

      <div className="panel">
        <div className="toolbar">
          <div className="search-box">
            <Search size={18} />
            <input
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search by name, phone, education, or status..."
            />
          </div>

          <select
            className="select"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            className="select"
            value={genderFilter}
            onChange={(event) => setGenderFilter(event.target.value)}
          >
            <option value="all">All genders</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>
        </div>

        {filteredMembers.length === 0 ? (
          <div className="empty-state">
            <Users size={48} />
            <h2>No youth members found</h2>
            <p>
              Try changing your filters or add the first youth member to this
              workspace.
            </p>

            {canManageYouth && (
              <button className="primary-button small" onClick={openCreateModal}>
                <Plus size={17} />
                Add First Youth
              </button>
            )}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th>Membership</th>
                  <th>Assigned Leader</th>
                  <th>Groups</th>
                  <th>Care</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredMembers.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <div className="person-cell">
                        <div className="avatar-circle">
                          {member.full_name?.charAt(0)?.toUpperCase() ?? 'Y'}
                        </div>
                        <div>
                          <strong>{member.full_name}</strong>
                          <span>
                            {labelFromValue(member.gender)} •{' '}
                            {member.education_level || 'No education info'}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <strong>{member.phone || '—'}</strong>
                      <span>{member.address || 'No address'}</span>
                    </td>

                    <td>
                      <span
                        className={`badge status-${member.youth_status}`}
                      >
                        {labelFromValue(member.youth_status)}
                      </span>
                    </td>

                    <td>
                      <strong>{labelFromValue(member.membership_status)}</strong>
                      <span>{labelFromValue(member.baptism_status)}</span>
                    </td>

                    <td>
                      <strong>{member.assigned_leader_name || '—'}</strong>
                      <span>Assigned care leader</span>
                    </td>

                    <td>
                      <strong>{member.groups?.length ?? 0}</strong>
                      <span>
                        {(member.groups ?? [])
                          .map((group) => group.group_name)
                          .slice(0, 2)
                          .join(', ') || 'No group'}
                      </span>
                    </td>

                    <td>
                      <strong>
                        {member.open_follow_up_count ?? 0} follow-up
                      </strong>
                      <span>
                        {member.open_prayer_request_count ?? 0} prayer request
                      </span>
                    </td>

                    <td className="right">
                      <div className="table-actions">
                        {canManageYouth && (
                          <button
                            className="icon-button"
                            onClick={() => openEditModal(member)}
                            title="Edit"
                          >
                            <Edit3 size={17} />
                          </button>
                        )}

                        {canDeleteYouth && (
                          <button
                            className="icon-button danger-icon"
                            onClick={() => handleDelete(member)}
                            title="Delete"
                          >
                            <Trash2 size={17} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingMember ? 'Edit Youth' : 'Add Youth'}
                </p>
                <h2>
                  {editingMember
                    ? `Update ${editingMember.full_name}`
                    : 'Create youth profile'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSave}>
              <label>
                Full Name *
                <input
                  value={form.full_name}
                  onChange={(event) =>
                    updateForm('full_name', event.target.value)
                  }
                  placeholder="Full name"
                  required
                />
              </label>

              <label>
                Gender
                <select
                  value={form.gender}
                  onChange={(event) => updateForm('gender', event.target.value)}
                >
                  <option value="">Not selected</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </label>

              <label>
                Phone
                <input
                  value={form.phone}
                  onChange={(event) => updateForm('phone', event.target.value)}
                  placeholder="+251..."
                />
              </label>

              <label>
                Education Level
                <input
                  value={form.education_level}
                  onChange={(event) =>
                    updateForm('education_level', event.target.value)
                  }
                  placeholder="Grade 12, university, graduate..."
                />
              </label>

              <label>
                School / Work Status
                <input
                  value={form.school_or_work_status}
                  onChange={(event) =>
                    updateForm('school_or_work_status', event.target.value)
                  }
                  placeholder="Student, working, looking for work..."
                />
              </label>

              <label>
                Youth Status
                <select
                  value={form.youth_status}
                  onChange={(event) =>
                    updateForm('youth_status', event.target.value)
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
                Membership Status
                <select
                  value={form.membership_status}
                  onChange={(event) =>
                    updateForm('membership_status', event.target.value)
                  }
                >
                  {membershipOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Baptism Status
                <select
                  value={form.baptism_status}
                  onChange={(event) =>
                    updateForm('baptism_status', event.target.value)
                  }
                >
                  {baptismOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Assigned Leader
                <select
                  value={form.assigned_leader_id}
                  onChange={(event) =>
                    updateForm('assigned_leader_id', event.target.value)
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

              <label>
                Emergency Contact Name
                <input
                  value={form.emergency_contact_name}
                  onChange={(event) =>
                    updateForm('emergency_contact_name', event.target.value)
                  }
                  placeholder="Emergency contact"
                />
              </label>

              <label>
                Emergency Contact Phone
                <input
                  value={form.emergency_contact_phone}
                  onChange={(event) =>
                    updateForm('emergency_contact_phone', event.target.value)
                  }
                  placeholder="+251..."
                />
              </label>

              <label>
                Address
                <input
                  value={form.address}
                  onChange={(event) => updateForm('address', event.target.value)}
                  placeholder="Area / sub-city / city"
                />
              </label>

              <label className="span-2">
                Skills
                <textarea
                  value={form.skills}
                  onChange={(event) => updateForm('skills', event.target.value)}
                  placeholder="Media, teaching, music, leadership, design..."
                  rows={3}
                />
              </label>

              <label className="span-2">
                Gifts
                <textarea
                  value={form.gifts}
                  onChange={(event) => updateForm('gifts', event.target.value)}
                  placeholder="Spiritual gifts or observed strengths..."
                  rows={3}
                />
              </label>

              <label className="span-2">
                Ministry Notes
                <textarea
                  value={form.ministry_notes}
                  onChange={(event) =>
                    updateForm('ministry_notes', event.target.value)
                  }
                  placeholder="Important notes for leaders..."
                  rows={4}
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
                    : editingMember
                      ? 'Save Changes'
                      : 'Create Youth'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}