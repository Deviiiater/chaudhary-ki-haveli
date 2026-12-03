import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '@/integrations/supabase/client';
import type { Profile, UserRole } from '@/types/domain';
import { createDemoStore } from '@/services/demoSeed';

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  isDemoMode: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  enterDemoMode: (role?: UserRole) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_SESSION_KEY = 'chv_demo_user_role';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const loadSupabaseProfile = useCallback(async (userId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data) return null;
    if (!data.is_active) {
      await supabase.auth.signOut();
      throw new Error('Your staff account is currently disabled. Contact Super Admin.');
    }
    return data as Profile;
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      if (!isSupabaseConfigured || !supabase) {
        const savedRole = localStorage.getItem(DEMO_SESSION_KEY) as UserRole | null;
        if (savedRole && active) {
          const demoProfiles = createDemoStore().profiles;
          const match = demoProfiles.find((p) => p.role === savedRole) || demoProfiles[0];
          setUser(match);
          setIsDemoMode(true);
        }
        if (active) setLoading(false);
        return;
      }

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user && active) {
          const profile = await loadSupabaseProfile(session.user.id);
          if (active) setUser(profile);
        }
      } catch (err) {
        console.error('Auth init failed:', err);
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    init();

    if (isSupabaseConfigured && supabase) {
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!active) return;
        if (!session?.user) {
          setUser(null);
          return;
        }
        try {
          const profile = await loadSupabaseProfile(session.user.id);
          if (active) setUser(profile);
        } catch {
          if (active) setUser(null);
        }
      });

      return () => {
        active = false;
        subscription.unsubscribe();
      };
    }

    return () => {
      active = false;
    };
  }, [loadSupabaseProfile]);

  const signIn = async (email: string, password: string) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY or use Demo Sandbox.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error('Authentication failed');

    const profile = await loadSupabaseProfile(data.user.id);
    if (!profile) {
      await supabase.auth.signOut();
      throw new Error('Staff profile not found. Ask Super Admin to provision your profile.');
    }
    setUser(profile);
    setIsDemoMode(false);
    // Record login audit asynchronously
    void supabase.rpc('record_login_audit');
  };

  const sendPasswordReset = async (email: string) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Password reset requires a live Supabase connection.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login?mode=reset`,
    });
    if (error) throw error;
  };

  const enterDemoMode = (role: UserRole = 'super_admin') => {
    const demoProfiles = createDemoStore().profiles;
    const match = demoProfiles.find((p) => p.role === role) || demoProfiles[0];
    localStorage.setItem(DEMO_SESSION_KEY, match.role);
    setUser(match);
    setIsDemoMode(true);
  };

  const signOut = async () => {
    if (isDemoMode) {
      localStorage.removeItem(DEMO_SESSION_KEY);
      setIsDemoMode(false);
      setUser(null);
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, isDemoMode, signIn, sendPasswordReset, enterDemoMode, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
