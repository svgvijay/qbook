import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isSupabaseConfigured, supabase } from './supabase';

interface Auth {
  ready: boolean;
  session: Session | null;
  userId: string | null;
  email: string | null;
  displayName: string;
  sendCode(email: string): Promise<string | null>;
  verifyCode(email: string, code: string): Promise<string | null>;
  setDisplayName(name: string): Promise<string | null>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<Auth | null>(null);

/** Email + 6-digit code login. Every function returns an error message, or null on success. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .finally(() => setReady(true));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<Auth>(
    () => ({
      ready,
      session,
      userId: session?.user.id ?? null,
      email: session?.user.email ?? null,
      displayName: ((session?.user.user_metadata?.name as string | undefined) ?? '').trim(),
      sendCode: async (email) => {
        const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
        return error?.message ?? null;
      },
      verifyCode: async (email, code) => {
        const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
        return error?.message ?? null;
      },
      setDisplayName: async (name) => {
        const { data, error } = await supabase.auth.updateUser({ data: { name: name.trim() } });
        if (error) return error.message;
        // updateUser fires USER_UPDATED, but set it right away so the UI moves on immediately.
        if (data.user && session) setSession({ ...session, user: data.user });
        return null;
      },
      signOut: async () => {
        await supabase.auth.signOut();
      },
    }),
    [ready, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(AuthContext);
  if (!a) throw new Error('useAuth must be used inside AuthProvider');
  return a;
}
