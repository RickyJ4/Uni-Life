import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

/** False until .env.local holds the project's URL and anon key. */
export const isConfigured = /^https?:\/\//.test(url) && key.length > 20 && !url.includes('YOUR-PROJECT');

export const supabase = createClient(isConfigured ? url : 'http://localhost:54321', isConfigured ? key : 'missing-key', {
  auth: {
    // On web, supabase-js uses localStorage by itself.
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/** Call a ul_* function and surface the database's own message on failure. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args ?? {});
  if (error) throw new Error(error.message || 'Something went wrong');
  return data as T;
}

/** Run a table query and throw its error. */
export async function must<T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as T;
}
