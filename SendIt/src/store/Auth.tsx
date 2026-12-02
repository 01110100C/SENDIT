// Who is logged in. Wraps the app so every screen can read the Supabase session.
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/services/supabase';

type Auth = {
  session: Session | null;
  /** False until the saved login (if any) has been read from storage. */
  ready: boolean;
};

const AuthContext = createContext<Auth>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<Auth>({ session: null, ready: false });

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data }) => setAuth({ session: data.session, ready: true }))
      .catch(() => setAuth({ session: null, ready: true }));

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuth({ session, ready: true });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
export const USERNAME_RULES = '3 to 24 characters: lowercase letters, numbers and _';

/** Turns Supabase errors into messages worth showing a climber. */
export function friendlyError(error: { message?: string; code?: string } | null | undefined): string {
  const message = error?.message ?? '';
  if (error?.code === '23505' || /duplicate key|already exists/i.test(message)) {
    return 'That username is taken. Try another.';
  }
  if (/invalid login credentials/i.test(message)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(message)) return 'Confirm your email first. Check your inbox.';
  if (/user already registered/i.test(message)) return 'An account with that email already exists. Sign in instead.';
  if (/database error saving new user/i.test(message)) return 'That username is taken. Try another.';
  if (/network|fetch/i.test(message)) return "Couldn't reach the server. Check your connection.";
  return message || 'Something went wrong. Try again.';
}
