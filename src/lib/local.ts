import { useQuery, useQueryClient } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';

// Small choices that live on this phone: muted friends, tips already seen,
// invitations skipped, the nudge time. Shared through the query cache so
// every screen sees a change at once. Storage can fail; the fallback wins.
export function useStored<T>(key: string, fallback: T) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['local', key],
    staleTime: Infinity,
    queryFn: async (): Promise<T> => {
      try {
        const raw = await AsyncStorage.getItem(key);
        return raw == null ? fallback : (JSON.parse(raw) as T);
      } catch {
        return fallback;
      }
    },
  });
  const set = (v: T) => {
    qc.setQueryData(['local', key], v);
    void AsyncStorage.setItem(key, JSON.stringify(v)).catch(() => {});
  };
  return { value: q.data ?? fallback, ready: q.isFetched, set };
}

/** Friends whose pages stay off your home. Their pages still reach you in People. */
export function useMuted() {
  const s = useStored<string[]>('ul-muted', []);
  return {
    muted: s.value,
    isMuted: (id: string) => s.value.includes(id),
    toggle: (id: string) => s.set(s.value.includes(id) ? s.value.filter((x) => x !== id) : [...s.value, id]),
  };
}

/** A one-time tip: shown until dismissed. */
export function useTip(id: string) {
  const s = useStored<boolean>(`ul-tip-${id}`, false);
  return { show: s.ready && !s.value, dismiss: () => s.set(true) };
}

/** True only while this screen is on top and the app is in the foreground: the honest moment something counts as read. */
export function useOnScreen(): boolean {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return focused && active;
}
