import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { useTip } from '@/lib/local';
import { C, F, R, T } from '@/lib/theme';

// A one-time tip, shown where the thing it explains is. Gone once dismissed.
export function Tip({ id, children }: { id: string; children: ReactNode }) {
  const tip = useTip(id);
  if (!tip.show) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.sheet, borderRadius: R.tile, paddingVertical: 12, paddingLeft: 14, paddingRight: 6 }}>
      <Feather name="info" size={18} color={C.ink} />
      <Text style={[T.secondary, { flex: 1, color: C.ink }]}>{children}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Got it" onPress={tip.dismiss} hitSlop={8} style={{ paddingHorizontal: 10, paddingVertical: 8 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.blue }}>Got it</Text>
      </Pressable>
    </View>
  );
}
