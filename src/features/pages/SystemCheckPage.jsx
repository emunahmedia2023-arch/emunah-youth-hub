import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileArchive,
  RefreshCcw,
  Rocket,
  ServerCog,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const tableChecks = [
  'churches',
  'profiles',
  'user_roles',
  'role_requests',
  'app_settings',

  'youth_members',
  'bible_study_groups',
  'bible_study_sessions',
  'bible_study_attendance',

  'follow_up_cases',
  'follow_up_updates',
  'prayer_requests',
  'prayer_request_updates',

  'programs',
  'program_registrations',
  'program_attendance',

  'announcements',
  'library_categories',
  'library_items',
  'devotionals',

  'serving_teams',
  'youth_serving_assignments',
  'discipleship_levels',
  'discipleship_steps',
  'youth_discipleship_progress',

  'portal_program_registrations',
  'portal_prayer_requests',
  'portal_resource_activity',
  'portal_prayer_care_notes',
];

const viewChecks = [
  'v_youth_member_overview',
  'v_program_overview',
  'v_library_item_overview',
  'v_serving_team_overview',
  'v_youth_discipleship_summary',
  'v_follow_up_case_overview',
  'v_user_role_overview',
  'v_role_request_overview',
  'v_portal_program_registration_overview',
  'v_portal_prayer_request_overview',
  'v_portal_resource_activity_overview',
];

const storageChecks = [
  'youth-images',
  'youth-documents',
  'youth-audio',
  'youth-library',
];

const readinessItems = [
  {
    title: 'Admin dashboard exists',
    description: 'Leaders can view ministry pulse, quick actions, and priority signals.',
    status: 'done',
  },
  {
    title: 'Youth management exists',
    description: 'Youth profiles, status, follow-up, and care information are in place.',
    status: 'done',
  },
  {
    title: 'Bible study attendance exists',
    description: 'Groups, sessions, and attendance tracking are included.',
    status: 'done',
  },
  {
    title: 'Programs and registration exist',
    description: 'Admin program management and youth portal registration are connected.',
    status: 'done',
  },
  {
    title: 'Announcements exist',
    description: 'Leaders can publish youth updates and images.',
    status: 'done',
  },
  {
    title: 'E-library and devotionals exist',
    description: 'Resources, uploads, external links, and devotionals are included.',
    status: 'done',
  },
  {
    title: 'Prayer and follow-up exist',
    description: 'Youth can submit prayer requests, and leaders can care for them.',
    status: 'done',
  },
  {
    title: 'Serving and discipleship exist',
    description: 'Serving teams and discipleship progress are in the admin system.',
    status: 'done',
  },
  {
    title: 'Role hierarchy exists',
    description: 'Super Admin, Youth Admin, Committee, leaders, content managers, and viewers are handled.',
    status: 'done',
  },
  {
    title: 'Final testing still required',
    description: 'We still need a full click-through test after building.',
    status: 'pending',
  },
];

const deploymentItems = [
  'Confirm Supabase URL and anon key are stored in .env',
  'Confirm .env is not committed to GitHub',
  'Run final SQL patches in correct order',
  'Create Supabase Storage buckets',
  'Test Super Admin login',
  'Test Youth Admin permissions',
  'Test Committee member add/edit/no-delete permissions',
  'Test Youth Portal pages',
  'Test uploads and external links',
  'Deploy frontend to Vercel/Netlify or VPS',
  'Set production environment variables',
  'Enable Supabase backups before real use',
];

