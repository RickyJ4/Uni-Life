import { Platform } from 'react-native';

import { sound, type SoundName } from '@/lib/sound';

// One haptic per action, never on scroll, never on errors.
//   shutter  a photo taken or a Polaroid ejecting   (rigid)
//   develop  the photo has developed                (the only "success")
//   stamp    a rubber stamp lands                   (heavy)
//   turn     a page turns                           (selection tick)
//   tape     tape down, a note arrives              (light)
//   seal     a letter sealed and postmarked         (medium, then light)
export type HapticKind = 'shutter' | 'develop' | 'stamp' | 'turn' | 'tape' | 'seal' | 'light' | 'success';

const SOUND: Partial<Record<HapticKind, SoundName>> = { shutter: 'shutter', stamp: 'stamp', turn: 'rustle', tape: 'tape', seal: 'envelope' };

export async function haptic(kind: HapticKind = 'success') {
  const s = SOUND[kind];
  if (s) void sound(s);
  if (Platform.OS === 'web') return;
  try {
    const H = require('expo-haptics') as typeof import('expo-haptics');
    switch (kind) {
      case 'shutter': return await H.impactAsync(H.ImpactFeedbackStyle.Rigid);
      case 'stamp': return await H.impactAsync(H.ImpactFeedbackStyle.Heavy);
      case 'turn': return await H.selectionAsync();
      case 'tape':
      case 'light': return await H.impactAsync(H.ImpactFeedbackStyle.Light);
      case 'seal':
        await H.impactAsync(H.ImpactFeedbackStyle.Medium);
        setTimeout(() => { void H.impactAsync(H.ImpactFeedbackStyle.Light).catch(() => {}); }, 90);
        return;
      default: return await H.notificationAsync(H.NotificationFeedbackType.Success);
    }
  } catch {
    // no haptics on this device
  }
}
