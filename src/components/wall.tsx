import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';

import { FIRSTS } from '@/lib/content';
import { C, F, INK, type InkName } from '@/lib/theme';

// Every first there is to collect, as flat tiles. Yours in colour, the rest
// at 35% until they happen. Tap one and it's already chosen.
export function Wall({ firsts, ink: dayInk }: { firsts: { catalog_key: string | null; ink: string }[]; ink?: InkName }) {
  const { width } = useWindowDimensions();
  const done = new Map(firsts.filter((f) => f.catalog_key).map((f) => [f.catalog_key!, f]));
  const cols = 3, gap = 10;
  const cell = Math.floor((Math.min(width, 560) - 40 - gap * (cols - 1)) / cols);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {FIRSTS.map((f) => {
        const mine = done.get(f.key);
        const ink = INK[dayInk ?? (mine?.ink as InkName) ?? f.ink] ?? INK.blue;
        return (
          <Pressable key={f.key} accessibilityRole="button" accessibilityLabel={mine ? f.title : `Add ${f.title}`}
            onPress={() => (mine ? undefined : router.push({ pathname: '/first-new', params: { key: f.key } }))}
            style={({ pressed }) => ({
              width: cell, height: cell, borderRadius: 20, padding: 12, justifyContent: 'space-between',
              backgroundColor: mine ? ink.bg : C.sheet, opacity: mine ? 1 : 0.35,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            })}>
            <Text style={{ fontSize: 26 }}>{f.emoji}</Text>
            <Text numberOfLines={2} style={{ fontFamily: F.black, fontSize: 13, lineHeight: 15, letterSpacing: -0.2, color: mine ? ink.fg : C.ink }}>{f.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