function labelFromValue(value) {
  if (!value) return 'Unknown';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function getStatusTone(status) {
  if (status === 'ok' || status === 'done') return 'good';
  if (status === 'warning' || status === 'pending') return 'warning';
  return 'danger';
}

function StatusIcon({ status }) {
  if (status === 'ok' || status === 'done') {
    return <CheckCircle2 size={18} />;
  }

  if (status === 'warning' || status === 'pending') {
    return <AlertTriangle size={18} />;
  }

  return <XCircle size={18} />;
}

export default function SystemCheckPage() {
  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    selectedChurchRoles,
  } = useChurch();

  const [tableResults, setTableResults] = useState([]);
  const [viewResults, setViewResults] = useState([]);
  const [rpcResults, setRpcResults] = useState([]);
  const [storageResults, setStorageResults] = useState([]);

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const canRunSystemCheck = isSuperAdmin || isYouthAdmin;

  async function checkTable(tableName) {
    try {
      const { error, count } = await supabase
        .from(tableName)
        .select('id', {
          count: 'exact',
          head: true,
        });

      if (error) {
        return {
          name: tableName,
          type: 'table',
          status: 'error',
          message: error.message,
          count: null,
        };
      }

      return {
        name: tableName,
        type: 'table',
        status: 'ok',
        message: 'Available',
        count: count ?? 0,
      };
    } catch (error) {
      return {
        name: tableName,
        type: 'table',
        status: 'error',
        message: error?.message || 'Check failed',
        count: null,
      };
    }
  }

  async function checkView(viewName) {
    try {
      let query = supabase
        .from(viewName)
        .select('*', {
          count: 'exact',
          head: true,
        });

      if (selectedChurch?.id) {
        query = query.eq('church_id', selectedChurch.id);
      }

      const { error, count } = await query;

      if (error) {
        return {
          name: viewName,
          type: 'view',
          status: 'error',
          message: error.message,
          count: null,
        };
      }

      return {
        name: viewName,
        type: 'view',
        status: 'ok',
        message: 'Available',
        count: count ?? 0,
      };
    } catch (error) {
      return {
        name: viewName,
        type: 'view',
        status: 'error',
        message: error?.message || 'Check failed',
        count: null,
      };
    }
  }

  async function checkRpc(name, runner) {
    try {
      const { error, data } = await runner();

      if (error) {
        return {
          name,
          type: 'rpc',
          status: 'error',
          message: error.message,
          data: null,
        };
      }

      return {
        name,
        type: 'rpc',
        status: 'ok',
        message: 'Function returned successfully',
        data,
      };
    } catch (error) {
      return {
        name,
        type: 'rpc',
        status: 'error',
        message: error?.message || 'Check failed',
        data: null,
      };
    }
  }

  async function checkStorageBucket(bucketName) {
    if (!selectedChurch?.id) {
      return {
        name: bucketName,
        type: 'storage',
        status: 'warning',
        message: 'No selected church workspace',
      };
    }

    try {
      const { error } = await supabase.storage
        .from(bucketName)
        .list(selectedChurch.id, {
          limit: 1,
        });

      if (error) {
        return {
          name: bucketName,
          type: 'storage',
          status: 'error',
          message: error.message,
        };
      }

      return {
        name: bucketName,
        type: 'storage',
        status: 'ok',
        message: 'Bucket reachable',
      };
    } catch (error) {
      return {
        name: bucketName,
        type: 'storage',
        status: 'error',
        message: error?.message || 'Storage check failed',
      };
    }
  }

  async function runChecks() {
    if (!selectedChurch?.id) {
      setErrorMessage('No church workspace selected.');
      setLoading(false);
      return;
    }

    setRunning(true);
    setErrorMessage('');
    setSuccessMessage('');

    const tableData = await Promise.all(tableChecks.map(checkTable));
    const viewData = await Promise.all(viewChecks.map(checkView));

    const rpcData = await Promise.all([
      checkRpc('get_youth_dashboard_stats', () =>
        supabase.rpc('get_youth_dashboard_stats', {
          p_church_id: selectedChurch.id,
        })
      ),
      checkRpc('get_monthly_youth_report', () =>
        supabase.rpc('get_monthly_youth_report', {
          p_church_id: selectedChurch.id,
          p_month: new Date().toISOString().slice(0, 7) + '-01',
        })
      ),
      checkRpc('get_portal_activity_stats', () =>
        supabase.rpc('get_portal_activity_stats', {
          p_church_id: selectedChurch.id,
        })
      ),
    ]);

    const storageData = await Promise.all(storageChecks.map(checkStorageBucket));

    setTableResults(tableData);
    setViewResults(viewData);
    setRpcResults(rpcData);
    setStorageResults(storageData);

    setRunning(false);
    setLoading(false);
    setSuccessMessage('System check completed.');
  }

  useEffect(() => {
    runChecks();
  }, [selectedChurch?.id]);

  const summary = useMemo(() => {
    const all = [
      ...tableResults,
      ...viewResults,
      ...rpcResults,
      ...storageResults,
    ];

    const total = all.length;
    const ok = all.filter((item) => item.status === 'ok').length;
    const warnings = all.filter((item) => item.status === 'warning').length;
    const errors = all.filter((item) => item.status === 'error').length;

    const readinessDone = readinessItems.filter(
      (item) => item.status === 'done'
    ).length;

    return {
      total,
      ok,
      warnings,
      errors,
      readinessDone,
      readinessTotal: readinessItems.length,
    };
  }, [tableResults, viewResults, rpcResults, storageResults]);

  function ResultList({ title, icon: Icon, items }) {
    return (
      <div className="system-check-panel">
        <div className="system-check-panel-header">
          <div>
            <p className="eyebrow">{title}</p>
            <h2>{items.length} checks</h2>
          </div>

          <Icon size={24} />
        </div>

        <div className="system-result-list">
          {items.map((item) => (
            <article
              className={`system-result-card system-result-${getStatusTone(item.status)}`}
              key={`${item.type}-${item.name}`}
            >
              <div className="system-result-icon">
                <StatusIcon status={item.status} />
              </div>

              <div>
                <strong>{item.name}</strong>
                <span>{item.message}</span>
                {typeof item.count === 'number' && (
                  <small>{item.count} visible records</small>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  if (loading) {
    return <LoadingScreen message="Running system check..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">System Check</p>
          <h1>V1 readiness center</h1>
          <p className="muted">
            Check database tables, views, functions, storage buckets, and final
            readiness before testing and deployment.
          </p>
        </div>

        <div className="page-actions">
          <button
            className="primary-button small"
            onClick={runChecks}
            disabled={running}
          >
            <RefreshCcw size={17} />
            {running ? 'Checking...' : 'Run Check'}
          </button>
        </div>
      </div>

      {!canRunSystemCheck && (
        <div className="notice-box">
          You can view this page, but final system checks should be run by Youth
          Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="system-hero">
        <div>
          <p className="eyebrow">Workspace</p>
          <h2>{selectedChurch?.name ?? 'No church selected'}</h2>
          <p>
            Your active roles:{' '}
            <strong>
              {selectedChurchRoles.length
                ? selectedChurchRoles.map(labelFromValue).join(', ')
                : 'No role'}
            </strong>
          </p>
        </div>

        <div className="system-score-card">
          <Sparkles size={32} />
          <span>Readiness</span>
          <strong>
            {summary.readinessDone}/{summary.readinessTotal}
          </strong>
          <p>core V1 items completed</p>
        </div>
      </div>

      <div className="stat-grid">
        <article className="stat-card stat-card-good">
          <p>Passed</p>
          <h3>{summary.ok}</h3>
          <span>Working checks</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Warnings</p>
          <h3>{summary.warnings}</h3>
          <span>Needs attention</span>
        </article>

        <article className="stat-card">
          <p>Total Checks</p>
          <h3>{summary.total}</h3>
          <span>Tables, views, RPC, storage</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Errors</p>
          <h3>{summary.errors}</h3>
          <span>Must fix before deployment</span>
        </article>
      </div>

      <div className="system-readiness-grid">
        <div className="system-check-panel">
          <div className="system-check-panel-header">
            <div>
              <p className="eyebrow">V1 Readiness</p>
              <h2>Feature completion</h2>
            </div>

            <Rocket size={24} />
          </div>

          <div className="readiness-list">
            {readinessItems.map((item) => (
              <article
                className={`readiness-card readiness-${getStatusTone(item.status)}`}
                key={item.title}
              >
                <StatusIcon status={item.status} />

                <div>
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="system-check-panel">
          <div className="system-check-panel-header">
            <div>
              <p className="eyebrow">Deployment</p>
              <h2>Before production</h2>
            </div>

            <ShieldCheck size={24} />
          </div>

          <div className="deployment-list">
            {deploymentItems.map((item, index) => (
              <article className="deployment-card" key={item}>
                <span>{index + 1}</span>
                <strong>{item}</strong>
              </article>
            ))}
          </div>
        </div>
      </div>

      <div className="system-grid">
        <ResultList title="Database Tables" icon={Database} items={tableResults} />
        <ResultList title="Database Views" icon={ServerCog} items={viewResults} />
      </div>

      <div className="system-grid">
        <ResultList title="RPC Functions" icon={Rocket} items={rpcResults} />
        <ResultList title="Storage Buckets" icon={FileArchive} items={storageResults} />
      </div>
    </section>
  );
}