import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  GraduationCap,
  Layers3,
  ListChecks,
  Plus,
  RefreshCcw,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const today = new Date().toISOString().slice(0, 10);

const emptyLevelForm = {
  name: '',
  description: '',
  sort_order: 0,
  is_active: true,
};

const emptyStepForm = {
  level_id: '',
  title: '',
  description: '',
  sort_order: 0,
  is_active: true,
};

const emptyProgressForm = {
  youth_member_id: '',
  step_id: '',
  progress_status: 'not_started',
  started_at: '',
  completed_at: '',
  notes: '',
};

const progressStatusOptions = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'needs_review', label: 'Needs Review' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function cleanLevelPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    name: form.name.trim(),
    description: form.description.trim() || null,
    sort_order: Number(form.sort_order ?? 0),
    is_active: Boolean(form.is_active),
    created_by: userId || null,
  };
}

function cleanStepPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    level_id: form.level_id,
    title: form.title.trim(),
    description: form.description.trim() || null,
    sort_order: Number(form.sort_order ?? 0),
    is_active: Boolean(form.is_active),
    created_by: userId || null,
  };
}

function cleanProgressPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    youth_member_id: form.youth_member_id,
    step_id: form.step_id,
    progress_status: form.progress_status || 'not_started',
    started_at: form.started_at || null,
    completed_at: form.completed_at || null,
    notes: form.notes.trim() || null,
    updated_by: userId || null,
  };
}

