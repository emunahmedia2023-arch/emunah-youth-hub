import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Download,
  FileText,
  HeartHandshake,
  Library,
  ListChecks,
  RefreshCcw,
  Users,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

const currentMonth = new Date().toISOString().slice(0, 7) + '-01';

function safeNumber(value) {
  return Number(value ?? 0);
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json',
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const { selectedChurch } = useChurch();

  const [month, setMonth] = useState(currentMonth);

  const [dashboardStats, setDashboardStats] = useState(null);
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [attendanceSummary, setAttendanceSummary] = useState([]);
  const [followUpSummary, setFollowUpSummary] = useState([]);
  const [programSummary, setProgramSummary] = useState([]);
  const [librarySummary, setLibrarySummary] = useState([]);
  const [discipleshipSummary, setDiscipleshipSummary] = useState([]);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const monthStart = month;
  const monthEnd = useMemo(() => {
    const date = new Date(month);
    date.setMonth(date.getMonth() + 1);
    date.setDate(0);
    return date.toISOString().slice(0, 10);
  }, [month]);

  async function loadReports() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const [
      dashboardResult,
      monthlyResult,
      attendanceResult,
      followUpResult,
      programResult,
      libraryResult,
      discipleshipResult,
    ] = await Promise.all([
      supabase.rpc('get_youth_dashboard_stats', {
        p_church_id: selectedChurch.id,
      }),
      supabase.rpc('get_monthly_youth_report', {
        p_church_id: selectedChurch.id,
        p_month: month,
      }),
      supabase.rpc('get_bible_study_attendance_summary', {
        p_church_id: selectedChurch.id,
        p_start_date: monthStart,
        p_end_date: monthEnd,
      }),
      supabase.rpc('get_follow_up_summary', {
        p_church_id: selectedChurch.id,
      }),
      supabase.rpc('get_program_summary', {
        p_church_id: selectedChurch.id,
        p_start_date: monthStart,
        p_end_date: monthEnd,
      }),
      supabase.rpc('get_library_engagement_summary', {
        p_church_id: selectedChurch.id,
      }),
      supabase.rpc('get_discipleship_summary', {
        p_church_id: selectedChurch.id,
      }),
    ]);

    const firstError =
      dashboardResult.error ||
      monthlyResult.error ||
      attendanceResult.error ||
      followUpResult.error ||
      programResult.error ||
      libraryResult.error ||
      discipleshipResult.error;

    if (firstError) {
      setErrorMessage(firstError.message);
      setLoading(false);
      return;
    }

    setDashboardStats(dashboardResult.data);
    setMonthlyReport(monthlyResult.data);
    setAttendanceSummary(attendanceResult.data ?? []);
    setFollowUpSummary(followUpResult.data ?? []);
    setProgramSummary(programResult.data ?? []);
    setLibrarySummary(libraryResult.data ?? []);
    setDiscipleshipSummary(discipleshipResult.data ?? []);

    setLoading(false);
  }

  useEffect(() => {
    loadReports();
  }, [selectedChurch?.id, month]);

  const reportBundle = useMemo(
    () => ({
      church: selectedChurch,
      month,
      dashboardStats,
      monthlyReport,
      attendanceSummary,
      followUpSummary,
      programSummary,
      librarySummary,
      discipleshipSummary,
      generatedAt: new Date().toISOString(),
    }),
    [
      selectedChurch,
      month,
      dashboardStats,
      monthlyReport,
      attendanceSummary,
      followUpSummary,
      programSummary,
      librarySummary,
      discipleshipSummary,
    ]
  );

  const topStats = useMemo(() => {
    const youth = dashboardStats?.youth ?? {};
    const care = dashboardStats?.care ?? {};
    const bibleStudy = dashboardStats?.bible_study ?? {};
    const programs = dashboardStats?.programs ?? {};
    const library = dashboardStats?.library ?? {};
    const serving = dashboardStats?.serving ?? {};

    return {
      totalYouth: safeNumber(youth.total),
      activeYouth: safeNumber(youth.active),
      openFollowUps: safeNumber(care.open_follow_ups),
      prayerRequests: safeNumber(care.open_prayer_requests),
      bibleStudyGroups: safeNumber(bibleStudy.active_groups),
      upcomingPrograms: safeNumber(programs.upcoming),
      libraryItems: safeNumber(library.published_items),
      servingYouth: safeNumber(serving.active_serving_youth),
    };
  }, [dashboardStats]);

  if (loading) {
    return <LoadingScreen message="Loading reports..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">Reports</p>
          <h1>Monthly ministry reports</h1>
          <p className="muted">
            Review youth involvement, Bible study attendance, programs, care,
            library engagement, and discipleship growth.
          </p>
        </div>

        <div className="page-actions">
          <input
            className="month-input"
            type="month"
            value={month.slice(0, 7)}
            onChange={(event) => setMonth(`${event.target.value}-01`)}
          />

          <button className="ghost-button" onClick={loadReports}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          <button
            className="primary-button small"
            onClick={() =>
              downloadJson(`emunah-youth-report-${month.slice(0, 7)}.json`, reportBundle)
            }
          >
            <Download size={17} />
            Export JSON
          </button>
        </div>
      </div>

      {errorMessage && <div className="error-box">{errorMessage}</div>}

      <div className="report-hero">
        <div>
          <p className="eyebrow">Report Period</p>
          <h2>
            {monthStart} to {monthEnd}
          </h2>
          <p>
            This report is generated from the live Supabase data for the selected
            church workspace.
          </p>
        </div>

        <BarChart3 />
      </div>

      <div className="stat-grid">
        <article className="stat-card">
          <p>Total Youth</p>
          <h3>{topStats.totalYouth}</h3>
          <span>Registered youth</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Active Youth</p>
          <h3>{topStats.activeYouth}</h3>
          <span>Currently active</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Open Follow-Ups</p>
          <h3>{topStats.openFollowUps}</h3>
          <span>Care cases</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Prayer Requests</p>
          <h3>{topStats.prayerRequests}</h3>
          <span>Open prayer needs</span>
        </article>
      </div>

      <div className="report-grid">
        <div className="panel report-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Monthly Summary</p>
              <h2>Core movement</h2>
            </div>
            <FileText size={22} />
          </div>

          <div className="report-metric-list">
            <div>
              <span>New visitors</span>
              <strong>{monthlyReport?.youth_summary?.new_visitors ?? 0}</strong>
            </div>
            <div>
              <span>Bible study sessions</span>
              <strong>{monthlyReport?.bible_study_summary?.sessions ?? 0}</strong>
            </div>
            <div>
              <span>Programs completed</span>
              <strong>{monthlyReport?.program_summary?.programs_completed ?? 0}</strong>
            </div>
            <div>
              <span>Follow-ups created</span>
              <strong>{monthlyReport?.care_summary?.follow_up_cases_created ?? 0}</strong>
            </div>
            <div>
              <span>Prayer requests created</span>
              <strong>{monthlyReport?.care_summary?.prayer_requests_created ?? 0}</strong>
            </div>
            <div>
              <span>Resources uploaded</span>
              <strong>{monthlyReport?.library_summary?.resources_uploaded ?? 0}</strong>
            </div>
          </div>
        </div>

        <div className="panel report-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Dashboard Snapshot</p>
              <h2>Current ministry pulse</h2>
            </div>
            <Users size={22} />
          </div>

          <div className="report-metric-list">
            <div>
              <span>Bible study groups</span>
              <strong>{topStats.bibleStudyGroups}</strong>
            </div>
            <div>
              <span>Upcoming programs</span>
              <strong>{topStats.upcomingPrograms}</strong>
            </div>
            <div>
              <span>Published library items</span>
              <strong>{topStats.libraryItems}</strong>
            </div>
            <div>
              <span>Serving youth</span>
              <strong>{topStats.servingYouth}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="report-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Bible Study</p>
              <h2>Attendance by group</h2>
            </div>
            <BookOpen size={22} />
          </div>

          {attendanceSummary.length === 0 ? (
            <p className="empty-text">No Bible study attendance data for this month.</p>
          ) : (
            <div className="mini-table-wrap">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Group</th>
                    <th>Sessions</th>
                    <th>Present</th>
                    <th>Absent</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceSummary.map((row) => (
                    <tr key={row.group_id}>
                      <td>{row.group_name}</td>
                      <td>{row.total_sessions}</td>
                      <td>{row.present_count}</td>
                      <td>{row.absent_count}</td>
                      <td>{row.attendance_rate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Programs</p>
              <h2>Program summary</h2>
            </div>
            <CalendarDays size={22} />
          </div>

          {programSummary.length === 0 ? (
            <p className="empty-text">No program data for this month.</p>
          ) : (
            <div className="mini-table-wrap">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Program</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Coming</th>
                    <th>Attended</th>
                  </tr>
                </thead>
                <tbody>
                  {programSummary.map((row) => (
                    <tr key={row.program_id}>
                      <td>{row.title}</td>
                      <td>{row.program_date}</td>
                      <td>{row.status}</td>
                      <td>{row.coming_count}</td>
                      <td>{row.attended_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="report-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Care</p>
              <h2>Follow-up summary</h2>
            </div>
            <HeartHandshake size={22} />
          </div>

          {followUpSummary.length === 0 ? (
            <p className="empty-text">No follow-up data yet.</p>
          ) : (
            <div className="report-chip-list">
              {followUpSummary.map((row) => (
                <div className="report-chip" key={`${row.priority}-${row.status}`}>
                  <span>{row.priority}</span>
                  <strong>{row.total}</strong>
                  <small>{row.status}</small>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Library</p>
              <h2>Top engagement</h2>
            </div>
            <Library size={22} />
          </div>

          {librarySummary.length === 0 ? (
            <p className="empty-text">No library engagement yet.</p>
          ) : (
            <div className="mini-table-wrap">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Resource</th>
                    <th>Type</th>
                    <th>Completed</th>
                    <th>Bookmarks</th>
                  </tr>
                </thead>
                <tbody>
                  {librarySummary.slice(0, 8).map((row) => (
                    <tr key={row.library_item_id}>
                      <td>{row.title}</td>
                      <td>{row.resource_type}</td>
                      <td>{row.completed_count}</td>
                      <td>{row.bookmark_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Discipleship</p>
            <h2>Progress by level</h2>
          </div>
          <ListChecks size={22} />
        </div>

        {discipleshipSummary.length === 0 ? (
          <p className="empty-text">No discipleship progress data yet.</p>
        ) : (
          <div className="mini-table-wrap">
            <table className="mini-table">
              <thead>
                <tr>
                  <th>Level</th>
                  <th>Total Steps</th>
                  <th>Completed</th>
                  <th>In Progress</th>
                  <th>Needs Review</th>
                </tr>
              </thead>
              <tbody>
                {discipleshipSummary.map((row) => (
                  <tr key={row.level_id}>
                    <td>{row.level_name}</td>
                    <td>{row.total_steps}</td>
                    <td>{row.completed_records}</td>
                    <td>{row.in_progress_records}</td>
                    <td>{row.needs_review_records}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}