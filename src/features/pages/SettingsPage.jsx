import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Edit3,
  RefreshCcw,
  Save,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const roleOptions = [
  { value: 'youth_admin', label: 'Youth Admin / Youth Leader' },
  { value: 'committee_member', label: 'Committee Member' },
  { value: 'bible_study_leader', label: 'Bible Study Leader' },
  { value: 'content_manager', label: 'Content Manager' },
  { value: 'youth_member', label: 'Youth Member' },
  { value: 'viewer', label: 'Viewer' },
];

const requestRoleOptions = [
  { value: 'youth_admin', label: 'Youth Admin / Youth Leader' },
  { value: 'committee_member', label: 'Committee Member' },
  { value: 'bible_study_leader', label: 'Bible Study Leader' },
  { value: 'content_manager', label: 'Content Manager' },
  { value: 'viewer', label: 'Viewer' },
];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function prettyJson(value) {
  return JSON.stringify(value ?? {}, null, 2);
}

export default function SettingsPage() {
  const { user } = useAuth();
  const {
    selectedChurch,
    selectedChurchRoles,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
  } = useChurch();

  const canManageSettings = isSuperAdmin || isYouthAdmin;
  const canManageRoles = isSuperAdmin;
  const canRequestRoles = isSuperAdmin || isYouthAdmin;

  const [activeTab, setActiveTab] = useState('settings');

  const [settingsRows, setSettingsRows] = useState([]);
  const [roleRows, setRoleRows] = useState([]);
  const [roleRequests, setRoleRequests] = useState([]);
  const [profiles, setProfiles] = useState([]);

  const [settingTexts, setSettingTexts] = useState({});
  const [selectedProfileId, setSelectedProfileId] = useState('');
  const [selectedRole, setSelectedRole] = useState('viewer');

  const [requestProfileId, setRequestProfileId] = useState('');
  const [requestRole, setRequestRole] = useState('youth_admin');
  const [requestReason, setRequestReason] = useState('');

  const [reviewNote, setReviewNote] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function loadSettings() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('app_settings')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('setting_key', { ascending: true });

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    const rows = data ?? [];
    const texts = {};

    rows.forEach((row) => {
      texts[row.setting_key] = prettyJson(row.setting_value);
    });

    setSettingsRows(rows);
    setSettingTexts(texts);
  }

  async function loadRoles() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_user_role_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('full_name', { ascending: true });

    if (error) {
      console.error('Role load error:', error.message);
      return;
    }

    setRoleRows(data ?? []);
  }

  async function loadRoleRequests() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_role_request_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Role request load error:', error.message);
      return;
    }

    setRoleRequests(data ?? []);
  }

  async function loadProfiles() {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, phone')
      .order('full_name', { ascending: true });

    if (error) {
      console.error('Profiles load error:', error.message);
      return;
    }

    setProfiles(data ?? []);
  }

  async function loadAll() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    await Promise.all([
      loadSettings(),
      loadRoles(),
      loadRoleRequests(),
      loadProfiles(),
    ]);

    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  const activeRoleRows = useMemo(
    () => roleRows.filter((row) => row.is_active),
    [roleRows]
  );

  const pendingRequests = useMemo(
    () => roleRequests.filter((request) => request.status === 'pending'),
    [roleRequests]
  );

  function updateSettingText(key, value) {
    setSettingTexts((current) => ({
      ...current,
      [key]: value,
    }));
  }

  async function saveSetting(key) {
    if (!canManageSettings) {
      setErrorMessage('Only Youth Admin or Super Admin can update app settings.');
      return;
    }

    let parsedValue;

    try {
      parsedValue = JSON.parse(settingTexts[key] || '{}');
    } catch (error) {
      setErrorMessage(`Invalid JSON for ${key}. Please fix the formatting.`);
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.from('app_settings').upsert(
      {
        church_id: selectedChurch.id,
        setting_key: key,
        setting_value: parsedValue,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'church_id,setting_key',
      }
    );

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(`${key} saved successfully.`);
    await loadSettings();
  }

  async function assignRole() {
    if (!canManageRoles) {
      setErrorMessage('Only Super Admin can directly assign roles.');
      return;
    }

    if (!selectedProfileId) {
      setErrorMessage('Please select a profile.');
      return;
    }

    if (!selectedRole) {
      setErrorMessage('Please select a role.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.from('user_roles').upsert(
      {
        church_id: selectedChurch.id,
        profile_id: selectedProfileId,
        role: selectedRole,
        is_active: true,
        created_by: user?.id ?? null,
      },
      {
        onConflict: 'church_id,profile_id,role',
      }
    );

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage('Role assigned successfully.');
    await loadRoles();
  }

  async function deactivateRole(row) {
    if (!canManageRoles) {
      setErrorMessage('Only Super Admin can deactivate roles.');
      return;
    }

    if (row.profile_id === user?.id && row.role === 'super_admin') {
      setErrorMessage('You cannot deactivate your own Super Admin role.');
      return;
    }

    const confirmed = window.confirm(
      `Deactivate ${row.role} for ${row.full_name}?`
    );

    if (!confirmed) return;

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('user_roles')
      .update({ is_active: false })
      .eq('id', row.user_role_id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage('Role deactivated successfully.');
    await loadRoles();
  }

  async function createRoleRequest() {
    if (!canRequestRoles) {
      setErrorMessage('Only Youth Admin or Super Admin can create role requests.');
      return;
    }

    if (!requestProfileId) {
      setErrorMessage('Please select the person you are requesting for.');
      return;
    }

    if (!requestReason.trim()) {
      setErrorMessage('Please write the reason for this role request.');
      return;
    }

    const target = profiles.find((profile) => profile.id === requestProfileId);

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.from('role_requests').insert({
      church_id: selectedChurch.id,
      requested_for_profile_id: requestProfileId,
      requested_for_name: target?.full_name ?? null,
      requested_role: requestRole,
      reason: requestReason.trim(),
      status: 'pending',
      requested_by: user?.id ?? null,
    });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setRequestProfileId('');
    setRequestRole('youth_admin');
    setRequestReason('');
    setSuccessMessage('Role request sent to Super Admin.');
    await loadRoleRequests();
  }

  async function approveRequest(request) {
    if (!isSuperAdmin) {
      setErrorMessage('Only Super Admin can approve role requests.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.rpc('approve_role_request', {
      p_request_id: request.id,
      p_review_note: reviewNote || 'Approved.',
    });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setReviewNote('');
    setSuccessMessage('Role request approved and role assigned.');
    await Promise.all([loadRoleRequests(), loadRoles()]);
  }

  async function rejectRequest(request) {
    if (!isSuperAdmin) {
      setErrorMessage('Only Super Admin can reject role requests.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.rpc('reject_role_request', {
      p_request_id: request.id,
      p_review_note: reviewNote || 'Rejected.',
    });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setReviewNote('');
    setSuccessMessage('Role request rejected.');
    await loadRoleRequests();
  }

  if (loading) {
    return <LoadingScreen message="Loading settings..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Settings</p>
          <h1>Workspace settings</h1>
          <p className="muted">
            Manage app identity, feature flags, user roles, and admin role
            requests.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>
        </div>
      </div>

      {!isSuperAdmin && isYouthAdmin && (
        <div className="notice-box">
          Youth Admin mode: you can request admin/leader roles, but only Super
          Admin can approve or directly assign roles.
        </div>
      )}

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can view settings, but role creation and app
          settings changes are reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Your Roles</p>
          <h3 className="small-stat-text">{selectedChurchRoles.join(', ') || '—'}</h3>
          <span>Current workspace access</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Active Roles</p>
          <h3>{activeRoleRows.length}</h3>
          <span>Assigned active roles</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Pending Requests</p>
          <h3>{pendingRequests.length}</h3>
          <span>Waiting for review</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Settings</p>
          <h3>{settingsRows.length}</h3>
          <span>Saved setting groups</span>
        </article>
      </div>

      <div className="tab-row">
        <button
          className={activeTab === 'settings' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('settings')}
        >
          <Settings size={17} />
          App Settings
        </button>

        <button
          className={activeTab === 'roles' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('roles')}
        >
          <Users size={17} />
          User Roles
        </button>

        <button
          className={activeTab === 'requests' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('requests')}
        >
          <ShieldCheck size={17} />
          Role Requests
        </button>
      </div>

      {activeTab === 'settings' && (
        <div className="settings-grid">
          {settingsRows.length === 0 ? (
            <div className="panel">
              <p className="empty-text">No settings found yet.</p>
            </div>
          ) : (
            settingsRows.map((row) => (
              <article className="panel settings-card" key={row.setting_key}>
                <div className="panel-header">
                  <div>
                    <p className="eyebrow">Setting</p>
                    <h2>{row.setting_key}</h2>
                  </div>

                  {canManageSettings && (
                    <button
                      className="primary-button small"
                      onClick={() => saveSetting(row.setting_key)}
                      disabled={saving}
                    >
                      <Save size={17} />
                      Save
                    </button>
                  )}
                </div>

                <textarea
                  className="json-editor"
                  value={settingTexts[row.setting_key] ?? '{}'}
                  onChange={(event) =>
                    updateSettingText(row.setting_key, event.target.value)
                  }
                  disabled={!canManageSettings}
                />
              </article>
            ))
          )}
        </div>
      )}

      {activeTab === 'roles' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">User Roles</p>
              <h2>Role assignments</h2>
              <p className="muted">
                Direct role assignment is reserved for Super Admin. Users should
                first sign up so their profile exists.
              </p>
            </div>
            <Crown size={24} />
          </div>

          {canManageRoles && (
            <div className="role-assign-box">
              <select
                className="select"
                value={selectedProfileId}
                onChange={(event) => setSelectedProfileId(event.target.value)}
              >
                <option value="">Select profile</option>
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.full_name || 'Unnamed profile'} — {profile.phone || 'No phone'}
                  </option>
                ))}
              </select>

              <select
                className="select"
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value)}
              >
                {roleOptions.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>

              <button className="primary-button small" onClick={assignRole} disabled={saving}>
                <UserPlus size={17} />
                Assign Role
              </button>
            </div>
          )}

          {roleRows.length === 0 ? (
            <p className="empty-text">No roles found.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Created By</th>
                    <th>Created</th>
                    <th className="right">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {roleRows.map((row) => (
                    <tr key={row.user_role_id}>
                      <td>
                        <strong>{row.full_name || 'Unnamed profile'}</strong>
                        <span>{row.phone || 'No phone'}</span>
                      </td>

                      <td>
                        <span className={`badge role-badge-${row.role}`}>
                          {labelFromValue(row.role)}
                        </span>
                      </td>

                      <td>
                        <span className={row.is_active ? 'badge status-active' : 'badge status-inactive'}>
                          {row.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>

                      <td>
                        <strong>{row.created_by_name || '—'}</strong>
                        <span>Creator</span>
                      </td>

                      <td>
                        <strong>{new Date(row.created_at).toLocaleDateString()}</strong>
                        <span>Assigned date</span>
                      </td>

                      <td className="right">
                        {canManageRoles && row.is_active && (
                          <button
                            className="icon-button danger-icon"
                            onClick={() => deactivateRole(row)}
                            title="Deactivate role"
                          >
                            <Trash2 size={17} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'requests' && (
        <div className="settings-request-grid">
          <div className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Request Role</p>
                <h2>Ask Super Admin</h2>
                <p className="muted">
                  Use this when a Youth Admin wants someone promoted. Super Admin
                  reviews and approves.
                </p>
              </div>
              <Send size={22} />
            </div>

            {canRequestRoles ? (
              <div className="request-form">
                <label>
                  Person
                  <select
                    value={requestProfileId}
                    onChange={(event) => setRequestProfileId(event.target.value)}
                  >
                    <option value="">Select profile</option>
                    {profiles.map((profile) => (
                      <option key={profile.id} value={profile.id}>
                        {profile.full_name || 'Unnamed profile'} — {profile.phone || 'No phone'}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Requested Role
                  <select
                    value={requestRole}
                    onChange={(event) => setRequestRole(event.target.value)}
                  >
                    {requestRoleOptions.map((role) => (
                      <option key={role.value} value={role.value}>
                        {role.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Reason
                  <textarea
                    value={requestReason}
                    onChange={(event) => setRequestReason(event.target.value)}
                    placeholder="Explain why this person should receive this role..."
                    rows={5}
                  />
                </label>

                <button
                  className="primary-button small"
                  onClick={createRoleRequest}
                  disabled={saving}
                >
                  <Send size={17} />
                  Send Request
                </button>
              </div>
            ) : (
              <p className="empty-text">
                You do not have permission to create role requests.
              </p>
            )}
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Requests</p>
                <h2>Role request inbox</h2>
              </div>
              <ShieldCheck size={22} />
            </div>

            {isSuperAdmin && (
              <label className="review-note-label">
                Review Note
                <input
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  placeholder="Optional approval/rejection note"
                />
              </label>
            )}

            {roleRequests.length === 0 ? (
              <p className="empty-text">No role requests yet.</p>
            ) : (
              <div className="role-request-list">
                {roleRequests.map((request) => (
                  <article className="role-request-card" key={request.id}>
                    <div className="role-request-top">
                      <div>
                        <strong>
                          {request.requested_for_profile_name ||
                            request.requested_for_name ||
                            'Unnamed request'}
                        </strong>
                        <span>
                          Requested role: {labelFromValue(request.requested_role)}
                        </span>
                      </div>

                      <span className={`badge request-status-${request.status}`}>
                        {labelFromValue(request.status)}
                      </span>
                    </div>

                    <p>{request.reason}</p>

                    <div className="role-request-meta">
                      <span>Requested by: {request.requested_by_name || '—'}</span>
                      <span>
                        Created: {new Date(request.created_at).toLocaleDateString()}
                      </span>
                      <span>Reviewed by: {request.reviewed_by_name || '—'}</span>
                      <span>Review note: {request.review_note || '—'}</span>
                    </div>

                    {isSuperAdmin && request.status === 'pending' && (
                      <div className="card-actions">
                        <button
                          className="ghost-button"
                          onClick={() => approveRequest(request)}
                          disabled={saving}
                        >
                          <CheckCircle2 size={16} />
                          Approve
                        </button>

                        <button
                          className="ghost-button danger-text"
                          onClick={() => rejectRequest(request)}
                          disabled={saving}
                        >
                          <XCircle size={16} />
                          Reject
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}