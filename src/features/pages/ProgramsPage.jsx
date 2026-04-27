import FileUploadField from '../../components/FileUploadField';
import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Edit3,
  ListChecks,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const today = new Date().toISOString().slice(0, 10);

const emptyProgramForm = {
  title: '',
  description: '',
  program_date: today,
  start_time: '',
  end_time: '',
  location: '',
  poster_url: '',
  registration_required: false,
  capacity_limit: '',
  registration_deadline: '',
  status: 'upcoming',
  organizer_id: '',
};

const programStatusOptions = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const registrationStatusOptions = [
  { value: 'coming', label: 'Coming' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'not_coming', label: 'Not Coming' },
  { value: 'cancelled', label: 'Cancelled' },
];

const paymentStatusOptions = [
  { value: 'not_required', label: 'Not Required' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Partial' },
  { value: 'paid', label: 'Paid' },
];

const attendanceStatusOptions = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'excused', label: 'Excused' },
  { value: 'visitor', label: 'Visitor' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function cleanProgramPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    title: form.title.trim(),
    description: form.description.trim() || null,
    program_date: form.program_date,
    start_time: form.start_time || null,
    end_time: form.end_time || null,
    location: form.location.trim() || null,
    poster_url: form.poster_url.trim() || null,
    registration_required: Boolean(form.registration_required),
    capacity_limit: form.capacity_limit ? Number(form.capacity_limit) : null,
    registration_deadline: form.registration_deadline || null,
    status: form.status || 'upcoming',
    organizer_id: form.organizer_id || null,
    created_by: userId || null,
  };
}

