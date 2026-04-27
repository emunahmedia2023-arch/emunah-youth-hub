import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';

const ChurchContext = createContext(null);
const STORAGE_KEY = 'emunah_youth_selected_church_id';

function isSupabaseLockError(error) {
  return String(error?.message || '')
    .toLowerCase()
    .includes('another request stole it');
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runSupabaseRequest(requestFn, retries = 4) {
  let lastResult = null;
  let lastError = null;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const result = await requestFn();
      lastResult = result;

      if (!isSupabaseLockError(result?.error)) {
        return result;
      }

      lastError = result.error;
    } catch (error) {
      lastError = error;

      if (!isSupabaseLockError(error)) {
        throw error;
      }
    }

    if (attempt < retries) {
      await wait(300 * (attempt + 1));
    }
  }

  if (lastResult) return lastResult;
  throw lastError;
}

export function ChurchProvider({ children }) {
  const { user, authLoading } = useAuth();

  const [churches, setChurches] = useState([]);
  const [selectedChurch, setSelectedChurchState] = useState(null);
  const [roles, setRoles] = useState([]);
  const [churchLoading, setChurchLoading] = useState(true);
  const [churchError, setChurchError] = useState('');

  const resetChurchContext = useCallback(() => {
    setChurches([]);
    setSelectedChurchState(null);
    setRoles([]);
    setChurchError('');
    setChurchLoading(false);
  }, []);

  const loadChurchContext = useCallback(async () => {
    if (authLoading) {
      setChurchLoading(true);
      return;
    }

    if (!user?.id) {
      resetChurchContext();
      return;
    }

    setChurchLoading(true);
    setChurchError('');

    try {
      const { data: roleRows, error: roleError } = await runSupabaseRequest(() =>
        supabase
          .from('user_roles')
          .select('id, church_id, profile_id, role, is_active, created_at, created_by')
          .eq('profile_id', user.id)
          .eq('is_active', true)
      );

      if (roleError) {
        throw roleError;
      }

      const activeRoles = roleRows ?? [];
      setRoles(activeRoles);

      const churchIds = Array.from(
        new Set(activeRoles.map((row) => row.church_id).filter(Boolean))
      );

      if (churchIds.length === 0) {
        setChurches([]);
        setSelectedChurchState(null);
        return;
      }

      const { data: churchRows, error: churchErrorResult } = await runSupabaseRequest(() =>
        supabase
          .from('churches')
          .select('id, name, country, city, created_at')
          .in('id', churchIds)
          .order('name', { ascending: true })
      );

      if (churchErrorResult) {
        throw churchErrorResult;
      }

      const availableChurches = churchRows ?? [];
      setChurches(availableChurches);

      const storedChurchId = localStorage.getItem(STORAGE_KEY);
      const nextSelectedChurch =
        availableChurches.find((church) => church.id === storedChurchId) ??
        availableChurches[0] ??
        null;

      setSelectedChurchState(nextSelectedChurch);

      if (nextSelectedChurch?.id) {
        localStorage.setItem(STORAGE_KEY, nextSelectedChurch.id);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (error) {
      console.error('Church context load error:', error);
      setChurchError(error?.message || 'Could not load church workspace.');
      setChurches([]);
      setSelectedChurchState(null);
      setRoles([]);
    } finally {
      setChurchLoading(false);
    }
  }, [authLoading, resetChurchContext, user?.id]);

  useEffect(() => {
    loadChurchContext();
  }, [loadChurchContext]);

  const setSelectedChurch = useCallback((church) => {
    setSelectedChurchState(church ?? null);

    if (church?.id) {
      localStorage.setItem(STORAGE_KEY, church.id);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const selectedChurchRoles = useMemo(() => {
    if (!selectedChurch?.id) return [];

    return roles
      .filter((row) => row.church_id === selectedChurch.id && row.is_active)
      .map((row) => row.role);
  }, [roles, selectedChurch?.id]);

  const allRoles = useMemo(() => {
    return Array.from(new Set(roles.map((row) => row.role).filter(Boolean)));
  }, [roles]);

  const isSuperAdmin =
    allRoles.includes('super_admin') ||
    selectedChurchRoles.includes('super_admin');

  const isYouthAdmin =
    isSuperAdmin || selectedChurchRoles.includes('youth_admin');

  const isCommitteeMember = selectedChurchRoles.includes('committee_member');
  const isLeader = selectedChurchRoles.includes('bible_study_leader');
  const isContentManager = selectedChurchRoles.includes('content_manager');
  const isViewer = selectedChurchRoles.includes('viewer');

  const canManageYouth = isSuperAdmin || isYouthAdmin || isCommitteeMember;
  const canDeleteYouth = isSuperAdmin || isYouthAdmin;

  const value = useMemo(
    () => ({
      churches,
      selectedChurch,
      setSelectedChurch,
      roles,
      selectedChurchRoles,
      allRoles,
      churchLoading,
      churchError,
      isSuperAdmin,
      isYouthAdmin,
      isCommitteeMember,
      isLeader,
      isContentManager,
      isViewer,
      canManageYouth,
      canDeleteYouth,
      reloadChurchContext: loadChurchContext,
    }),
    [
      churches,
      selectedChurch,
      setSelectedChurch,
      roles,
      selectedChurchRoles,
      allRoles,
      churchLoading,
      churchError,
      isSuperAdmin,
      isYouthAdmin,
      isCommitteeMember,
      isLeader,
      isContentManager,
      isViewer,
      canManageYouth,
      canDeleteYouth,
      loadChurchContext,
    ]
  );

  return (
    <ChurchContext.Provider value={value}>
      {children}
    </ChurchContext.Provider>
  );
}

export function useChurch() {
  const context = useContext(ChurchContext);

  if (!context) {
    throw new Error('useChurch must be used inside ChurchProvider');
  }

  return context;
}
