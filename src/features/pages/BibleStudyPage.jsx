import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  ListChecks,
  Plus,
  RefreshCcw,
  Save,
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

const emptyGroupForm = {
  name: '',
  description: '',
  meeting_day: '',
  meeting_time: '',
  location: '',
  leader_id: '',
  is_active: true,
};

const emptySessionForm = {
  group_id: '',
  session_date: new Date().toISOString().slice(0, 10),
  topic: '',
  bible_passage: '',
  teacher_id: '',
  summary: '',
  memory_verse: '',
  assignment: '',
  notes: '',
};

const dayOptions = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const attendanceStatusOptions = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'excused', label: 'Excused' },
  { value: 'visitor', label: 'Visitor' },
];

const participationOptions = [
  { value: '', label: 'Not selected' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function cleanGroupPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    name: form.name.trim(),
    description: form.description.trim() || null,
    meeting_day: form.meeting_day || null,
    meeting_time: form.meeting_time || null,
    location: form.location.trim() || null,
    leader_id: form.leader_id || null,
    is_active: Boolean(form.is_active),
    created_by: userId || null,
  };
}

function cleanSessionPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    group_id: form.group_id,
    session_date: form.session_date,
    topic: form.topic.trim(),
    bible_passage: form.bible_passage.trim() || null,
    teacher_id: form.teacher_id || null,
    summary: form.summary.trim() || null,
    memory_verse: form.memory_verse.trim() || null,
    assignment: form.assignment.trim() || null,
    notes: form.notes.trim() || null,
    created_by: userId || null,
  };
}

