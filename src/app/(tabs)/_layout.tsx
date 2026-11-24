import { Pressable, Text, View } from 'react-native';
import { Tabs, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { useAuth } from '@/lib/auth';
import { C, F } from '@/lib/theme';

// Book, Campus, the dark + in the middle, People, You. Paper, not a dark bar.
// Pen pals live in People; You opens your page and settings.
const TABS: Record<string, { label: string; icon: keyof typeof Feather.glyphMap }> = {
  index: { label: 'Book', icon: 'book' },
  campus: { label: 'Campus', icon: 'map-pin' },
  people: { label: 'People', icon: 'users' },
};

function Dock({ state, navigateToTab }: { state: { index: number; routes: { key: string; name: string }[] }; navigateToTab: (routeKey: string) => void }) {
  const insets = useSafeAreaInsets();
  const items = state.routes.flatMap((r, i) => {
    const t = TABS[r.name];
    if (!t) return [];
    const on = state.index === i;
    return [(
      <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t.label} onPress={() => navigateToTab(r.key)}
        style={{ flex: 1, alignItems: 'center', gap: 5, paddingTop: 10, opacity: on ? 1 : 0.45 }}>
        <Feather name={t.icon} size={24} color={C.ink} />
        <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.ink }}>{t.label}</Text>
      </Pressable>
    )];
  });
  const plus = (
    <Pressable
      key="plus"
      accessibilityRole="button"
      accessibilityLabel="Write today's page"
      onPress={() => router.push('/write')}
      style={({ pressed }) => ({
        width: 56, height: 56, borderRadius: 28, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center',
        marginHorizontal: 6, transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Feather name="plus" size={26} color={C.paper} />
    </Pressable>
  );
  const you = (
    <Pressable key="you" accessibilityRole="button" accessibilityLabel="You" onPress={() => router.push('/me')}
      style={{ flex: 1, alignItems: 'center', gap: 5, paddingTop: 10, opacity: 0.45 }}>
      <Feather name="user" size={24} color={C.ink} />
      <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.ink }}>You</Text>
    </Pressable>
  );
  const row = [...items.slice(0, 2), plus, ...items.slice(2), you];
  return (
    <View style={{ backgroundColor: C.paper, paddingTop: 4, paddingBottom: Math.max(insets.bottom, 10), paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: C.line }}>
      {/* On an iPad the dock stays with the content column instead of stretching edge to edge. */}
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' }}>
        {row}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { session } = useAuth();
  // Signed out: the gate is on its way to sign-in; don't load anyone's book.
  if (!session) return <View style={{ flex: 1, backgroundColor: C.paper }} />;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <Dock state={p.state} navigateToTab={p.navigateToTab} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="campus" />
      <Tabs.Screen name="people" />
    </Tabs>
  );
}
