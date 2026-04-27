import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  MapPin,
  RefreshCcw,
  XCircle,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';

function formatDate(value) {
  if (!value) return 'Date not set';

  return new Date(value).toLocaleDateString('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function YouthPortalProgramsPage() {
  const { user } = useAuth();
  const { selectedChurch } = useChurch();

  const [programs, setPrograms] = useState([]);
  const [registrations, setRegistrations] = useState([]);

  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  async function loadPrograms() {
    if (!selectedChurch?.id || !user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const today = new Date().toISOString().slice(0, 10);

    const [programsResult, registrationsResult] = await Promise.all([
      supabase
        .from('v_program_overview')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('status', 'upcoming')
        .gte('program_date', today)
        .order('program_date', { ascending: true }),

      supabase
        .from('portal_program_registrations')
        .select('*')
        .eq('church_id', selectedChurch.id)
        .eq('profile_id', user.id),
    ]);

    if (programsResult.error || registrationsResult.error) {
      setErrorMessage(
        programsResult.error?.message ||
          registrationsResult.error?.message ||
          'Could not load programs.'
      );
      setLoading(false);
      return;
    }

    setPrograms(programsResult.data ?? []);
    setRegistrations(registrationsResult.data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadPrograms();
  }, [selectedChurch?.id, user?.id]);

  const registrationMap = useMemo(() => {
    const map = new Map();

    registrations.forEach((registration) => {
      map.set(registration.program_id, registration);
    });

    return map;
  }, [registrations]);

  async function registerForProgram(program) {
    if (!selectedChurch?.id || !user?.id) return;

    setSavingId(program.id);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase.from('portal_program_registrations').upsert(
      {
        church_id: selectedChurch.id,
        program_id: program.id,
        profile_id: user.id,
        status: 'registered',
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'church_id,program_id,profile_id',
      }
    );

    if (error) {
      setErrorMessage(error.message);
      setSavingId('');
      return;
    }

    setSuccessMessage(`You registered for ${program.title}.`);
    setSavingId('');
    await loadPrograms();
  }

  async function cancelRegistration(program) {
    const registration = registrationMap.get(program.id);

    if (!registration) return;

    setSavingId(program.id);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('portal_program_registrations')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString(),
      })
      .eq('id', registration.id)
      .eq('profile_id', user.id);

    if (error) {
      setErrorMessage(error.message);
      setSavingId('');
      return;
    }

    setSuccessMessage(`Registration cancelled for ${program.title}.`);
    setSavingId('');
    await loadPrograms();
  }

  if (loading) {
    return <LoadingScreen message="Loading programs..." />;
  }

  return (
    <section className="portal-stack">
      <div className="portal-section-header">
        <div>
          <p className="eyebrow">Programs</p>
          <h1 className="portal-page-title">Upcoming youth programs</h1>
          <p className="muted">
            Register for youth gatherings, trainings, Bible study events,
            outreach programs, and retreats.
          </p>
        </div>

        <button className="ghost-button" onClick={loadPrograms}>
          <RefreshCcw size={17} />
          Refresh
        </button>
      </div>

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      {programs.length === 0 ? (
        <div className="portal-empty-card">
          <CalendarDays size={38} />
          <strong>No upcoming programs</strong>
          <p>When leaders publish upcoming programs, they will appear here.</p>
        </div>
      ) : (
        <div className="portal-card-grid">
          {programs.map((program) => {
            const registration = registrationMap.get(program.id);
            const isRegistered = registration?.status === 'registered';

            return (
              <article className="portal-card" key={program.id}>
                {program.poster_url ? (
                  <img
                    className="portal-card-image"
                    src={program.poster_url}
                    alt={program.title}
                  />
                ) : (
                  <div className="portal-resource-icon">
                    <CalendarDays size={38} />
                  </div>
                )}

                <div className="portal-card-body">
                  <span className="portal-tag">{formatDate(program.program_date)}</span>

                  <h3>{program.title}</h3>

                  <p>{program.description || 'Program details will be shared soon.'}</p>

                  <div className="portal-meta-list">
                    <span>
                      <MapPin size={13} />
                      {program.location || 'Location not set'}
                    </span>
                    <span>{program.coming_count ?? 0} coming</span>
                  </div>

                  <div className="portal-action-row">
                    {isRegistered ? (
                      <>
                        <span className="portal-status-pill success">
                          <CheckCircle2 size={15} />
                          Registered
                        </span>

                        <button
                          className="ghost-button danger-text"
                          onClick={() => cancelRegistration(program)}
                          disabled={savingId === program.id}
                        >
                          <XCircle size={16} />
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        className="primary-button small"
                        onClick={() => registerForProgram(program)}
                        disabled={savingId === program.id}
                      >
                        <CheckCircle2 size={16} />
                        {savingId === program.id ? 'Saving...' : 'Register'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}