export default function BibleStudyPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isLeader,
  } = useChurch();

  const canManageBibleStudy =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isLeader;

  const canManageGroups =
    isSuperAdmin || isYouthAdmin || isCommitteeMember;

  const canDeleteBibleStudy =
    isSuperAdmin || isYouthAdmin;

  const [activeTab, setActiveTab] = useState('groups');

  const [groups, setGroups] = useState([]);
  const [members, setMembers] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [sessions, setSessions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [groupSearch, setGroupSearch] = useState('');
  const [sessionSearch, setSessionSearch] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [groupForm, setGroupForm] = useState(emptyGroupForm);

  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [selectedGroupForMembers, setSelectedGroupForMembers] = useState(null);
  const [initialGroupMemberIds, setInitialGroupMemberIds] = useState(new Set());
  const [selectedGroupMemberIds, setSelectedGroupMemberIds] = useState(new Set());

  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState(null);
  const [sessionForm, setSessionForm] = useState(emptySessionForm);

  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [attendanceRows, setAttendanceRows] = useState([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);

  async function loadGroups() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_bible_study_group_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('name', { ascending: true });

    if (error) {
      console.error('Groups load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    setGroups(data ?? []);
  }

  async function loadMembers() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_youth_member_overview')
      .select('*')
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

    const merged = (profilesData ?? []).map((profile) => ({
      ...profile,
      roles: rolesByProfile.get(profile.id) ?? [],
    }));

    setLeaders(merged);
  }

  async function loadSessions() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_bible_study_session_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('session_date', { ascending: false });

    if (error) {
      console.error('Sessions load error:', error.message);
      return;
    }

    setSessions(data ?? []);

    if (!selectedSessionId && data?.length) {
      setSelectedSessionId(data[0].id);
    }
  }

  async function loadAll() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    await Promise.all([
      loadGroups(),
      loadMembers(),
      loadLeaders(),
      loadSessions(),
    ]);

    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  const filteredGroups = useMemo(() => {
    const query = groupSearch.trim().toLowerCase();

    return groups.filter((group) => {
      if (!query) return true;

      return (
        group.name?.toLowerCase().includes(query) ||
        group.leader_name?.toLowerCase().includes(query) ||
        group.location?.toLowerCase().includes(query) ||
        group.meeting_day?.toLowerCase().includes(query)
      );
    });
  }, [groups, groupSearch]);

  const filteredSessions = useMemo(() => {
    const query = sessionSearch.trim().toLowerCase();

    return sessions.filter((session) => {
      if (!query) return true;

      return (
        session.topic?.toLowerCase().includes(query) ||
        session.group_name?.toLowerCase().includes(query) ||
        session.bible_passage?.toLowerCase().includes(query) ||
        session.teacher_name?.toLowerCase().includes(query)
      );
    });
  }, [sessions, sessionSearch]);

  const selectedSession = useMemo(() => {
    return sessions.find((session) => session.id === selectedSessionId) ?? null;
  }, [sessions, selectedSessionId]);

  function updateGroupForm(field, value) {
    setGroupForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function updateSessionForm(field, value) {
    setSessionForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openCreateGroupModal() {
    setEditingGroup(null);
    setGroupForm(emptyGroupForm);
    setErrorMessage('');
    setSuccessMessage('');
    setGroupModalOpen(true);
  }

  function openEditGroupModal(group) {
    setEditingGroup(group);
    setGroupForm({
      name: group.name ?? '',
      description: group.description ?? '',
      meeting_day: group.meeting_day ?? '',
      meeting_time: group.meeting_time ?? '',
      location: group.location ?? '',
      leader_id: group.leader_id ?? '',
      is_active: group.is_active ?? true,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setGroupModalOpen(true);
  }

  function closeGroupModal() {
    if (saving) return;

    setGroupModalOpen(false);
    setEditingGroup(null);
    setGroupForm(emptyGroupForm);
  }

  async function handleSaveGroup(event) {
    event.preventDefault();

    if (!selectedChurch?.id) {
      setErrorMessage('No church workspace selected.');
      return;
    }

    if (!groupForm.name.trim()) {
      setErrorMessage('Group name is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanGroupPayload(groupForm, selectedChurch.id, user?.id);

    if (editingGroup?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('bible_study_groups')
        .update(updatePayload)
        .eq('id', editingGroup.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Bible study group updated successfully.');
    } else {
      const { error } = await supabase
        .from('bible_study_groups')
        .insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Bible study group created successfully.');
    }

    setSaving(false);
    closeGroupModal();
    await loadGroups();
  }

  async function handleDeleteGroup(group) {
    if (!canDeleteBibleStudy) {
      setErrorMessage('Only Youth Admin or Super Admin can delete groups.');
      return;
    }

    const confirmed = window.confirm(
      `Delete "${group.name}"? This will also remove its group members and sessions.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('bible_study_groups')
      .delete()
      .eq('id', group.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Bible study group deleted successfully.');
    await loadAll();
  }

  async function openMembersModal(group) {
    setSelectedGroupForMembers(group);
    setMembersModalOpen(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { data, error } = await supabase
      .from('group_members')
      .select('youth_member_id, is_active')
      .eq('church_id', selectedChurch.id)
      .eq('group_id', group.id)
      .eq('is_active', true);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    const ids = new Set((data ?? []).map((row) => row.youth_member_id));

    setInitialGroupMemberIds(ids);
    setSelectedGroupMemberIds(new Set(ids));
  }

  function closeMembersModal() {
    if (saving) return;

    setMembersModalOpen(false);
    setSelectedGroupForMembers(null);
    setInitialGroupMemberIds(new Set());
    setSelectedGroupMemberIds(new Set());
  }

  function toggleGroupMember(youthId) {
    setSelectedGroupMemberIds((current) => {
      const next = new Set(current);

      if (next.has(youthId)) {
        next.delete(youthId);
      } else {
        next.add(youthId);
      }

      return next;
    });
  }

  async function handleSaveGroupMembers() {
    if (!selectedGroupForMembers?.id || !selectedChurch?.id) return;

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const selectedIds = Array.from(selectedGroupMemberIds);
    const initialIds = Array.from(initialGroupMemberIds);

    const idsToActivate = selectedIds.filter(
      (id) => !initialGroupMemberIds.has(id)
    );

    const idsToDeactivate = initialIds.filter(
      (id) => !selectedGroupMemberIds.has(id)
    );

    if (idsToActivate.length > 0) {
      const rows = idsToActivate.map((youthId) => ({
        church_id: selectedChurch.id,
        group_id: selectedGroupForMembers.id,
        youth_member_id: youthId,
        is_active: true,
        created_by: user?.id ?? null,
      }));

      const { error } = await supabase
        .from('group_members')
        .upsert(rows, {
          onConflict: 'group_id,youth_member_id',
        });

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }
    }

    if (idsToDeactivate.length > 0) {
      const { error } = await supabase
        .from('group_members')
        .update({ is_active: false })
        .eq('church_id', selectedChurch.id)
        .eq('group_id', selectedGroupForMembers.id)
        .in('youth_member_id', idsToDeactivate);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }
    }

    setSaving(false);
    setSuccessMessage('Group members updated successfully.');
    closeMembersModal();
    await Promise.all([loadGroups(), loadMembers()]);
  }

  function openCreateSessionModal() {
    setEditingSession(null);
    setSessionForm({
      ...emptySessionForm,
      group_id: groups[0]?.id ?? '',
      teacher_id: user?.id ?? '',
    });
    setErrorMessage('');
    setSuccessMessage('');
    setSessionModalOpen(true);
  }

  function openEditSessionModal(session) {
    setEditingSession(session);
    setSessionForm({
      group_id: session.group_id ?? '',
      session_date: session.session_date ?? new Date().toISOString().slice(0, 10),
      topic: session.topic ?? '',
      bible_passage: session.bible_passage ?? '',
      teacher_id: session.teacher_id ?? '',
      summary: session.summary ?? '',
      memory_verse: session.memory_verse ?? '',
      assignment: session.assignment ?? '',
      notes: session.notes ?? '',
    });
    setErrorMessage('');
    setSuccessMessage('');
    setSessionModalOpen(true);
  }

  function closeSessionModal() {
    if (saving) return;

    setSessionModalOpen(false);
    setEditingSession(null);
    setSessionForm(emptySessionForm);
  }

  async function handleSaveSession(event) {
    event.preventDefault();

    if (!selectedChurch?.id) {
      setErrorMessage('No church workspace selected.');
      return;
    }

    if (!sessionForm.group_id) {
      setErrorMessage('Please select a group.');
      return;
    }

    if (!sessionForm.topic.trim()) {
      setErrorMessage('Topic is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanSessionPayload(sessionForm, selectedChurch.id, user?.id);

    if (editingSession?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('bible_study_sessions')
        .update(updatePayload)
        .eq('id', editingSession.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Bible study session updated successfully.');
    } else {
      const { error } = await supabase
        .from('bible_study_sessions')
        .insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Bible study session created successfully.');
    }

    setSaving(false);
    closeSessionModal();
    await loadSessions();
  }

  async function handleDeleteSession(session) {
    if (!canDeleteBibleStudy) {
      setErrorMessage('Only Youth Admin or Super Admin can delete sessions.');
      return;
    }

    const confirmed = window.confirm(
      `Delete session "${session.topic}"? Attendance records will also be removed.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('bible_study_sessions')
      .delete()
      .eq('id', session.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Session deleted successfully.');
    await loadSessions();
  }

  async function loadAttendanceForSession(session) {
    if (!session?.id || !session?.group_id) {
      setAttendanceRows([]);
      return;
    }

    setAttendanceLoading(true);
    setErrorMessage('');

    const { data: groupMemberRows, error: groupMemberError } = await supabase
      .from('group_members')
      .select(
        `
        youth_member_id,
        youth_members (
          id,
          full_name,
          phone,
          youth_status
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .eq('group_id', session.group_id)
      .eq('is_active', true);

    if (groupMemberError) {
      setErrorMessage(groupMemberError.message);
      setAttendanceLoading(false);
      return;
    }

    const { data: existingAttendance, error: attendanceError } = await supabase
      .from('bible_study_attendance')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .eq('session_id', session.id);

    if (attendanceError) {
      setErrorMessage(attendanceError.message);
      setAttendanceLoading(false);
      return;
    }

    const attendanceMap = new Map();

    (existingAttendance ?? []).forEach((row) => {
      attendanceMap.set(row.youth_member_id, row);
    });

    const rows = (groupMemberRows ?? [])
      .map((row) => {
        const youth = row.youth_members;
        const existing = attendanceMap.get(row.youth_member_id);

        return {
          youth_member_id: row.youth_member_id,
          youth_name: youth?.full_name ?? 'Unnamed youth',
          youth_phone: youth?.phone ?? '',
          youth_status: youth?.youth_status ?? '',
          attendance_status: existing?.attendance_status ?? 'present',
          participation_level: existing?.participation_level ?? '',
          needs_follow_up: existing?.needs_follow_up ?? false,
          notes: existing?.notes ?? '',
        };
      })
      .sort((a, b) => a.youth_name.localeCompare(b.youth_name));

    setAttendanceRows(rows);
    setAttendanceLoading(false);
  }

  useEffect(() => {
    if (!selectedSession) {
      setAttendanceRows([]);
      return;
    }

    loadAttendanceForSession(selectedSession);
  }, [selectedSessionId, selectedSession?.group_id]);

  function updateAttendanceRow(youthId, field, value) {
    setAttendanceRows((current) =>
      current.map((row) =>
        row.youth_member_id === youthId
          ? {
              ...row,
              [field]: value,
            }
          : row
      )
    );
  }

  async function handleSaveAttendance() {
    if (!selectedSession?.id || !selectedChurch?.id) {
      setErrorMessage('Please select a session first.');
      return;
    }

    if (attendanceRows.length === 0) {
      setErrorMessage('This group has no active members to mark attendance for.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const rows = attendanceRows.map((row) => ({
      church_id: selectedChurch.id,
      session_id: selectedSession.id,
      youth_member_id: row.youth_member_id,
      attendance_status: row.attendance_status,
      participation_level: row.participation_level || null,
      needs_follow_up: Boolean(row.needs_follow_up),
      notes: row.notes.trim() || null,
      marked_by: user?.id ?? null,
    }));

    const { error } = await supabase
      .from('bible_study_attendance')
      .upsert(rows, {
        onConflict: 'session_id,youth_member_id',
      });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage('Attendance saved successfully.');
    await loadSessions();
  }

  async function handleCreateFollowUpsFromAttendance() {
    if (!selectedSession?.id) {
      setErrorMessage('Please select a session first.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { data, error } = await supabase.rpc(
      'create_follow_ups_from_session_attendance',
      {
        p_session_id: selectedSession.id,
      }
    );

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(
      `${data?.created_follow_up_cases ?? 0} follow-up case(s) created from attendance.`
    );
  }

  const summaryCards = useMemo(() => {
    const activeGroups = groups.filter((group) => group.is_active).length;
    const totalMembers = groups.reduce(
      (sum, group) => sum + Number(group.active_member_count ?? 0),
      0
    );
    const totalSessions = sessions.length;
    const latestSession = sessions[0]?.session_date ?? '—';

    return {
      activeGroups,
      totalMembers,
      totalSessions,
      latestSession,
    };
  }, [groups, sessions]);

  if (loading) {
    return <LoadingScreen message="Loading Bible study module..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Bible Study</p>
          <h1>Groups, sessions, and attendance</h1>
          <p className="muted">
            Manage Bible study groups, assign youth, create sessions, mark
            attendance, and generate follow-up cases.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManageGroups && (
            <button className="primary-button small" onClick={openCreateGroupModal}>
              <UserPlus size={17} />
              New Group
            </button>
          )}

          {canManageBibleStudy && (
            <button className="primary-button small" onClick={openCreateSessionModal}>
              <CalendarPlus size={17} />
              New Session
            </button>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can create and update Bible study records,
          but deleting is reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Active Groups</p>
          <h3>{summaryCards.activeGroups}</h3>
          <span>Bible study groups</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Group Members</p>
          <h3>{summaryCards.totalMembers}</h3>
          <span>Total active group assignments</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Total Sessions</p>
          <h3>{summaryCards.totalSessions}</h3>
          <span>Recorded sessions</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Latest Session</p>
          <h3 className="small-stat-text">{summaryCards.latestSession}</h3>
          <span>Most recent Bible study</span>
        </article>
      </div>

      <div className="tab-row">
        <button
          className={activeTab === 'groups' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('groups')}
        >
          <Users size={17} />
          Groups
        </button>

        <button
          className={activeTab === 'sessions' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('sessions')}
        >
          <BookOpen size={17} />
          Sessions
        </button>

        <button
          className={activeTab === 'attendance' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('attendance')}
        >
          <ListChecks size={17} />
          Attendance
        </button>
      </div>

      {activeTab === 'groups' && (
        <div className="panel">
          <div className="toolbar two-column-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={groupSearch}
                onChange={(event) => setGroupSearch(event.target.value)}
                placeholder="Search groups by name, leader, location, or day..."
              />
            </div>

            {canManageGroups && (
              <button className="primary-button small" onClick={openCreateGroupModal}>
                <Plus size={17} />
                Add Group
              </button>
            )}
          </div>

          {filteredGroups.length === 0 ? (
            <div className="empty-state">
              <Users size={48} />
              <h2>No Bible study groups found</h2>
              <p>Create a group first, then assign youth members to it.</p>
            </div>
          ) : (
            <div className="card-grid">
              {filteredGroups.map((group) => (
                <article className="ministry-card" key={group.id}>
                  <div className="ministry-card-header">
                    <div>
                      <span className={group.is_active ? 'badge status-active' : 'badge status-inactive'}>
                        {group.is_active ? 'Active' : 'Inactive'}
                      </span>
                      <h2>{group.name}</h2>
                      <p>{group.description || 'No description yet.'}</p>
                    </div>
                  </div>

                  <div className="meta-grid">
                    <div>
                      <span>Leader</span>
                      <strong>{group.leader_name || 'No leader assigned'}</strong>
                    </div>
                    <div>
                      <span>Meeting</span>
                      <strong>
                        {group.meeting_day || 'No day'}
                        {group.meeting_time ? ` • ${group.meeting_time}` : ''}
                      </strong>
                    </div>
                    <div>
                      <span>Location</span>
                      <strong>{group.location || 'No location'}</strong>
                    </div>
                    <div>
                      <span>Members</span>
                      <strong>{group.active_member_count ?? 0}</strong>
                    </div>
                    <div>
                      <span>Sessions</span>
                      <strong>{group.total_sessions ?? 0}</strong>
                    </div>
                    <div>
                      <span>Latest</span>
                      <strong>{group.latest_session_date || '—'}</strong>
                    </div>
                  </div>

                  <div className="card-actions">
                    {canManageGroups && (
                      <>
                        <button
                          className="ghost-button"
                          onClick={() => openMembersModal(group)}
                        >
                          <Users size={16} />
                          Members
                        </button>

                        <button
                          className="ghost-button"
                          onClick={() => openEditGroupModal(group)}
                        >
                          <Edit3 size={16} />
                          Edit
                        </button>
                      </>
                    )}

                    {canDeleteBibleStudy && (
                      <button
                        className="ghost-button danger-text"
                        onClick={() => handleDeleteGroup(group)}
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
      )}

      {activeTab === 'sessions' && (
        <div className="panel">
          <div className="toolbar two-column-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={sessionSearch}
                onChange={(event) => setSessionSearch(event.target.value)}
                placeholder="Search sessions by topic, group, passage, or teacher..."
              />
            </div>

            {canManageBibleStudy && (
              <button className="primary-button small" onClick={openCreateSessionModal}>
                <Plus size={17} />
                Add Session
              </button>
            )}
          </div>

          {filteredSessions.length === 0 ? (
            <div className="empty-state">
              <BookOpen size={48} />
              <h2>No Bible study sessions found</h2>
              <p>Create a session after you create at least one Bible study group.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Topic</th>
                    <th>Group</th>
                    <th>Teacher</th>
                    <th>Passage</th>
                    <th>Attendance</th>
                    <th>Follow-Up</th>
                    <th className="right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredSessions.map((session) => (
                    <tr key={session.id}>
                      <td>
                        <strong>{session.session_date}</strong>
                        <span>Session date</span>
                      </td>

                      <td>
                        <strong>{session.topic}</strong>
                        <span>{session.memory_verse || 'No memory verse'}</span>
                      </td>

                      <td>
                        <strong>{session.group_name}</strong>
                        <span>Bible study group</span>
                      </td>

                      <td>
                        <strong>{session.teacher_name || '—'}</strong>
                        <span>Teacher/leader</span>
                      </td>

                      <td>
                        <strong>{session.bible_passage || '—'}</strong>
                        <span>Bible passage</span>
                      </td>

                      <td>
                        <strong>{session.present_count ?? 0} present</strong>
                        <span>
                          {session.absent_count ?? 0} absent •{' '}
                          {session.late_count ?? 0} late
                        </span>
                      </td>

                      <td>
                        <strong>{session.needs_follow_up_count ?? 0}</strong>
                        <span>Marked for follow-up</span>
                      </td>

                      <td className="right">
                        <div className="table-actions">
                          <button
                            className="icon-button"
                            onClick={() => {
                              setActiveTab('attendance');
                              setSelectedSessionId(session.id);
                            }}
                            title="Mark attendance"
                          >
                            <ListChecks size={17} />
                          </button>

                          {canManageBibleStudy && (
                            <button
                              className="icon-button"
                              onClick={() => openEditSessionModal(session)}
                              title="Edit"
                            >
                              <Edit3 size={17} />
                            </button>
                          )}

                          {canDeleteBibleStudy && (
                            <button
                              className="icon-button danger-icon"
                              onClick={() => handleDeleteSession(session)}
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
      )}

      {activeTab === 'attendance' && (
        <div className="panel">
          <div className="attendance-header">
            <div>
              <p className="eyebrow">Attendance</p>
              <h2>Mark Bible study attendance</h2>
              <p className="muted">
                Select a session, mark attendance, participation, and follow-up
                needs.
              </p>
            </div>

            <div className="attendance-actions">
              <select
                className="select wide-select"
                value={selectedSessionId}
                onChange={(event) => setSelectedSessionId(event.target.value)}
              >
                <option value="">Select session</option>
                {sessions.map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.session_date} — {session.group_name} — {session.topic}
                  </option>
                ))}
              </select>

              <button
                className="ghost-button"
                onClick={() => loadAttendanceForSession(selectedSession)}
                disabled={!selectedSession}
              >
                <RefreshCcw size={17} />
                Reload
              </button>
            </div>
          </div>

          {!selectedSession ? (
            <div className="empty-state">
              <ListChecks size={48} />
              <h2>Select a session</h2>
              <p>Choose a Bible study session to mark attendance.</p>
            </div>
          ) : attendanceLoading ? (
            <LoadingScreen message="Loading attendance list..." />
          ) : attendanceRows.length === 0 ? (
            <div className="empty-state">
              <Users size={48} />
              <h2>No group members</h2>
              <p>
                This session’s group has no active members yet. Go to Groups and
                assign youth first.
              </p>
            </div>
          ) : (
            <>
              <div className="session-summary-card">
                <div>
                  <span>Selected session</span>
                  <strong>{selectedSession.topic}</strong>
                  <p>
                    {selectedSession.session_date} • {selectedSession.group_name}
                    {selectedSession.bible_passage
                      ? ` • ${selectedSession.bible_passage}`
                      : ''}
                  </p>
                </div>

                <div className="session-mini-counts">
                  <span>{attendanceRows.length} youth</span>
                  <span>
                    {
                      attendanceRows.filter(
                        (row) =>
                          row.attendance_status === 'absent' ||
                          row.needs_follow_up
                      ).length
                    }{' '}
                    may need care
                  </span>
                </div>
              </div>

              <div className="attendance-list">
                {attendanceRows.map((row) => (
                  <div className="attendance-row" key={row.youth_member_id}>
                    <div className="person-cell">
                      <div className="avatar-circle">
                        {row.youth_name?.charAt(0)?.toUpperCase() ?? 'Y'}
                      </div>
                      <div>
                        <strong>{row.youth_name}</strong>
                        <span>
                          {row.youth_phone || 'No phone'} •{' '}
                          {labelFromValue(row.youth_status)}
                        </span>
                      </div>
                    </div>

                    <select
                      value={row.attendance_status}
                      onChange={(event) =>
                        updateAttendanceRow(
                          row.youth_member_id,
                          'attendance_status',
                          event.target.value
                        )
                      }
                    >
                      {attendanceStatusOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={row.participation_level}
                      onChange={(event) =>
                        updateAttendanceRow(
                          row.youth_member_id,
                          'participation_level',
                          event.target.value
                        )
                      }
                    >
                      {participationOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>

                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={row.needs_follow_up}
                        onChange={(event) =>
                          updateAttendanceRow(
                            row.youth_member_id,
                            'needs_follow_up',
                            event.target.checked
                          )
                        }
                      />
                      Needs follow-up
                    </label>

                    <input
                      value={row.notes}
                      onChange={(event) =>
                        updateAttendanceRow(
                          row.youth_member_id,
                          'notes',
                          event.target.value
                        )
                      }
                      placeholder="Notes..."
                    />
                  </div>
                ))}
              </div>

              <div className="form-actions">
                <button
                  className="ghost-button"
                  onClick={handleCreateFollowUpsFromAttendance}
                  disabled={saving}
                >
                  <CheckCircle2 size={17} />
                  Generate Follow-Ups
                </button>

                <button
                  className="primary-button small"
                  onClick={handleSaveAttendance}
                  disabled={saving}
                >
                  <Save size={17} />
                  {saving ? 'Saving...' : 'Save Attendance'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {groupModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingGroup ? 'Edit Group' : 'Create Group'}
                </p>
                <h2>
                  {editingGroup
                    ? `Update ${editingGroup.name}`
                    : 'New Bible study group'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeGroupModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveGroup}>
              <label>
                Group Name *
                <input
                  value={groupForm.name}
                  onChange={(event) => updateGroupForm('name', event.target.value)}
                  placeholder="Young Men Bible Study"
                  required
                />
              </label>

              <label>
                Leader
                <select
                  value={groupForm.leader_id}
                  onChange={(event) =>
                    updateGroupForm('leader_id', event.target.value)
                  }
                >
                  <option value="">No leader assigned</option>
                  {leaders.map((leader) => (
                    <option key={leader.id} value={leader.id}>
                      {leader.full_name || 'Unnamed leader'} —{' '}
                      {leader.roles.join(', ')}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Meeting Day
                <select
                  value={groupForm.meeting_day}
                  onChange={(event) =>
                    updateGroupForm('meeting_day', event.target.value)
                  }
                >
                  <option value="">Not selected</option>
                  {dayOptions.map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Meeting Time
                <input
                  type="time"
                  value={groupForm.meeting_time}
                  onChange={(event) =>
                    updateGroupForm('meeting_time', event.target.value)
                  }
                />
              </label>

              <label>
                Location
                <input
                  value={groupForm.location}
                  onChange={(event) =>
                    updateGroupForm('location', event.target.value)
                  }
                  placeholder="Church hall, classroom, home group..."
                />
              </label>

              <label>
                Status
                <select
                  value={groupForm.is_active ? 'active' : 'inactive'}
                  onChange={(event) =>
                    updateGroupForm('is_active', event.target.value === 'active')
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              <label className="span-2">
                Description
                <textarea
                  value={groupForm.description}
                  onChange={(event) =>
                    updateGroupForm('description', event.target.value)
                  }
                  placeholder="Describe the group..."
                  rows={4}
                />
              </label>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeGroupModal}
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
                    : editingGroup
                      ? 'Save Group'
                      : 'Create Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {membersModalOpen && selectedGroupForMembers && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">Group Members</p>
                <h2>{selectedGroupForMembers.name}</h2>
                <p className="muted">
                  Select youth members who belong to this Bible study group.
                </p>
              </div>

              <button className="icon-button" onClick={closeMembersModal}>
                <X size={18} />
              </button>
            </div>

            {members.length === 0 ? (
              <div className="empty-state">
                <Users size={48} />
                <h2>No youth profiles yet</h2>
                <p>Add youth members first, then assign them to groups.</p>
              </div>
            ) : (
              <div className="checkbox-grid">
                {members.map((member) => (
                  <label className="checkbox-card" key={member.id}>
                    <input
                      type="checkbox"
                      checked={selectedGroupMemberIds.has(member.id)}
                      onChange={() => toggleGroupMember(member.id)}
                    />

                    <div className="avatar-circle">
                      {member.full_name?.charAt(0)?.toUpperCase() ?? 'Y'}
                    </div>

                    <div>
                      <strong>{member.full_name}</strong>
                      <span>
                        {member.phone || 'No phone'} •{' '}
                        {labelFromValue(member.youth_status)}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={closeMembersModal}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="button"
                className="primary-button small"
                onClick={handleSaveGroupMembers}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Members'}
              </button>
            </div>
          </div>
        </div>
      )}

      {sessionModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingSession ? 'Edit Session' : 'Create Session'}
                </p>
                <h2>
                  {editingSession
                    ? `Update ${editingSession.topic}`
                    : 'New Bible study session'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeSessionModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveSession}>
              <label>
                Group *
                <select
                  value={sessionForm.group_id}
                  onChange={(event) =>
                    updateSessionForm('group_id', event.target.value)
                  }
                  required
                >
                  <option value="">Select group</option>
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
                Session Date *
                <input
                  type="date"
                  value={sessionForm.session_date}
                  onChange={(event) =>
                    updateSessionForm('session_date', event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Topic *
                <input
                  value={sessionForm.topic}
                  onChange={(event) =>
                    updateSessionForm('topic', event.target.value)
                  }
                  placeholder="Walking with Christ"
                  required
                />
              </label>

              <label>
                Bible Passage
                <input
                  value={sessionForm.bible_passage}
                  onChange={(event) =>
                    updateSessionForm('bible_passage', event.target.value)
                  }
                  placeholder="John 15:1-8"
                />
              </label>

              <label>
                Teacher / Leader
                <select
                  value={sessionForm.teacher_id}
                  onChange={(event) =>
                    updateSessionForm('teacher_id', event.target.value)
                  }
                >
                  <option value="">No teacher selected</option>
                  {leaders.map((leader) => (
                    <option key={leader.id} value={leader.id}>
                      {leader.full_name || 'Unnamed leader'} —{' '}
                      {leader.roles.join(', ')}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Memory Verse
                <input
                  value={sessionForm.memory_verse}
                  onChange={(event) =>
                    updateSessionForm('memory_verse', event.target.value)
                  }
                  placeholder="John 15:5"
                />
              </label>

              <label className="span-2">
                Summary
                <textarea
                  value={sessionForm.summary}
                  onChange={(event) =>
                    updateSessionForm('summary', event.target.value)
                  }
                  placeholder="What was taught?"
                  rows={4}
                />
              </label>

              <label className="span-2">
                Assignment
                <textarea
                  value={sessionForm.assignment}
                  onChange={(event) =>
                    updateSessionForm('assignment', event.target.value)
                  }
                  placeholder="Homework, reading, memory verse, reflection..."
                  rows={3}
                />
              </label>

              <label className="span-2">
                Notes
                <textarea
                  value={sessionForm.notes}
                  onChange={(event) =>
                    updateSessionForm('notes', event.target.value)
                  }
                  placeholder="Leader notes..."
                  rows={3}
                />
              </label>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeSessionModal}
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
                    : editingSession
                      ? 'Save Session'
                      : 'Create Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}