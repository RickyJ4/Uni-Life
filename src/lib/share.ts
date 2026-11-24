import type { ComponentRef, RefObject } from 'react';
import { Platform, Share, type View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';

import { notify } from '@/components/ui';

// Shares a rendered card as a picture from the phone app. On the web, or in a
// build without the capture module, the words go out instead.
export async function shareCard(ref: RefObject<ComponentRef<typeof View> | null>, words: string, title: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(words);
      notify('Copied', 'Paste it anywhere. The picture shares from the phone app.');
      return;
    }
    if (!(await Sharing.isAvailableAsync())) throw new Error('no image sharing here');
    // Loaded on tap, so a build without the native module still runs and shares the words.
    const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
    const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
  } catch {
    await Share.share({ message: words }).catch(() => {});
  }
}
