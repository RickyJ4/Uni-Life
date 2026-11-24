import { Platform } from 'react-native';

import { useStored } from '@/lib/local';
import { notificationsApi } from '@/lib/push';

// The daily nudge: one local notification at a time the student picks. It is
// scheduled on the phone, so it works without a push server (Android too).
// Off by default; offered once, after the first page.
export type NudgeTime = { hour: number; minute: number };
const ID = 'ul-nudge';

export function useNudge() {
  // null: never asked. 'off': asked, said no or turned it off.
  return useStored<NudgeTime | 'off' | null>('ul-nudge', null);
}

export const nudgeLabel = (t: NudgeTime) => {
  const h = t.hour % 12 || 12;
  return `${h}${t.minute ? `:${String(t.minute).padStart(2, '0')}` : ''}${t.hour < 12 ? 'am' : 'pm'}`;
};

/** Schedules the nudge (replacing any earlier one). Throws a friendly message. */
export async function scheduleNudge(t: NudgeTime): Promise<void> {
  const N = notificationsApi();
  if (Platform.OS === 'web' || !N) throw new Error('Nudges work in the phone app.');
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync('default', { name: 'Uni Life', importance: N.AndroidImportance.DEFAULT });
  }
  let { status } = await N.getPermissionsAsync();
  if (status !== 'granted') status = (await N.requestPermissionsAsync()).status;
  if (status !== 'granted') throw new Error('Notifications are off for Uni Life in your phone settings.');
  await N.cancelScheduledNotificationAsync(ID).catch(() => {});
  await N.scheduleNotificationAsync({
    identifier: ID,
    content: { title: "Today's prompt is up", body: 'A photo or a line. That makes a page.', data: { link: '/write' } },
    trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour: t.hour, minute: t.minute, channelId: 'default' },
  });
}

export async function cancelNudge(): Promise<void> {
  const N = notificationsApi();
  if (!N) return;
  await N.cancelScheduledNotificationAsync(ID).catch(() => {});
}
