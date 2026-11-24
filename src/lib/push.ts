import { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import type * as NotificationsModule from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

import { rpc } from '@/lib/supabase';

// Pushes on phones. Everything also lands in the in-app inbox, which works
// everywhere (web and Expo Go included), so a phone without push misses nothing.

const TOKEN_KEY = 'unilife.push-token';
const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

// expo-notifications is only loaded in a real build: Expo Go doesn't ship its
// native module, and importing it there crashes the app at start-up.
let loaded: typeof NotificationsModule | null | undefined;
function notifications(): typeof NotificationsModule | null {
  if (loaded !== undefined) return loaded;
  if (Platform.OS === 'web' || inExpoGo) return (loaded = null);
  try {
    loaded = require('expo-notifications') as typeof NotificationsModule;
    loaded.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
  } catch {
    loaded = null;
  }
  return loaded;
}

/** The notifications module, or null on web, in Expo Go, or in a build without it. */
export const notificationsApi = notifications;

const projectId = (): string | undefined =>
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;

/** Why push can't work here, or null if it can. */
export function pushBlocker(): string | null {
  if (Platform.OS === 'web') return 'Phone app only.';
  if (inExpoGo) return 'Not in Expo Go. Your inbox has everything.';
  if (!Device.isDevice) return 'Needs a real phone.';
  if (!projectId()) return 'Needs an Expo project (npx eas init).';
  if (!notifications()) return 'Push isn\'t available in this build.';
  return null;
}

export async function pushPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  const N = notifications();
  if (!N) return 'denied';
  return (await N.getPermissionsAsync()).status;
}

/** Asks (if needed), gets the Expo push token and saves it. Throws a friendly message. */
export async function turnOnPush(ask = true): Promise<void> {
  const blocked = pushBlocker();
  const N = notifications();
  if (blocked || !N) throw new Error(blocked ?? 'Push isn\'t available here.');
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync('default', { name: 'Uni Life', importance: N.AndroidImportance.DEFAULT });
  }
  let { status } = await N.getPermissionsAsync();
  if (status !== 'granted' && ask) status = (await N.requestPermissionsAsync()).status;
  if (status !== 'granted') throw new Error('Notifications are off for Uni Life in your phone settings.');
  const { data: token } = await N.getExpoPushTokenAsync({ projectId: projectId() });
  await rpc('ul_save_push_token', { p_token: token, p_platform: Platform.OS });
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

/** Called before signing out, so the phone stops getting this student's pushes. */
export async function turnOffPush(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
  if (!token) return;
  await rpc('ul_drop_push_token', { p_token: token }).catch(() => {});
  await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
}

/** Signed in: refresh the token quietly if push is already allowed, and open the right page when a push is tapped. */
export function usePush(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn || pushBlocker()) return;
    const N = notifications();
    if (!N) return;
    void turnOnPush(false).catch(() => {});
    const open = (r: NotificationsModule.NotificationResponse | null) => {
      const link = r?.notification.request.content.data?.link;
      if (typeof link === 'string' && link.startsWith('/')) router.push(link as never);
    };
    void N.getLastNotificationResponseAsync().then(open).catch(() => {});
    const sub = N.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [signedIn]);
}
