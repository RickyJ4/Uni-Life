import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase, isConfigured, must } from '@/lib/supabase';
import { turnOffPush } from '@/lib/push';

export interface Profile {
  id: string;
  first_name: string;
  university_id: string;
  year_of_study: number;
  is_adult: boolean;
  gender: string;
  cover_color: string;
  book_title: string | null;
  off_card: string | null;
  program: string | null;
  grad_year: number | null;
  /** Soccer, music, fashion, gaming, film, in the order picked. */
  interests: string[];
  created_at: string;
  universities: { name: string; short_name: string; city: string; country: string; timezone: string } | null;
}

interface AuthState {
  ready: boolean;
  session: Session | null;
}

const Ctx = createContext<AuthState>({ ready: false, session: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ ready: !isConfigured, session: null });
  const qc = useQueryClient();

  useEffect(() => {
    if (!isConfigured) return;
    let who: string | null | undefined;
    const seen = (session: Session | null) => {
      const next = session?.user.id ?? null;
      // Only a different person (or signing out) drops the cache. Clearing on
      // every session event strands queries that are already in flight.
      if (who !== undefined && who !== next) qc.clear();
      who = next;
      setState({ ready: true, session });
    };
    void supabase.auth.getSession().then(({ data }) => seen(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => seen(session));
    return () => data.subscription.unsubscribe();
  }, [qc]);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
export const useUserId = (): string | null => useContext(Ctx).session?.user.id ?? null;

export const PROFILE_KEY = ['profile'] as const;

/** Set while onboarding plays its book-opening moment, so the gate doesn't cut it short. */
export const gateHold = { current: false };

export function useProfile() {
  const uid = useUserId();
  return useQuery({
    queryKey: [...PROFILE_KEY, uid],
    enabled: !!uid,
    queryFn: async (): Promise<Profile | null> => {
      const rows = await must<Profile[]>(
        supabase.from('profiles').select('*, universities(name, short_name, city, country, timezone)').eq('id', uid!).limit(1),
      );
      return rows[0] ?? null;
    },
  });
}

export const signOut = async () => {
  await turnOffPush();
  return supabase.auth.signOut();
};