export default function ProgramsPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isContentManager,
    isLeader,
  } = useChurch();

  const canManagePrograms =
    isSuperAdmin ||
    isYouthAdmin ||
    isCommitteeMember ||
    isContentManager ||
    isLeader;

  const canDeletePrograms = isSuperAdmin || isYouthAdmin;

  const [programs, setPrograms] = useState([]);
  const [members, setMembers] = useState([]);
  const [leaders, setLeaders] = useState([]);

  const [selectedProgram, setSelectedProgram] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [attendanceRows, setAttendanceRows] = useState([]);

  const [activeTab, setActiveTab] = useState('programs');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('upcoming');

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState(null);
  const [programForm, setProgramForm] = useState(emptyProgramForm);

  async function loadPrograms() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const { data, error } = await supabase
      .from('v_program_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('program_date', { ascending: false });

    if (error) {
      console.error('Programs load error:', error.message);
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setPrograms(data ?? []);

    if (!selectedProgram && data?.length) {
      setSelectedProgram(data[0]);
    }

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
        'content_manager',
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
    await Promise.all([loadPrograms(), loadMembers(), loadLeaders()]);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  async function loadProgramDetails(program) {
    if (!program?.id || !selectedChurch?.id) {
      setRegistrations([]);
      setAttendanceRows([]);
      return;
    }

    setDetailsLoading(true);
    setErrorMessage('');

    const { data: registrationData, error: registrationError } = await supabase
      .from('program_registrations')
      .select(
        `
        *,
        youth_members (
          id,
          full_name,
          phone,
          youth_status
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .eq('program_id', program.id)
      .order('registered_at', { ascending: false });

    if (registrationError) {
      setErrorMessage(registrationError.message);
      setDetailsLoading(false);
      return;
    }

    const { data: attendanceData, error: attendanceError } = await supabase
      .from('program_attendance')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .eq('program_id', program.id);

    if (attendanceError) {
      setErrorMessage(attendanceError.message);
      setDetailsLoading(false);
      return;
    }

    const attendanceMap = new Map();

    (attendanceData ?? []).forEach((row) => {
      attendanceMap.set(row.youth_member_id, row);
    });

    const rows = (registrationData ?? [])
      .filter((registration) =>
        ['coming', 'maybe'].includes(registration.registration_status)
      )
      .map((registration) => {
        const youth = registration.youth_members;
        const existing = attendanceMap.get(registration.youth_member_id);

        return {
          youth_member_id: registration.youth_member_id,
          youth_name: youth?.full_name ?? 'Unnamed youth',
          youth_phone: youth?.phone ?? '',
          registration_status: registration.registration_status,
          attendance_status: existing?.attendance_status ?? 'present',
          notes: existing?.notes ?? '',
        };
      })
      .sort((a, b) => a.youth_name.localeCompare(b.youth_name));

    setRegistrations(registrationData ?? []);
    setAttendanceRows(rows);
    setDetailsLoading(false);
  }

  function selectProgram(program) {
    setSelectedProgram(program);
    loadProgramDetails(program);
  }

  useEffect(() => {
    if (selectedProgram?.id) {
      loadProgramDetails(selectedProgram);
    }
  }, [selectedProgram?.id]);

  const filteredPrograms = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return programs.filter((program) => {
      const matchesSearch =
        !query ||
        program.title?.toLowerCase().includes(query) ||
        program.description?.toLowerCase().includes(query) ||
        program.location?.toLowerCase().includes(query) ||
        program.organizer_name?.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'all' || program.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [programs, searchText, statusFilter]);

  const stats = useMemo(() => {
    return programs.reduce(
      (acc, program) => {
        acc.total += 1;

        if (program.status === 'upcoming' && program.program_date >= today) {
          acc.upcoming += 1;
        }

        if (program.status === 'completed') {
          acc.completed += 1;
        }

        acc.coming += Number(program.coming_count ?? 0);
        acc.attended += Number(program.attended_count ?? 0);

        return acc;
      },
      {
        total: 0,
        upcoming: 0,
        completed: 0,
        coming: 0,
        attended: 0,
      }
    );
  }, [programs]);

  function updateProgramForm(field, value) {
    setProgramForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openCreateProgramModal() {
    setEditingProgram(null);
    setProgramForm(emptyProgramForm);
    setErrorMessage('');
    setSuccessMessage('');
    setProgramModalOpen(true);
  }

  function openEditProgramModal(program) {
    setEditingProgram(program);
    setProgramForm({
      title: program.title ?? '',
      description: program.description ?? '',
      program_date: program.program_date ?? today,
      start_time: program.start_time ?? '',
      end_time: program.end_time ?? '',
      location: program.location ?? '',
      poster_url: program.poster_url ?? '',
      registration_required: program.registration_required ?? false,
      capacity_limit: program.capacity_limit ?? '',
      registration_deadline: program.registration_deadline
        ? program.registration_deadline.slice(0, 16)
        : '',
      status: program.status ?? 'upcoming',
      organizer_id: program.organizer_id ?? '',
    });
    setErrorMessage('');
    setSuccessMessage('');
    setProgramModalOpen(true);
  }

  function closeProgramModal() {
    if (saving) return;

    setProgramModalOpen(false);
    setEditingProgram(null);
    setProgramForm(emptyProgramForm);
  }

  async function handleSaveProgram(event) {
    event.preventDefault();

    if (!selectedChurch?.id) {
      setErrorMessage('No church workspace selected.');
      return;
    }

    if (!programForm.title.trim()) {
      setErrorMessage('Program title is required.');
      return;
    }

    if (!programForm.program_date) {
      setErrorMessage('Program date is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanProgramPayload(programForm, selectedChurch.id, user?.id);

    if (editingProgram?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('programs')
        .update(updatePayload)
        .eq('id', editingProgram.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Program updated successfully.');
    } else {
      const { error } = await supabase.from('programs').insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Program created successfully.');
    }

    setSaving(false);
    closeProgramModal();
    await loadPrograms();
  }

  async function handleDeleteProgram(program) {
    if (!canDeletePrograms) {
      setErrorMessage('Only Youth Admin or Super Admin can delete programs.');
      return;
    }

    const confirmed = window.confirm(
      `Delete "${program.title}"? Registrations and attendance will also be removed.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('programs')
      .delete()
      .eq('id', program.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Program deleted successfully.');

    if (selectedProgram?.id === program.id) {
      setSelectedProgram(null);
      setRegistrations([]);
      setAttendanceRows([]);
    }

    await loadPrograms();
  }

  async function toggleRegistration(member) {
    if (!selectedProgram?.id) {
      setErrorMessage('Select a program first.');
      return;
    }

    const existing = registrations.find(
      (registration) => registration.youth_member_id === member.id
    );

    const nextStatus =
      existing?.registration_status === 'coming' ? 'cancelled' : 'coming';

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.from('program_registrations').upsert(
      {
        church_id: selectedChurch.id,
        program_id: selectedProgram.id,
        youth_member_id: member.id,
        registration_status: nextStatus,
        payment_status: 'not_required',
        notes: null,
      },
      {
        onConflict: 'program_id,youth_member_id',
      }
    );

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(
      nextStatus === 'coming'
        ? `${member.full_name} registered for the program.`
        : `${member.full_name} registration cancelled.`
    );

    await Promise.all([loadPrograms(), loadProgramDetails(selectedProgram)]);
  }

  function updateRegistration(rowId, field, value) {
    setRegistrations((current) =>
      current.map((row) =>
        row.id === rowId
          ? {
              ...row,
              [field]: value,
            }
          : row
      )
    );
  }

  async function saveRegistrationRow(row) {
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('program_registrations')
      .update({
        registration_status: row.registration_status,
        payment_status: row.payment_status || 'not_required',
        notes: row.notes || null,
      })
      .eq('id', row.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage('Registration updated.');
    await Promise.all([loadPrograms(), loadProgramDetails(selectedProgram)]);
  }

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

  async function saveProgramAttendance() {
    if (!selectedProgram?.id) {
      setErrorMessage('Select a program first.');
      return;
    }

    if (attendanceRows.length === 0) {
      setErrorMessage('No registered youth available for attendance.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const rows = attendanceRows.map((row) => ({
      church_id: selectedChurch.id,
      program_id: selectedProgram.id,
      youth_member_id: row.youth_member_id,
      attendance_status: row.attendance_status,
      notes: row.notes || null,
      marked_by: user?.id ?? null,
    }));

    const { error } = await supabase.from('program_attendance').upsert(rows, {
      onConflict: 'program_id,youth_member_id',
    });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage('Program attendance saved.');
    await Promise.all([loadPrograms(), loadProgramDetails(selectedProgram)]);
  }

  async function markProgramCompleted() {
    if (!selectedProgram?.id) return;

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('programs')
      .update({ status: 'completed' })
      .eq('id', selectedProgram.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage('Program marked as completed.');
    await loadPrograms();
  }

  if (loading) {
    return <LoadingScreen message="Loading programs..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Programs</p>
          <h1>Youth events and registration</h1>
          <p className="muted">
            Manage youth programs, trainings, prayer nights, retreats,
            registration, and event attendance.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManagePrograms && (
            <button className="primary-button small" onClick={openCreateProgramModal}>
              <Plus size={17} />
              New Program
            </button>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can create and update programs,
          registrations, and attendance, but deleting is reserved for Youth Admin
          or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Total Programs</p>
          <h3>{stats.total}</h3>
          <span>All recorded programs</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Upcoming</p>
          <h3>{stats.upcoming}</h3>
          <span>Scheduled programs</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Registrations</p>
          <h3>{stats.coming}</h3>
          <span>Coming responses</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Attendance</p>
          <h3>{stats.attended}</h3>
          <span>Marked present/late/visitor</span>
        </article>
      </div>

      <div className="tab-row">
        <button
          className={activeTab === 'programs' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('programs')}
        >
          <CalendarDays size={17} />
          Programs
        </button>

        <button
          className={activeTab === 'registrations' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('registrations')}
        >
          <Users size={17} />
          Registrations
        </button>

        <button
          className={activeTab === 'attendance' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('attendance')}
        >
          <ListChecks size={17} />
          Attendance
        </button>
      </div>

      {activeTab === 'programs' && (
        <div className="panel">
          <div className="toolbar care-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search title, location, description, or organizer..."
              />
            </div>

            <select
              className="select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              {programStatusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            {canManagePrograms && (
              <button className="primary-button small" onClick={openCreateProgramModal}>
                <Plus size={17} />
                Add
              </button>
            )}
          </div>

          {filteredPrograms.length === 0 ? (
            <div className="empty-state">
              <CalendarDays size={48} />
              <h2>No programs found</h2>
              <p>Create a program, training, retreat, or prayer night.</p>
            </div>
          ) : (
            <div className="program-grid">
              {filteredPrograms.map((program) => (
                <article
                  key={program.id}
                  className={
                    selectedProgram?.id === program.id
                      ? 'program-card active-program-card'
                      : 'program-card'
                  }
                  onClick={() => selectProgram(program)}
                >
                  {program.poster_url ? (
                    <img
                      className="program-poster"
                      src={program.poster_url}
                      alt={program.title}
                    />
                  ) : (
                    <div className="program-poster-placeholder">
                      <CalendarDays size={34} />
                    </div>
                  )}

                  <div className="program-card-body">
                    <div className="program-card-top">
                      <span className={`badge program-status-${program.status}`}>
                        {labelFromValue(program.status)}
                      </span>
                      <span className="program-date-pill">
                        {program.program_date}
                      </span>
                    </div>

                    <h2>{program.title}</h2>
                    <p>{program.description || 'No description yet.'}</p>

                    <div className="meta-grid">
                      <div>
                        <span>Time</span>
                        <strong>
                          {program.start_time || '—'}
                          {program.end_time ? ` - ${program.end_time}` : ''}
                        </strong>
                      </div>
                      <div>
                        <span>Location</span>
                        <strong>{program.location || '—'}</strong>
                      </div>
                      <div>
                        <span>Coming</span>
                        <strong>{program.coming_count ?? 0}</strong>
                      </div>
                      <div>
                        <span>Attended</span>
                        <strong>{program.attended_count ?? 0}</strong>
                      </div>
                    </div>

                    <div className="card-actions">
                      {canManagePrograms && (
                        <button
                          className="ghost-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openEditProgramModal(program);
                          }}
                        >
                          <Edit3 size={16} />
                          Edit
                        </button>
                      )}

                      {canManagePrograms && program.status !== 'completed' && (
                        <button
                          className="ghost-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedProgram(program);
                            markProgramCompleted();
                          }}
                        >
                          <CheckCircle2 size={16} />
                          Complete
                        </button>
                      )}

                      {canDeletePrograms && (
                        <button
                          className="ghost-button danger-text"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleDeleteProgram(program);
                          }}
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
      )}

      {activeTab === 'registrations' && (
        <div className="panel">
          <div className="attendance-header">
            <div>
              <p className="eyebrow">Registrations</p>
              <h2>{selectedProgram?.title || 'Select a program'}</h2>
              <p className="muted">
                Select a program card first, then register youth or update
                registration status.
              </p>
            </div>

            <select
              className="select wide-select"
              value={selectedProgram?.id ?? ''}
              onChange={(event) => {
                const program = programs.find(
                  (item) => item.id === event.target.value
                );
                if (program) selectProgram(program);
              }}
            >
              <option value="">Select program</option>
              {programs.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.program_date} — {program.title}
                </option>
              ))}
            </select>
          </div>

          {!selectedProgram ? (
            <div className="empty-state">
              <CalendarDays size={48} />
              <h2>No program selected</h2>
              <p>Select a program to manage registrations.</p>
            </div>
          ) : detailsLoading ? (
            <LoadingScreen message="Loading program details..." />
          ) : (
            <div className="program-detail-grid">
              <div className="panel inner-panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Youth List</p>
                    <h2>Quick register</h2>
                  </div>
                </div>

                <div className="program-member-list">
                  {members.map((member) => {
                    const existing = registrations.find(
                      (registration) =>
                        registration.youth_member_id === member.id &&
                        registration.registration_status !== 'cancelled'
                    );

                    return (
                      <div className="program-member-row" key={member.id}>
                        <div className="person-cell">
                          <div className="avatar-circle">
                            {member.full_name?.charAt(0)?.toUpperCase() ?? 'Y'}
                          </div>
                          <div>
                            <strong>{member.full_name}</strong>
                            <span>{member.phone || 'No phone'}</span>
                          </div>
                        </div>

                        <button
                          className={existing ? 'ghost-button selected-button' : 'ghost-button'}
                          onClick={() => toggleRegistration(member)}
                          disabled={saving}
                        >
                          {existing ? 'Registered' : 'Register'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="panel inner-panel">
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Registration List</p>
                    <h2>{registrations.length} record(s)</h2>
                  </div>
                </div>

                {registrations.length === 0 ? (
                  <p className="empty-text">No registrations yet.</p>
                ) : (
                  <div className="registration-list">
                    {registrations.map((row) => (
                      <div className="registration-row" key={row.id}>
                        <div>
                          <strong>
                            {row.youth_members?.full_name || 'Unnamed youth'}
                          </strong>
                          <span>{row.youth_members?.phone || 'No phone'}</span>
                        </div>

                        <select
                          value={row.registration_status}
                          onChange={(event) =>
                            updateRegistration(
                              row.id,
                              'registration_status',
                              event.target.value
                            )
                          }
                        >
                          {registrationStatusOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>

                        <select
                          value={row.payment_status || 'not_required'}
                          onChange={(event) =>
                            updateRegistration(
                              row.id,
                              'payment_status',
                              event.target.value
                            )
                          }
                        >
                          {paymentStatusOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>

                        <input
                          value={row.notes || ''}
                          onChange={(event) =>
                            updateRegistration(row.id, 'notes', event.target.value)
                          }
                          placeholder="Notes..."
                        />

                        <button
                          className="ghost-button"
                          onClick={() => saveRegistrationRow(row)}
                          disabled={saving}
                        >
                          <Save size={16} />
                          Save
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="panel">
          <div className="attendance-header">
            <div>
              <p className="eyebrow">Program Attendance</p>
              <h2>{selectedProgram?.title || 'Select a program'}</h2>
              <p className="muted">
                Attendance list is built from youth registered as coming or
                maybe.
              </p>
            </div>

            <select
              className="select wide-select"
              value={selectedProgram?.id ?? ''}
              onChange={(event) => {
                const program = programs.find(
                  (item) => item.id === event.target.value
                );
                if (program) selectProgram(program);
              }}
            >
              <option value="">Select program</option>
              {programs.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.program_date} — {program.title}
                </option>
              ))}
            </select>
          </div>

          {!selectedProgram ? (
            <div className="empty-state">
              <ListChecks size={48} />
              <h2>No program selected</h2>
              <p>Select a program to mark attendance.</p>
            </div>
          ) : detailsLoading ? (
            <LoadingScreen message="Loading attendance list..." />
          ) : attendanceRows.length === 0 ? (
            <div className="empty-state">
              <Users size={48} />
              <h2>No registered youth</h2>
              <p>Register youth first before marking attendance.</p>
            </div>
          ) : (
            <>
              <div className="session-summary-card">
                <div>
                  <span>Selected program</span>
                  <strong>{selectedProgram.title}</strong>
                  <p>
                    {selectedProgram.program_date}
                    {selectedProgram.location ? ` • ${selectedProgram.location}` : ''}
                  </p>
                </div>

                <div className="session-mini-counts">
                  <span>{attendanceRows.length} registered</span>
                  <span>
                    {
                      attendanceRows.filter((row) =>
                        ['present', 'late', 'visitor'].includes(
                          row.attendance_status
                        )
                      ).length
                    }{' '}
                    present/late
                  </span>
                </div>
              </div>

              <div className="attendance-list">
                {attendanceRows.map((row) => (
                  <div className="program-attendance-row" key={row.youth_member_id}>
                    <div className="person-cell">
                      <div className="avatar-circle">
                        {row.youth_name?.charAt(0)?.toUpperCase() ?? 'Y'}
                      </div>
                      <div>
                        <strong>{row.youth_name}</strong>
                        <span>
                          {row.youth_phone || 'No phone'} •{' '}
                          {labelFromValue(row.registration_status)}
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

                    <input
                      value={row.notes}
                      onChange={(event) =>
                        updateAttendanceRow(
                          row.youth_member_id,
                          'notes',
                          event.target.value
                        )
                      }
                      placeholder="Attendance notes..."
                    />
                  </div>
                ))}
              </div>

              <div className="form-actions">
                <button
                  className="primary-button small"
                  onClick={saveProgramAttendance}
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

      {programModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingProgram ? 'Edit Program' : 'Create Program'}
                </p>
                <h2>
                  {editingProgram
                    ? `Update ${editingProgram.title}`
                    : 'New youth program'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeProgramModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveProgram}>
              <label>
                Program Title *
                <input
                  value={programForm.title}
                  onChange={(event) =>
                    updateProgramForm('title', event.target.value)
                  }
                  placeholder="Youth Prayer Night"
                  required
                />
              </label>

              <label>
                Program Date *
                <input
                  type="date"
                  value={programForm.program_date}
                  onChange={(event) =>
                    updateProgramForm('program_date', event.target.value)
                  }
                  required
                />
              </label>

              <label>
                Start Time
                <input
                  type="time"
                  value={programForm.start_time}
                  onChange={(event) =>
                    updateProgramForm('start_time', event.target.value)
                  }
                />
              </label>

              <label>
                End Time
                <input
                  type="time"
                  value={programForm.end_time}
                  onChange={(event) =>
                    updateProgramForm('end_time', event.target.value)
                  }
                />
              </label>

              <label>
                Location
                <input
                  value={programForm.location}
                  onChange={(event) =>
                    updateProgramForm('location', event.target.value)
                  }
                  placeholder="Church hall, retreat center..."
                />
              </label>

              <label>
                Organizer
                <select
                  value={programForm.organizer_id}
                  onChange={(event) =>
                    updateProgramForm('organizer_id', event.target.value)
                  }
                >
                  <option value="">No organizer selected</option>
                  {leaders.map((leader) => (
                    <option key={leader.id} value={leader.id}>
                      {leader.full_name || 'Unnamed leader'} —{' '}
                      {leader.roles.join(', ')}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Status
                <select
                  value={programForm.status}
                  onChange={(event) =>
                    updateProgramForm('status', event.target.value)
                  }
                >
                  {programStatusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Capacity Limit
                <input
                  type="number"
                  min="0"
                  value={programForm.capacity_limit}
                  onChange={(event) =>
                    updateProgramForm('capacity_limit', event.target.value)
                  }
                  placeholder="Optional"
                />
              </label>

              <label>
                Registration Required
                <select
                  value={programForm.registration_required ? 'yes' : 'no'}
                  onChange={(event) =>
                    updateProgramForm(
                      'registration_required',
                      event.target.value === 'yes'
                    )
                  }
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </label>

              <label>
                Registration Deadline
                <input
                  type="datetime-local"
                  value={programForm.registration_deadline}
                  onChange={(event) =>
                    updateProgramForm(
                      'registration_deadline',
                      event.target.value
                    )
                  }
                />
              </label>

              <div className="span-2">
  <FileUploadField
    label="Poster Image"
    value={programForm.poster_url}
    onChange={(value) => updateProgramForm('poster_url', value)}
    bucket="youth-images"
    churchId={selectedChurch?.id}
    folder="program-posters"
    accept="image/*"
    helperText="Upload a poster image or paste a Google Drive / OneDrive / image link."
    placeholder="Paste poster image link or upload"
  />
</div>

              <label className="span-2">
                Description
                <textarea
                  value={programForm.description}
                  onChange={(event) =>
                    updateProgramForm('description', event.target.value)
                  }
                  placeholder="Describe the program..."
                  rows={5}
                />
              </label>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeProgramModal}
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
                    : editingProgram
                      ? 'Save Program'
                      : 'Create Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}