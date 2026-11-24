import { Image, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { usePhotoUrl } from '@/lib/photos';
import { C, F, INK, inkOfDay } from '@/lib/theme';
import { Pop } from '@/components/motion';

export interface StripPage { id: string; photo_path?: string | null; uri?: string | null; body?: string | null; prompt?: string | null }

// The book taking shape: your last few pages, oldest to newest, then one open
// slot for today. Pages, never calendar days, so a missed day leaves no gap.
export function BookStrip({ pages, slot, fresh, onOpen, onSlot }: {
  pages: StripPage[]; slot?: boolean; fresh?: string; onOpen?: (id: string) => void; onSlot?: () => void;
}) {
  const shown = pages.slice(0, slot ? 5 : 6).reverse();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {shown.map((p) => {
        const tile = <Thumb p={p} ring={p.id === fresh} />;
        return (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Open the page: ${p.prompt || p.body || 'a page'}`} disabled={!onOpen}
            onPress={() => onOpen?.(p.id)} hitSlop={4} style={{ flex: 1, maxWidth: 64 }}>
            {p.id === fresh ? <Pop float={false}>{tile}</Pop> : tile}
          </Pressable>
        );
      })}
      {slot ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Add today's page" disabled={!onSlot} onPress={onSlot} hitSlop={4} style={{ flex: 1, maxWidth: 64 }}>
          <View style={{ aspectRatio: 0.8, borderRadius: 10, backgroundColor: C.sheet, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="plus" size={20} color={C.ink} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

function Thumb({ p, ring }: { p: StripPage; ring: boolean }) {
  const signed = usePhotoUrl(p.uri ? null : p.photo_path ?? null);
  const src = p.uri ?? signed.data ?? null;
  const ink = INK[inkOfDay()];
  const words = (p.body || p.prompt || '').trim();
  return (
    <View style={{ aspectRatio: 0.8, borderRadius: 10, overflow: 'hidden', backgroundColor: src ? C.grey : ink.bg, borderWidth: ring ? 2.5 : 0, borderColor: C.ink, padding: src ? 0 : 6, justifyContent: 'flex-end' }}>
      {src ? <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : (
        <Text numberOfLines={3} style={{ fontFamily: F.bold, fontSize: 10, lineHeight: 12, color: ink.fg }}>{words || '·'}</Text>
      )}
    </View>
  );
}
