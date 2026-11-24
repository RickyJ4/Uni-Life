import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useProfile } from '@/lib/auth';
import { haptic } from '@/lib/haptic';
import { SCENES, isScene } from '@/lib/scenes';
import { C, F, R, SOFT, T } from '@/lib/theme';
import { Hand, Row } from '@/components/ui';

// How it works: three pages, replayable from the You page. New students
// learn in place instead (tips), so nobody has to sit through this first.
// Apple-style: one picture, one title, a few plain rows, Continue.
type Icon = keyof typeof Feather.glyphMap;
interface Feature { icon: Icon; title: string; body: string }
interface Page { key: string; accent: string; title: string; sub: string; art: ReactNode; features: Feature[] }

const native = Platform.OS !== 'web';

export default function Tutorial() {
  const p = useProfile().data;
  const [w, setW] = useState(0);
  const [i, setI] = useState(0);
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);

  const name = p?.first_name ?? '';
  const interests = (p?.interests ?? []).filter(isScene);
  const and = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
  const intoLine = and(interests.map((x) => SCENES[x].name.toLowerCase()));

  const pages: Page[] = [
    {
      key: 'book', accent: C.blue,
      title: 'Your book',
      sub: `${name ? `Hi ${name}. ` : ''}Your university years, a page at a time.`,
      art: <BookArt color={p?.cover_color ?? '#1D2A3A'} title={p?.book_title || `${(name || 'your').toLowerCase()}${name ? "'s" : ''} book`} />,
      features: [
        { icon: 'camera', title: "Today's prompt", body: 'Everyone gets the same one. Answer with a photo, a line or both.' },
        { icon: 'send', title: 'Show a friend', body: 'Pages are private until you pick who sees one. They can leave you a note.' },
        { icon: 'bookmark', title: 'No streaks', body: 'Miss a day and nothing breaks. The book just waits.' },
      ],
    },
    {
      key: 'campus', accent: '#12A87B',
      title: 'Campus and people',
      sub: "What's happening at your university, and who you share it with.",
      art: <CampusArt />,
      features: [
        { icon: 'zap', title: 'The Drop', body: 'One question for your whole campus. Answer it to read the wall.' },
        { icon: 'grid', title: 'Your lineup', body: `Your classes on one card${intoLine ? `, styled for ${intoLine}` : ''}. Post it anywhere.` },
        { icon: 'user-plus', title: 'Friends by code', body: 'Swap codes in person. Nobody can search for you.' },
        { icon: 'globe', title: 'A pen pal', body: 'A notebook with a student at another university. 18+, in People.' },
      ],
    },
    {
      key: 'safety', accent: C.ink,
      title: "You're in control",
      sub: 'Safety rules run on our servers, not only in the app.',
      art: <Squircle icon="shield" bg={C.mint} />,
      features: [
        { icon: 'eye-off', title: 'Private first', body: 'Friends see your name and university. Pages go only to who you pick.' },
        { icon: 'flag', title: 'Report', body: 'Every line and note has a Report button. A reviewer checks it.' },
        { icon: 'slash', title: 'Block anyone', body: "From their friend page. Their notes and pages disappear." },
        { icon: 'life-buoy', title: 'Talk to someone', body: 'Support contacts are always on your You page.' },
      ],
    },
  ];
  const n = pages.length;
  const last = i === n - 1;

  const go = (k: number) => {
    const to = Math.max(0, Math.min(n - 1, k));
    ref.current?.scrollTo({ x: to * w, animated: true });
    setI(to);
    void haptic('light');
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <View style={{ flex: 1, backgroundColor: C.sheet }}>
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1 }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: 16, height: 48 }}>
          {i > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => go(i - 1)} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, padding: 8 }}>
              <Feather name="chevron-left" size={22} color={C.blue} />
              <Text style={{ fontFamily: F.semi, fontSize: 17, color: C.blue }}>Back</Text>
            </Pressable>
          ) : <View />}
          {!last ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Skip the tour" onPress={leave} style={{ padding: 8 }}>
              <Text style={{ fontFamily: F.semi, fontSize: 17, color: C.blue }}>Skip</Text>
            </Pressable>
          ) : null}
        </Row>

        <View style={{ flex: 1 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {w ? (
            <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
              onScroll={(e) => { const k = Math.round(e.nativeEvent.contentOffset.x / w); if (k !== i && k >= 0 && k < n) setI(k); }}>
              {pages.map((pg, k) => (
                <View key={pg.key} style={{ width: w }}>
                  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 28, paddingTop: 4, paddingBottom: 24 }}>
                    <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', gap: 22 }}>
                      <View style={{ minHeight: 200, alignItems: 'center', justifyContent: 'center' }}>
                        {Math.abs(k - i) <= 1 ? pg.art : null}
                      </View>
                      <View style={{ gap: 8 }}>
                        <Text style={st.title}>{pg.title}</Text>
                        <Text style={st.sub}>{pg.sub}</Text>
                      </View>
                      <View style={{ gap: 18, marginTop: 4 }}>
                        {pg.features.map((f) => (
                          <Row key={f.title} gap={16} style={{ alignItems: 'flex-start' }}>
                            <View style={{ width: 36, alignItems: 'center', paddingTop: 2 }}>
                              <Feather name={f.icon} size={26} color={pg.accent} />
                            </View>
                            <View style={{ flex: 1, gap: 2 }}>
                              <Text style={st.fTitle}>{f.title}</Text>
                              <Text style={st.fBody}>{f.body}</Text>
                            </View>
                          </Row>
                        ))}
                      </View>
                    </View>
                  </ScrollView>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: 12, gap: 14, width: '100%', maxWidth: 528, alignSelf: 'center' }}>
          <Row gap={7} style={{ justifyContent: 'center' }}>
            {pages.map((pg, k) => (
              <View key={pg.key} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: k === i ? C.ink : C.dot }} />
            ))}
          </Row>
          <Pressable accessibilityRole="button" accessibilityLabel={last ? 'Done' : 'Continue'}
            onPress={() => (last ? leave() : go(i + 1))}
            style={({ pressed }) => ({ height: 56, borderRadius: R.tile, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.985 : 1 }] })}>
            <Text style={{ fontFamily: F.black, fontSize: 17, color: C.paper }}>{last ? 'Done' : 'Continue'}</Text>
          </Pressable>
          <View style={{ height: 24, alignItems: 'center', justifyContent: 'center' }}>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const st = {
  title: { fontFamily: F.black, fontSize: 34, lineHeight: 38, letterSpacing: -1.2, color: C.ink, textAlign: 'center' as const },
  sub: { fontFamily: F.medium, fontSize: 17, lineHeight: 23, color: C.muted, textAlign: 'center' as const },
  fTitle: { fontFamily: F.bold, fontSize: 16, lineHeight: 20, color: C.ink },
  fBody: { fontFamily: F.medium, fontSize: 15, lineHeight: 20, color: C.muted },
};

