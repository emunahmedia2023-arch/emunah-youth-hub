import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { supabase } from '../../lib/supabaseClient';

const AuthContext = createContext(null);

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

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const loadProfile = useCallback(async (userId) => {
    if (!userId) {
      setProfile(null);
      return;
    }

    const { data, error } = await runSupabaseRequest(() =>
      supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()
    );

    if (error) {
      console.error('Profile load error:', error.message);
      setProfile(null);
      return;
    }

    setProfile(data ?? null);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initAuth() {
      setAuthLoading(true);
      setAuthError('');

      try {
        const { data, error } = await runSupabaseRequest(() =>
          supabase.auth.getSession()
        );

        if (!isMounted) return;

        if (error) {
          throw error;
        }

        const currentSession = data?.session ?? null;
        const currentUser = currentSession?.user ?? null;

        setSession(currentSession);
        setUser(currentUser);
      } catch (error) {
        console.error('Session error:', error);
        if (isMounted) {
          setAuthError(error?.message || 'Could not check your account.');
          setSession(null);
          setUser(null);
          setProfile(null);
        }
      } finally {
        if (isMounted) {
          setAuthLoading(false);
        }
      }
    }

    initAuth();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        const newUser = newSession?.user ?? null;

        setSession(newSession);
        setUser(newUser);
        setAuthLoading(false);

        if (!newUser) {
          setProfile(null);
        }
      }
    );

    return () => {
      isMounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setProfile(null);
      return;
    }

    let isCurrent = true;

    async function load() {
      try {
        await loadProfile(user.id);
      } catch (error) {
        if (isCurrent) {
          console.error('Profile effect error:', error);
        }
      }
    }

    load();

    return () => {
      isCurrent = false;
    };
  }, [loadProfile, user?.id]);

  async function signIn(email, password) {
    setAuthError('');
    return supabase.auth.signInWithPassword({
      email,
      password,
    });
  }

  async function signOut() {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
  }

  const value = useMemo(
    () => ({
      session,
      user,
      profile,
      authLoading,
      authError,
      signIn,
      signOut,
      reloadProfile: () => loadProfile(user?.id),
    }),
    [session, user, profile, authLoading, authError, loadProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }

  return context;
}
