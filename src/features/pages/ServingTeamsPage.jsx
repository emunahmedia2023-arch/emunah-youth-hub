import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Edit3,
  Plus,
  RefreshCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const emptyTeamForm = {
  name: '',
  description: '',
  leader_id: '',
  is_active: true,
};

const emptyAssignmentForm = {
  youth_member_id: '',
  serving_team_id: '',
  role_title: '',
  start_date: new Date().toISOString().slice(0, 10),
  availability: '',
  training_completed: false,
  leader_recommendation: '',
  status: 'active',
};

const assignmentStatusOptions = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'inactive', label: 'Inactive' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function cleanTeamPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    name: form.name.trim(),
    description: form.description.trim() || null,
    leader_id: form.leader_id || null,
    is_active: Boolean(form.is_active),
    created_by: userId || null,
  };
}

function cleanAssignmentPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    youth_member_id: form.youth_member_id,
    serving_team_id: form.serving_team_id,
    role_title: form.role_title.trim() || null,
    start_date: form.start_date || null,
    availability: form.availability.trim() || null,
    training_completed: Boolean(form.training_completed),
    leader_recommendation: form.leader_recommendation.trim() || null,
    status: form.status || 'active',
    created_by: userId || null,
  };
}

export default function ServingTeamsPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
  } = useChurch();

  const canManageServing = isSuperAdmin || isYouthAdmin || isCommitteeMember;
  const canDeleteServing = isSuperAdmin || isYouthAdmin;

  const [teams, setTeams] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [members, setMembers] = useState([]);
  const [leaders, setLeaders] = useState([]);

  const [searchText, setSearchText] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [teamForm, setTeamForm] = useState(emptyTeamForm);

  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState(null);
  const [assignmentForm, setAssignmentForm] = useState(emptyAssignmentForm);

  async function loadTeams() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_serving_team_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('name', { ascending: true });

    if (error) {
      console.error('Serving teams load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    setTeams(data ?? []);
  }

  async function loadAssignments() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('youth_serving_assignments')
      .select(
        `
        *,
        youth_members (
          id,
          full_name,
          phone,
          youth_status
        ),
        serving_teams (
          id,
          name,
          is_active
        ),
        profiles:created_by (
          full_name
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Serving assignments load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    setAssignments(data ?? []);
  }

  async function loadMembers() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_youth_member_overview')
      .select('id, full_name, phone, youth_status')
      .eq('church_id', selectedChurch.id)
      .order('full_name', { ascending: true });

    if (error) {
      console.error('Members load error:', error.message);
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
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    await Promise.all([
      loadTeams(),
      loadAssignments(),
      loadMembers(),
      loadLeaders(),
    ]);

    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  const filteredAssignments = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return assignments.filter((item) => {
      const matchesSearch =
        !query ||
        item.youth_members?.full_name?.toLowerCase().includes(query) ||
        item.youth_members?.phone?.toLowerCase().includes(query) ||
        item.serving_teams?.name?.toLowerCase().includes(query) ||
        item.role_title?.toLowerCase().includes(query) ||
        item.availability?.toLowerCase().includes(query);

      const matchesTeam =
        teamFilter === 'all' || item.serving_team_id === teamFilter;

      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;

      return matchesSearch && matchesTeam && matchesStatus;
    });
  }, [assignments, searchText, teamFilter, statusFilter]);

  const stats = useMemo(() => {
    const activeTeams = teams.filter((team) => team.is_active).length;
    const activeServingYouth = new Set(
      assignments
        .filter((item) => item.status === 'active')
        .map((item) => item.youth_member_id)
    ).size;
    const trainedYouth = new Set(
      assignments
        .filter((item) => item.training_completed)
        .map((item) => item.youth_member_id)
    ).size;

    return {
      totalTeams: teams.length,
      activeTeams,
      activeServingYouth,
      trainedYouth,
    };
  }, [teams, assignments]);

  function updateTeamForm(field, value) {
    setTeamForm((current) => ({ ...current, [field]: value }));
  }

  function updateAssignmentForm(field, value) {
    setAssignmentForm((current) => ({ ...current, [field]: value }));
  }

  function openCreateTeamModal() {
    setEditingTeam(null);
    setTeamForm(emptyTeamForm);
    setErrorMessage('');
    setSuccessMessage('');
    setTeamModalOpen(true);
  }

  function openEditTeamModal(team) {
    setEditingTeam(team);
    setTeamForm({
      name: team.name ?? '',
      description: team.description ?? '',
      leader_id: team.leader_id ?? '',
      is_active: team.is_active ?? true,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setTeamModalOpen(true);
  }

  function closeTeamModal() {
    if (saving) return;

    setTeamModalOpen(false);
    setEditingTeam(null);
    setTeamForm(emptyTeamForm);
  }

  async function handleSaveTeam(event) {
    event.preventDefault();

    if (!teamForm.name.trim()) {
      setErrorMessage('Serving team name is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanTeamPayload(teamForm, selectedChurch.id, user?.id);

    if (editingTeam?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('serving_teams')
        .update(updatePayload)
        .eq('id', editingTeam.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Serving team updated successfully.');
    } else {
      const { error } = await supabase.from('serving_teams').insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Serving team created successfully.');
    }

    setSaving(false);
    closeTeamModal();
    await loadTeams();
  }

  async function handleDeleteTeam(team) {
    if (!canDeleteServing) {
      setErrorMessage('Only Youth Admin or Super Admin can delete serving teams.');
      return;
    }

    const confirmed = window.confirm(
      `Delete "${team.name}"? Assignments connected to this team will also be removed.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('serving_teams')
      .delete()
      .eq('id', team.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Serving team deleted successfully.');
    await loadAll();
  }

  function openCreateAssignmentModal(teamId = '') {
    setEditingAssignment(null);
    setAssignmentForm({
      ...emptyAssignmentForm,
      serving_team_id: teamId,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setAssignmentModalOpen(true);
  }

  function openEditAssignmentModal(item) {
    setEditingAssignment(item);
    setAssignmentForm({
      youth_member_id: item.youth_member_id ?? '',
      serving_team_id: item.serving_team_id ?? '',
      role_title: item.role_title ?? '',
      start_date: item.start_date ?? today,
      availability: item.availability ?? '',
      training_completed: item.training_completed ?? false,
      leader_recommendation: item.leader_recommendation ?? '',
      status: item.status ?? 'active',
    });
    setErrorMessage('');
    setSuccessMessage('');
    setAssignmentModalOpen(true);
  }

  function closeAssignmentModal() {
    if (saving) return;

    setAssignmentModalOpen(false);
    setEditingAssignment(null);
    setAssignmentForm(emptyAssignmentForm);
  }

  async function handleSaveAssignment(event) {
    event.preventDefault();

    if (!assignmentForm.youth_member_id) {
      setErrorMessage('Please select a youth member.');
      return;
    }

    if (!assignmentForm.serving_team_id) {
      setErrorMessage('Please select a serving team.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanAssignmentPayload(
      assignmentForm,
      selectedChurch.id,
      user?.id
    );

    if (editingAssignment?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('youth_serving_assignments')
        .update(updatePayload)
        .eq('id', editingAssignment.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Serving assignment updated successfully.');
    } else {
      const { error } = await supabase
        .from('youth_serving_assignments')
        .upsert(payload, {
          onConflict: 'youth_member_id,serving_team_id',
        });

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Serving assignment saved successfully.');
    }

    setSaving(false);
    closeAssignmentModal();
    await Promise.all([loadAssignments(), loadTeams()]);
  }

  async function handleDeleteAssignment(item) {
    if (!canDeleteServing) {
      setErrorMessage('Only Youth Admin or Super Admin can delete assignments.');
      return;
    }

    const confirmed = window.confirm(
      `Remove ${item.youth_members?.full_name || 'this youth'} from ${item.serving_teams?.name || 'this team'}?`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('youth_serving_assignments')
      .delete()
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Serving assignment deleted successfully.');
    await Promise.all([loadAssignments(), loadTeams()]);
  }

  if (loading) {
    return <LoadingScreen message="Loading serving teams..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Serving Teams</p>
          <h1>Ministry involvement</h1>
          <p className="muted">
            Track where youth are serving, their roles, training status,
            availability, and leader recommendations.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManageServing && (
            <>
              <button className="ghost-button" onClick={openCreateTeamModal}>
                <Plus size={17} />
                Team
              </button>

              <button className="primary-button small" onClick={() => openCreateAssignmentModal()}>
                <UserPlus size={17} />
                Assignment
              </button>
            </>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can create and update serving teams and
          assignments, but deleting is reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Total Teams</p>
          <h3>{stats.totalTeams}</h3>
          <span>Serving teams</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Active Teams</p>
          <h3>{stats.activeTeams}</h3>
          <span>Currently active teams</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Serving Youth</p>
          <h3>{stats.activeServingYouth}</h3>
          <span>Youth actively serving</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Trained Youth</p>
          <h3>{stats.trainedYouth}</h3>
          <span>Training completed</span>
        </article>
      </div>

      <div className="serving-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Teams</p>
              <h2>Serving structure</h2>
            </div>

            {canManageServing && (
              <button className="primary-button small" onClick={openCreateTeamModal}>
                <Plus size={17} />
                Add Team
              </button>
            )}
          </div>

          {teams.length === 0 ? (
            <div className="empty-state">
              <ShieldCheck size={48} />
              <h2>No serving teams yet</h2>
              <p>Create teams like Worship, Media, Prayer, Evangelism, and Teaching.</p>
            </div>
          ) : (
            <div className="serving-team-list">
              {teams.map((team) => (
                <article className="serving-team-card" key={team.id}>
                  <div>
                    <span className={team.is_active ? 'badge status-active' : 'badge status-inactive'}>
                      {team.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <h2>{team.name}</h2>
                    <p>{team.description || 'No description yet.'}</p>
                  </div>

                  <div className="meta-grid">
                    <div>
                      <span>Leader</span>
                      <strong>{team.leader_name || 'No leader'}</strong>
                    </div>
                    <div>
                      <span>Active Members</span>
                      <strong>{team.active_member_count ?? 0}</strong>
                    </div>
                    <div>
                      <span>Trained</span>
                      <strong>{team.trained_member_count ?? 0}</strong>
                    </div>
                  </div>

                  <div className="card-actions">
                    {canManageServing && (
                      <>
                        <button
                          className="ghost-button"
                          onClick={() => openCreateAssignmentModal(team.id)}
                        >
                          <UserPlus size={16} />
                          Assign
                        </button>

                        <button
                          className="ghost-button"
                          onClick={() => openEditTeamModal(team)}
                        >
                          <Edit3 size={16} />
                          Edit
                        </button>
                      </>
                    )}

                    {canDeleteServing && (
                      <button
                        className="ghost-button danger-text"
                        onClick={() => handleDeleteTeam(team)}
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="panel">
          <div className="toolbar serving-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search youth, team, role, availability..."
              />
            </div>

            <select
              className="select"
              value={teamFilter}
              onChange={(event) => setTeamFilter(event.target.value)}
            >
              <option value="all">All teams</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              {assignmentStatusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {filteredAssignments.length === 0 ? (
            <div className="empty-state">
              <Users size={48} />
              <h2>No assignments found</h2>
              <p>Assign youth to serving teams and track their ministry involvement.</p>
            </div>
          ) : (
            <div className="assignment-list">
              {filteredAssignments.map((item) => (
                <article className="assignment-card" key={item.id}>
                  <div className="assignment-main">
                    <div className="person-cell">
                      <div className="avatar-circle">
                        {item.youth_members?.full_name?.charAt(0)?.toUpperCase() ?? 'Y'}
                      </div>
                      <div>
                        <strong>{item.youth_members?.full_name || 'Unnamed youth'}</strong>
                        <span>
                          {item.youth_members?.phone || 'No phone'} •{' '}
                          {labelFromValue(item.youth_members?.youth_status)}
                        </span>
                      </div>
                    </div>

                    <span className={`badge serving-status-${item.status}`}>
                      {labelFromValue(item.status)}
                    </span>
                  </div>

                  <div className="assignment-details">
                    <div>
                      <span>Team</span>
                      <strong>{item.serving_teams?.name || '—'}</strong>
                    </div>
                    <div>
                      <span>Role</span>
                      <strong>{item.role_title || '—'}</strong>
                    </div>
                    <div>
                      <span>Start</span>
                      <strong>{item.start_date || '—'}</strong>
                    </div>
                    <div>
                      <span>Training</span>
                      <strong>{item.training_completed ? 'Completed' : 'Not completed'}</strong>
                    </div>
                  </div>

                  {item.availability && (
                    <p className="assignment-note">
                      <strong>Availability:</strong> {item.availability}
                    </p>
                  )}

                  {item.leader_recommendation && (
                    <p className="assignment-note">
                      <strong>Leader recommendation:</strong> {item.leader_recommendation}
                    </p>
                  )}

                  <div className="card-actions">
                    {canManageServing && (
                      <button
                        className="ghost-button"
                        onClick={() => openEditAssignmentModal(item)}
                      >
                        <Edit3 size={16} />
                        Edit
                      </button>
                    )}

                    {canDeleteServing && (
                      <button
                        className="ghost-button danger-text"
                        onClick={() => handleDeleteAssignment(item)}
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {teamModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingTeam ? 'Edit Serving Team' : 'New Serving Team'}
                </p>
                <h2>{editingTeam ? 'Update team' : 'Create team'}</h2>
              </div>

              <button className="icon-button" onClick={closeTeamModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid single-column-form" onSubmit={handleSaveTeam}>
              <label>
                Team Name *
                <input
                  value={teamForm.name}
                  onChange={(event) => updateTeamForm('name', event.target.value)}
                  placeholder="Media Team"
                  required
                />
              </label>

              <label>
                Team Leader
                <select
                  value={teamForm.leader_id}
                  onChange={(event) => updateTeamForm('leader_id', event.target.value)}
                >
                  <option value="">No leader selected</option>
                  {leaders.map((leader) => (
                    <option key={leader.id} value={leader.id}>
                      {leader.full_name || 'Unnamed leader'} — {leader.roles.join(', ')}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Status
                <select
                  value={teamForm.is_active ? 'active' : 'inactive'}
                  onChange={(event) =>
                    updateTeamForm('is_active', event.target.value === 'active')
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              <label>
                Description
                <textarea
                  value={teamForm.description}
                  onChange={(event) =>
                    updateTeamForm('description', event.target.value)
                  }
                  placeholder="Describe this serving team..."
                  rows={4}
                />
              </label>

              <div className="form-actions">
                <button type="button" className="ghost-button" onClick={closeTeamModal}>
                  Cancel
                </button>

                <button type="submit" className="primary-button small" disabled={saving}>
                  {saving ? 'Saving...' : editingTeam ? 'Save Team' : 'Create Team'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {assignmentModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingAssignment ? 'Edit Assignment' : 'New Assignment'}
                </p>
                <h2>
                  {editingAssignment
                    ? 'Update serving assignment'
                    : 'Assign youth to serving team'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeAssignmentModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveAssignment}>
              <label>
                Youth Member *
                <select
                  value={assignmentForm.youth_member_id}
                  onChange={(event) =>
                    updateAssignmentForm('youth_member_id', event.target.value)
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
                Serving Team *
                <select
                  value={assignmentForm.serving_team_id}
                  onChange={(event) =>
                    updateAssignmentForm('serving_team_id', event.target.value)
                  }
                  required
                >
                  <option value="">Select team</option>
                  {teams
                    .filter((team) => team.is_active)
                    .map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Role Title
                <input
                  value={assignmentForm.role_title}
                  onChange={(event) =>
                    updateAssignmentForm('role_title', event.target.value)
                  }
                  placeholder="Camera operator, singer, prayer leader..."
                />
              </label>

              <label>
                Start Date
                <input
                  type="date"
                  value={assignmentForm.start_date}
                  onChange={(event) =>
                    updateAssignmentForm('start_date', event.target.value)
                  }
                />
              </label>

              <label>
                Training Completed
                <select
                  value={assignmentForm.training_completed ? 'yes' : 'no'}
                  onChange={(event) =>
                    updateAssignmentForm(
                      'training_completed',
                      event.target.value === 'yes'
                    )
                  }
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </label>

              <label>
                Status
                <select
                  value={assignmentForm.status}
                  onChange={(event) =>
                    updateAssignmentForm('status', event.target.value)
                  }
                >
                  {assignmentStatusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="span-2">
                Availability
                <textarea
                  value={assignmentForm.availability}
                  onChange={(event) =>
                    updateAssignmentForm('availability', event.target.value)
                  }
                  placeholder="Available Sundays, Saturdays, evening programs..."
                  rows={3}
                />
              </label>

              <label className="span-2">
                Leader Recommendation
                <textarea
                  value={assignmentForm.leader_recommendation}
                  onChange={(event) =>
                    updateAssignmentForm(
                      'leader_recommendation',
                      event.target.value
                    )
                  }
                  placeholder="Notes from leader about readiness, character, strengths..."
                  rows={4}
                />
              </label>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeAssignmentModal}
                >
                  Cancel
                </button>

                <button type="submit" className="primary-button small" disabled={saving}>
                  {saving
                    ? 'Saving...'
                    : editingAssignment
                      ? 'Save Assignment'
                      : 'Create Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}