// ── pictures, drawn from the app's own pieces ───────────────────────────────
function BookArt({ color, title }: { color: string; title: string }) {
  return (
    <View style={{ width: 240, height: 200, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: 24, top: 30, width: 18, height: 18, borderRadius: 9, backgroundColor: C.yellow }} />
      <View style={{ position: 'absolute', right: 30, top: 18, width: 12, height: 12, borderRadius: 6, backgroundColor: C.pink }} />
      <View style={{ position: 'absolute', right: 20, bottom: 30, width: 22, height: 22, borderRadius: 11, backgroundColor: C.mint }} />
      <View style={{ width: 136, height: 180, borderRadius: 10, backgroundColor: color, padding: 14, justifyContent: 'space-between', overflow: 'hidden', transform: [{ rotate: '-4deg' }], ...SOFT }}>
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 10, backgroundColor: 'rgba(0,0,0,0.18)' }} />
        <Text style={[T.label, { fontSize: 10, color: 'rgba(255,255,255,0.8)', paddingLeft: 6 }]}>Uni Life</Text>
        <Hand size={26} color="#FFFFFF" style={{ paddingLeft: 6 }}>{title}</Hand>
      </View>
    </View>
  );
}

function CampusArt() {
  return (
    <View style={{ width: 280, height: 210 }}>
      <View style={{ position: 'absolute', right: 0, top: 0, width: 200, borderRadius: 20, backgroundColor: C.mint, padding: 14, gap: 4, transform: [{ rotate: '5deg' }] }}>
        <Text style={[T.label, { fontSize: 10, color: C.ink }]}>Open table · 8pm</Text>
        <Text style={{ fontFamily: F.black, fontSize: 17, color: C.ink }}>Dumplings on Spadina</Text>
        <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.ink }}>3 seats left</Text>
      </View>
      <View style={{ position: 'absolute', left: 0, bottom: 0, width: 240, borderRadius: 22, backgroundColor: C.ink, padding: 18, gap: 8, transform: [{ rotate: '-2deg' }], ...SOFT }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={[T.label, { color: C.yellow }]}>✦ The Drop</Text>
          <Text style={[T.label, { fontSize: 10, color: 'rgba(255,255,255,0.6)' }]}>till midnight</Text>
        </Row>
        <Text style={{ fontFamily: F.black, fontSize: 22, lineHeight: 24, letterSpacing: -0.6, color: C.paper }}>Best seat in the library?</Text>
        <Hand size={20} color={C.paper} style={{ opacity: 0.75 }}>answer to read the wall</Hand>
      </View>
    </View>
  );
}

function Squircle({ icon, bg, fg = C.ink, round }: { icon: Icon; bg: string; fg?: string; round?: boolean }) {
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.spring(pop, { toValue: 1, friction: 6, tension: 80, useNativeDriver: native });
    a.start();
    return () => a.stop();
  }, []);
  return (
    <Animated.View style={{ width: 128, height: 128, borderRadius: round ? 64 : 36, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
      <Feather name={icon} size={60} color={fg} />
    </Animated.View>
  );
}
