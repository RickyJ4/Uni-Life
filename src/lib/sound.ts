import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Five short paper sounds. On by default, quiet, obeys the silent switch and
// never stops someone's music. Off in You > Sounds.
export type SoundName = 'shutter' | 'stamp' | 'rustle' | 'tape' | 'envelope';

const FILES: Record<SoundName, number> = {
  shutter: require('../../assets/sounds/shutter.wav'),
  stamp: require('../../assets/sounds/stamp.wav'),
  rustle: require('../../assets/sounds/rustle.wav'),
  tape: require('../../assets/sounds/tape.wav'),
  envelope: require('../../assets/sounds/envelope.wav'),
};
const KEY = 'ul-sound';

let enabled: boolean | null = null;
let ready = false;
const players: Partial<Record<SoundName, { play(): void; seekTo(s: number): Promise<void>; volume: number }>> = {};

async function isOn(): Promise<boolean> {
  if (enabled === null) {
    try { enabled = (await AsyncStorage.getItem(KEY)) !== 'off'; } catch { enabled = true; }
  }
  return enabled;
}

export async function setSoundOn(on: boolean) {
  enabled = on;
  try { await AsyncStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* fine */ }
}
export const soundOn = isOn;

export async function sound(name: SoundName) {
  if (Platform.OS === 'web' || !(await isOn())) return;
  try {
    const A = require('expo-audio') as typeof import('expo-audio');
    if (!ready) {
      ready = true;
      await A.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => {});
    }
    let p = players[name];
    if (!p) {
      p = A.createAudioPlayer(FILES[name]);
      p.volume = 0.5;
      players[name] = p;
    }
    await p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // no audio here
  }
}