export default function DiscipleshipPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isLeader,
  } = useChurch();

  const canManageDiscipleship =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isLeader;

  const canDeleteDiscipleship = isSuperAdmin || isYouthAdmin;

  const [activeTab, setActiveTab] = useState('progress');

  const [levels, setLevels] = useState([]);
  const [steps, setSteps] = useState([]);
  const [members, setMembers] = useState([]);
  const [progressRows, setProgressRows] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);

  const [selectedYouthId, setSelectedYouthId] = useState('');
  const [searchText, setSearchText] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [levelModalOpen, setLevelModalOpen] = useState(false);
  const [editingLevel, setEditingLevel] = useState(null);
  const [levelForm, setLevelForm] = useState(emptyLevelForm);

  const [stepModalOpen, setStepModalOpen] = useState(false);
  const [editingStep, setEditingStep] = useState(null);
  const [stepForm, setStepForm] = useState(emptyStepForm);

  const [progressModalOpen, setProgressModalOpen] = useState(false);
  const [editingProgress, setEditingProgress] = useState(null);
  const [progressForm, setProgressForm] = useState(emptyProgressForm);

  async function loadLevels() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('discipleship_levels')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.error('Levels load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    setLevels(data ?? []);
  }

  async function loadSteps() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('discipleship_steps')
      .select(
        `
        *,
        discipleship_levels (
          id,
          name,
          sort_order
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .order('sort_order', { ascending: true });

    if (error) {
      console.error('Steps load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    const sorted = (data ?? []).sort((a, b) => {
      const levelA = a.discipleship_levels?.sort_order ?? 999;
      const levelB = b.discipleship_levels?.sort_order ?? 999;

      if (levelA !== levelB) return levelA - levelB;
      return Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0);
    });

    setSteps(sorted);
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

    if (!selectedYouthId && data?.length) {
      setSelectedYouthId(data[0].id);
    }
  }

  async function loadProgressRows() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('youth_discipleship_progress')
      .select(
        `
        *,
        youth_members (
          id,
          full_name,
          phone,
          youth_status
        ),
        discipleship_steps (
          id,
          title,
          sort_order,
          level_id,
          discipleship_levels (
            id,
            name,
            sort_order
          )
        ),
        profiles:updated_by (
          full_name
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('Progress load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    setProgressRows(data ?? []);
  }

  async function loadSummary() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_youth_discipleship_summary')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('youth_name', { ascending: true });

    if (error) {
      console.error('Summary load error:', error.message);
      return;
    }

    setSummaryRows(data ?? []);
  }

  async function loadAll() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    await Promise.all([
      loadLevels(),
      loadSteps(),
      loadMembers(),
      loadProgressRows(),
      loadSummary(),
    ]);

    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  const selectedYouth = useMemo(() => {
    return members.find((member) => member.id === selectedYouthId) ?? null;
  }, [members, selectedYouthId]);

  const progressByStepId = useMemo(() => {
    const map = new Map();

    progressRows
      .filter((row) => row.youth_member_id === selectedYouthId)
      .forEach((row) => {
        map.set(row.step_id, row);
      });

    return map;
  }, [progressRows, selectedYouthId]);

  const selectedYouthSummary = useMemo(() => {
    return summaryRows.find((row) => row.youth_member_id === selectedYouthId) ?? null;
  }, [summaryRows, selectedYouthId]);

  const filteredProgressRows = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return progressRows.filter((row) => {
      const matchesSearch =
        !query ||
        row.youth_members?.full_name?.toLowerCase().includes(query) ||
        row.discipleship_steps?.title?.toLowerCase().includes(query) ||
        row.discipleship_steps?.discipleship_levels?.name
          ?.toLowerCase()
          .includes(query);

      const matchesLevel =
        levelFilter === 'all' ||
        row.discipleship_steps?.level_id === levelFilter;

      const matchesStatus =
        statusFilter === 'all' || row.progress_status === statusFilter;

      return matchesSearch && matchesLevel && matchesStatus;
    });
  }, [progressRows, searchText, levelFilter, statusFilter]);

  const stats = useMemo(() => {
    const totalSteps = steps.filter((step) => step.is_active).length;
    const completed = progressRows.filter(
      (row) => row.progress_status === 'completed'
    ).length;
    const inProgress = progressRows.filter(
      (row) => row.progress_status === 'in_progress'
    ).length;
    const review = progressRows.filter(
      (row) => row.progress_status === 'needs_review'
    ).length;

    return {
      levels: levels.length,
      totalSteps,
      completed,
      inProgress,
      review,
    };
  }, [levels, steps, progressRows]);

  function updateLevelForm(field, value) {
    setLevelForm((current) => ({ ...current, [field]: value }));
  }

  function updateStepForm(field, value) {
    setStepForm((current) => ({ ...current, [field]: value }));
  }

  function updateProgressForm(field, value) {
    setProgressForm((current) => ({ ...current, [field]: value }));
  }

  function openCreateLevelModal() {
    setEditingLevel(null);
    setLevelForm(emptyLevelForm);
    setErrorMessage('');
    setSuccessMessage('');
    setLevelModalOpen(true);
  }

  function openEditLevelModal(level) {
    setEditingLevel(level);
    setLevelForm({
      name: level.name ?? '',
      description: level.description ?? '',
      sort_order: level.sort_order ?? 0,
      is_active: level.is_active ?? true,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setLevelModalOpen(true);
  }

  function closeLevelModal() {
    if (saving) return;

    setLevelModalOpen(false);
    setEditingLevel(null);
    setLevelForm(emptyLevelForm);
  }

  async function handleSaveLevel(event) {
    event.preventDefault();

    if (!levelForm.name.trim()) {
      setErrorMessage('Level name is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanLevelPayload(levelForm, selectedChurch.id, user?.id);

    if (editingLevel?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('discipleship_levels')
        .update(updatePayload)
        .eq('id', editingLevel.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Discipleship level updated successfully.');
    } else {
      const { error } = await supabase.from('discipleship_levels').insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Discipleship level created successfully.');
    }

    setSaving(false);
    closeLevelModal();
    await loadAll();
  }

  async function handleDeleteLevel(level) {
    if (!canDeleteDiscipleship) {
      setErrorMessage('Only Youth Admin or Super Admin can delete levels.');
      return;
    }

    const confirmed = window.confirm(
      `Delete level "${level.name}"? Steps and progress under it will also be removed.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('discipleship_levels')
      .delete()
      .eq('id', level.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Discipleship level deleted successfully.');
    await loadAll();
  }

  function openCreateStepModal(levelId = '') {
    setEditingStep(null);
    setStepForm({
      ...emptyStepForm,
      level_id: levelId,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setStepModalOpen(true);
  }

  function openEditStepModal(step) {
    setEditingStep(step);
    setStepForm({
      level_id: step.level_id ?? '',
      title: step.title ?? '',
      description: step.description ?? '',
      sort_order: step.sort_order ?? 0,
      is_active: step.is_active ?? true,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setStepModalOpen(true);
  }

  function closeStepModal() {
    if (saving) return;

    setStepModalOpen(false);
    setEditingStep(null);
    setStepForm(emptyStepForm);
  }

  async function handleSaveStep(event) {
    event.preventDefault();

    if (!stepForm.level_id) {
      setErrorMessage('Please select a level.');
      return;
    }

    if (!stepForm.title.trim()) {
      setErrorMessage('Step title is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanStepPayload(stepForm, selectedChurch.id, user?.id);

    if (editingStep?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('discipleship_steps')
        .update(updatePayload)
        .eq('id', editingStep.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Discipleship step updated successfully.');
    } else {
      const { error } = await supabase.from('discipleship_steps').insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Discipleship step created successfully.');
    }

    setSaving(false);
    closeStepModal();
    await loadAll();
  }

  async function handleDeleteStep(step) {
    if (!canDeleteDiscipleship) {
      setErrorMessage('Only Youth Admin or Super Admin can delete steps.');
      return;
    }

    const confirmed = window.confirm(
      `Delete step "${step.title}"? Youth progress for this step will also be removed.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('discipleship_steps')
      .delete()
      .eq('id', step.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Discipleship step deleted successfully.');
    await loadAll();
  }

  function openProgressModal(step = null, progress = null) {
    setEditingProgress(progress);

    setProgressForm({
      youth_member_id: selectedYouthId || '',
      step_id: step?.id || progress?.step_id || '',
      progress_status: progress?.progress_status || 'in_progress',
      started_at: progress?.started_at || today,
      completed_at:
        progress?.progress_status === 'completed'
          ? progress?.completed_at || today
          : progress?.completed_at || '',
      notes: progress?.notes || '',
    });

    setErrorMessage('');
    setSuccessMessage('');
    setProgressModalOpen(true);
  }

  function closeProgressModal() {
    if (saving) return;

    setProgressModalOpen(false);
    setEditingProgress(null);
    setProgressForm(emptyProgressForm);
  }

  async function handleSaveProgress(event) {
    event.preventDefault();

    if (!progressForm.youth_member_id) {
      setErrorMessage('Please select a youth member.');
      return;
    }

    if (!progressForm.step_id) {
      setErrorMessage('Please select a discipleship step.');
      return;
    }

    const finalForm = { ...progressForm };

    if (finalForm.progress_status === 'completed' && !finalForm.completed_at) {
      finalForm.completed_at = today;
    }

    if (finalForm.progress_status !== 'completed') {
      finalForm.completed_at = '';
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanProgressPayload(finalForm, selectedChurch.id, user?.id);

    if (editingProgress?.id) {
      const { error } = await supabase
        .from('youth_discipleship_progress')
        .update(payload)
        .eq('id', editingProgress.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Discipleship progress updated successfully.');
    } else {
      const { error } = await supabase
        .from('youth_discipleship_progress')
        .upsert(payload, {
          onConflict: 'youth_member_id,step_id',
        });

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Discipleship progress saved successfully.');
    }

    setSaving(false);
    closeProgressModal();
    await Promise.all([loadProgressRows(), loadSummary()]);
  }

  async function handleDeleteProgress(progress) {
    if (!canDeleteDiscipleship) {
      setErrorMessage('Only Youth Admin or Super Admin can delete progress records.');
      return;
    }

    const confirmed = window.confirm('Delete this discipleship progress record?');

    if (!confirmed) return;

    const { error } = await supabase
      .from('youth_discipleship_progress')
      .delete()
      .eq('id', progress.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Progress record deleted successfully.');
    await Promise.all([loadProgressRows(), loadSummary()]);
  }

  async function markStepCompleted(step, progress = null) {
    if (!selectedYouthId) {
      setErrorMessage('Select a youth member first.');
      return;
    }

    const payload = {
      church_id: selectedChurch.id,
      youth_member_id: selectedYouthId,
      step_id: step.id,
      progress_status: 'completed',
      started_at: progress?.started_at || today,
      completed_at: today,
      notes: progress?.notes || null,
      updated_by: user?.id ?? null,
    };

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('youth_discipleship_progress')
      .upsert(payload, {
        onConflict: 'youth_member_id,step_id',
      });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage('Step marked completed.');
    await Promise.all([loadProgressRows(), loadSummary()]);
  }

  const stepsByLevel = useMemo(() => {
    return levels.map((level) => ({
      ...level,
      steps: steps.filter((step) => step.level_id === level.id),
    }));
  }, [levels, steps]);

  if (loading) {
    return <LoadingScreen message="Loading discipleship progress..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Discipleship</p>
          <h1>Spiritual growth progress</h1>
          <p className="muted">
            Track Foundation, Growth, Service, and Leadership progress for each
            youth.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManageDiscipleship && (
            <>
              <button className="ghost-button" onClick={openCreateLevelModal}>
                <Plus size={17} />
                Level
              </button>

              <button className="ghost-button" onClick={() => openCreateStepModal()}>
                <Plus size={17} />
                Step
              </button>

              <button className="primary-button small" onClick={() => openProgressModal()}>
                <UserCheck size={17} />
                Progress
              </button>
            </>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can create and update discipleship records,
          but deleting is reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Levels</p>
          <h3>{stats.levels}</h3>
          <span>Discipleship stages</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Total Steps</p>
          <h3>{stats.totalSteps}</h3>
          <span>Active growth steps</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Completed</p>
          <h3>{stats.completed}</h3>
          <span>Completed records</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Needs Review</p>
          <h3>{stats.review}</h3>
          <span>Needs leader review</span>
        </article>
      </div>

      <div className="tab-row">
        <button
          className={activeTab === 'progress' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('progress')}
        >
          <UserCheck size={17} />
          Youth Progress
        </button>

        <button
          className={activeTab === 'structure' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('structure')}
        >
          <Layers3 size={17} />
          Levels & Steps
        </button>

        <button
          className={activeTab === 'records' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('records')}
        >
          <ListChecks size={17} />
          Progress Records
        </button>
      </div>

      {activeTab === 'progress' && (
        <div className="discipleship-grid">
          <div className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Select Youth</p>
                <h2>Growth overview</h2>
              </div>
            </div>

            <select
              className="select full-width-select"
              value={selectedYouthId}
              onChange={(event) => setSelectedYouthId(event.target.value)}
            >
              <option value="">Select youth</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.full_name} — {member.phone || 'No phone'}
                </option>
              ))}
            </select>

            {!selectedYouth ? (
              <div className="empty-state">
                <GraduationCap size={48} />
                <h2>No youth selected</h2>
                <p>Select a youth member to track discipleship progress.</p>
              </div>
            ) : (
              <div className="youth-progress-summary">
                <div className="person-cell">
                  <div className="avatar-circle">
                    {selectedYouth.full_name?.charAt(0)?.toUpperCase() ?? 'Y'}
                  </div>
                  <div>
                    <strong>{selectedYouth.full_name}</strong>
                    <span>{selectedYouth.phone || 'No phone'}</span>
                  </div>
                </div>

                <div className="progress-circle">
                  <strong>{selectedYouthSummary?.completion_percent ?? 0}%</strong>
                  <span>completed</span>
                </div>

                <div className="detail-meta-grid">
                  <div>
                    <span>Total Steps</span>
                    <strong>{selectedYouthSummary?.total_steps ?? 0}</strong>
                  </div>
                  <div>
                    <span>Completed</span>
                    <strong>{selectedYouthSummary?.completed_count ?? 0}</strong>
                  </div>
                  <div>
                    <span>In Progress</span>
                    <strong>{selectedYouthSummary?.in_progress_count ?? 0}</strong>
                  </div>
                  <div>
                    <span>Needs Review</span>
                    <strong>{selectedYouthSummary?.needs_review_count ?? 0}</strong>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="panel">
            {!selectedYouth ? (
              <div className="empty-state">
                <CheckCircle2 size={48} />
                <h2>Select youth first</h2>
                <p>After selecting youth, you can update each discipleship step.</p>
              </div>
            ) : (
              <div className="level-progress-list">
                {stepsByLevel.map((level) => (
                  <article className="level-progress-card" key={level.id}>
                    <div className="level-progress-header">
                      <div>
                        <span className={level.is_active ? 'badge status-active' : 'badge status-inactive'}>
                          {level.is_active ? 'Active' : 'Inactive'}
                        </span>
                        <h2>{level.name}</h2>
                        <p>{level.description || 'No description yet.'}</p>
                      </div>
                    </div>

                    <div className="step-progress-list">
                      {level.steps.length === 0 ? (
                        <p className="empty-text">No steps under this level.</p>
                      ) : (
                        level.steps.map((step) => {
                          const progress = progressByStepId.get(step.id);
                          const status = progress?.progress_status || 'not_started';

                          return (
                            <div className="step-progress-row" key={step.id}>
                              <div>
                                <strong>{step.title}</strong>
                                <span>{step.description || 'No description.'}</span>
                              </div>

                              <span className={`badge progress-status-${status}`}>
                                {labelFromValue(status)}
                              </span>

                              {canManageDiscipleship && (
                                <div className="table-actions">
                                  <button
                                    className="icon-button"
                                    onClick={() => openProgressModal(step, progress)}
                                    title="Update progress"
                                  >
                                    <Edit3 size={16} />
                                  </button>

                                  <button
                                    className="icon-button"
                                    onClick={() => markStepCompleted(step, progress)}
                                    title="Mark completed"
                                  >
                                    <CheckCircle2 size={16} />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'structure' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Structure</p>
              <h2>Discipleship levels and steps</h2>
            </div>
          </div>

          <div className="discipleship-structure-list">
            {stepsByLevel.map((level) => (
              <article className="structure-card" key={level.id}>
                <div className="structure-card-header">
                  <div>
                    <span className={level.is_active ? 'badge status-active' : 'badge status-inactive'}>
                      {level.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <h2>{level.name}</h2>
                    <p>{level.description || 'No description yet.'}</p>
                    <small>Sort order: {level.sort_order}</small>
                  </div>

                  <div className="card-actions">
                    {canManageDiscipleship && (
                      <>
                        <button
                          className="ghost-button"
                          onClick={() => openCreateStepModal(level.id)}
                        >
                          <Plus size={16} />
                          Step
                        </button>

                        <button
                          className="ghost-button"
                          onClick={() => openEditLevelModal(level)}
                        >
                          <Edit3 size={16} />
                          Edit
                        </button>
                      </>
                    )}

                    {canDeleteDiscipleship && (
                      <button
                        className="ghost-button danger-text"
                        onClick={() => handleDeleteLevel(level)}
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                <div className="structure-step-list">
                  {level.steps.length === 0 ? (
                    <p className="empty-text">No steps under this level.</p>
                  ) : (
                    level.steps.map((step) => (
                      <div className="structure-step-row" key={step.id}>
                        <div>
                          <strong>{step.title}</strong>
                          <span>{step.description || 'No description.'}</span>
                        </div>

                        <span className={step.is_active ? 'badge status-active' : 'badge status-inactive'}>
                          {step.is_active ? 'Active' : 'Inactive'}
                        </span>

                        <div className="table-actions">
                          {canManageDiscipleship && (
                            <button
                              className="icon-button"
                              onClick={() => openEditStepModal(step)}
                            >
                              <Edit3 size={16} />
                            </button>
                          )}

                          {canDeleteDiscipleship && (
                            <button
                              className="icon-button danger-icon"
                              onClick={() => handleDeleteStep(step)}
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'records' && (
        <div className="panel">
          <div className="toolbar discipleship-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search youth, level, or step..."
              />
            </div>

            <select
              className="select"
              value={levelFilter}
              onChange={(event) => setLevelFilter(event.target.value)}
            >
              <option value="all">All levels</option>
              {levels.map((level) => (
                <option key={level.id} value={level.id}>
                  {level.name}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              {progressStatusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {filteredProgressRows.length === 0 ? (
            <div className="empty-state">
              <ListChecks size={48} />
              <h2>No progress records found</h2>
              <p>Update youth discipleship steps to create progress records.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Youth</th>
                    <th>Level</th>
                    <th>Step</th>
                    <th>Status</th>
                    <th>Dates</th>
                    <th>Updated By</th>
                    <th>Notes</th>
                    <th className="right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredProgressRows.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.youth_members?.full_name || '—'}</strong>
                        <span>{row.youth_members?.phone || 'No phone'}</span>
                      </td>

                      <td>
                        <strong>
                          {row.discipleship_steps?.discipleship_levels?.name || '—'}
                        </strong>
                        <span>Level</span>
                      </td>

                      <td>
                        <strong>{row.discipleship_steps?.title || '—'}</strong>
                        <span>Step</span>
                      </td>

                      <td>
                        <span className={`badge progress-status-${row.progress_status}`}>
                          {labelFromValue(row.progress_status)}
                        </span>
                      </td>

                      <td>
                        <strong>{row.started_at || '—'}</strong>
                        <span>Completed: {row.completed_at || '—'}</span>
                      </td>

                      <td>
                        <strong>{row.profiles?.full_name || '—'}</strong>
                        <span>{new Date(row.updated_at).toLocaleDateString()}</span>
                      </td>

                      <td>
                        <span>{row.notes || '—'}</span>
                      </td>

                      <td className="right">
                        <div className="table-actions">
                          {canManageDiscipleship && (
                            <button
                              className="icon-button"
                              onClick={() => openProgressModal(null, row)}
                            >
                              <Edit3 size={16} />
                            </button>
                          )}

                          {canDeleteDiscipleship && (
                            <button
                              className="icon-button danger-icon"
                              onClick={() => handleDeleteProgress(row)}
                            >
                              <Trash2 size={16} />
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

      {levelModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingLevel ? 'Edit Level' : 'New Level'}
                </p>
                <h2>{editingLevel ? 'Update level' : 'Create discipleship level'}</h2>
              </div>

              <button className="icon-button" onClick={closeLevelModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid single-column-form" onSubmit={handleSaveLevel}>
              <label>
                Level Name *
                <input
                  value={levelForm.name}
                  onChange={(event) => updateLevelForm('name', event.target.value)}
                  placeholder="Foundation"
                  required
                />
              </label>

              <label>
                Sort Order
                <input
                  type="number"
                  value={levelForm.sort_order}
                  onChange={(event) =>
                    updateLevelForm('sort_order', event.target.value)
                  }
                />
              </label>

              <label>
                Status
                <select
                  value={levelForm.is_active ? 'active' : 'inactive'}
                  onChange={(event) =>
                    updateLevelForm('is_active', event.target.value === 'active')
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              <label>
                Description
                <textarea
                  value={levelForm.description}
                  onChange={(event) =>
                    updateLevelForm('description', event.target.value)
                  }
                  placeholder="Describe this discipleship level..."
                  rows={4}
                />
              </label>

              <div className="form-actions">
                <button type="button" className="ghost-button" onClick={closeLevelModal}>
                  Cancel
                </button>

                <button type="submit" className="primary-button small" disabled={saving}>
                  {saving ? 'Saving...' : editingLevel ? 'Save Level' : 'Create Level'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {stepModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingStep ? 'Edit Step' : 'New Step'}
                </p>
                <h2>{editingStep ? 'Update step' : 'Create discipleship step'}</h2>
              </div>

              <button className="icon-button" onClick={closeStepModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveStep}>
              <label>
                Level *
                <select
                  value={stepForm.level_id}
                  onChange={(event) => updateStepForm('level_id', event.target.value)}
                  required
                >
                  <option value="">Select level</option>
                  {levels
                    .filter((level) => level.is_active)
                    .map((level) => (
                      <option key={level.id} value={level.id}>
                        {level.name}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Sort Order
                <input
                  type="number"
                  value={stepForm.sort_order}
                  onChange={(event) =>
                    updateStepForm('sort_order', event.target.value)
                  }
                />
              </label>

              <label className="span-2">
                Step Title *
                <input
                  value={stepForm.title}
                  onChange={(event) => updateStepForm('title', event.target.value)}
                  placeholder="Prayer"
                  required
                />
              </label>

              <label>
                Status
                <select
                  value={stepForm.is_active ? 'active' : 'inactive'}
                  onChange={(event) =>
                    updateStepForm('is_active', event.target.value === 'active')
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              <label className="span-2">
                Description
                <textarea
                  value={stepForm.description}
                  onChange={(event) =>
                    updateStepForm('description', event.target.value)
                  }
                  placeholder="Describe what this step means..."
                  rows={5}
                />
              </label>

              <div className="form-actions span-2">
                <button type="button" className="ghost-button" onClick={closeStepModal}>
                  Cancel
                </button>

                <button type="submit" className="primary-button small" disabled={saving}>
                  {saving ? 'Saving...' : editingStep ? 'Save Step' : 'Create Step'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {progressModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingProgress ? 'Edit Progress' : 'Update Progress'}
                </p>
                <h2>Discipleship progress</h2>
              </div>

              <button className="icon-button" onClick={closeProgressModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveProgress}>
              <label>
                Youth Member *
                <select
                  value={progressForm.youth_member_id}
                  onChange={(event) =>
                    updateProgressForm('youth_member_id', event.target.value)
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
                Step *
                <select
                  value={progressForm.step_id}
                  onChange={(event) =>
                    updateProgressForm('step_id', event.target.value)
                  }
                  required
                >
                  <option value="">Select step</option>
                  {steps
                    .filter((step) => step.is_active)
                    .map((step) => (
                      <option key={step.id} value={step.id}>
                        {step.discipleship_levels?.name} — {step.title}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Status
                <select
                  value={progressForm.progress_status}
                  onChange={(event) =>
                    updateProgressForm('progress_status', event.target.value)
                  }
                >
                  {progressStatusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Started At
                <input
                  type="date"
                  value={progressForm.started_at}
                  onChange={(event) =>
                    updateProgressForm('started_at', event.target.value)
                  }
                />
              </label>

              <label>
                Completed At
                <input
                  type="date"
                  value={progressForm.completed_at}
                  onChange={(event) =>
                    updateProgressForm('completed_at', event.target.value)
                  }
                  disabled={progressForm.progress_status !== 'completed'}
                />
              </label>

              <label className="span-2">
                Notes
                <textarea
                  value={progressForm.notes}
                  onChange={(event) => updateProgressForm('notes', event.target.value)}
                  placeholder="Leader notes about this youth’s growth..."
                  rows={5}
                />
              </label>

              <div className="form-actions span-2">
                <button type="button" className="ghost-button" onClick={closeProgressModal}>
                  Cancel
                </button>

                <button type="submit" className="primary-button small" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Progress'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}