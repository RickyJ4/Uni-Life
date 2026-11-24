import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { useCapsules, usePages, type Capsule, type JournalPage } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { promptCover } from '@/lib/covers';
import { shortDate, termKey } from '@/lib/dates';
import { usePhotoUrl } from '@/lib/photos';
import { C, F, SOFT, T } from '@/lib/theme';
import { Btn, Fade, Hand, Link, Loading } from '@/components/ui';
import { useFit } from '@/lib/fit';

// "Back where it began": the first thing you see at the start of a term, once.
// Three ink screens: flip who you were to who came back, open the letter you
// sealed, then the capsule opens and offers the recap and the book.
export const RETURN_SEEN_KEY = 'ul-return-seen';

export default function Return() {
  const pages = usePages();
  const caps = useCapsules();
  const profile = useProfile();
  const list = pages.data ?? [];
  const letter = useMemo(() => [...(caps.data ?? [])].filter((c) => c.is_open && c.body).sort((a, b) => Date.parse(b.opens_at) - Date.parse(a.opens_at))[0] ?? null, [caps.data]);
  const steps = useMemo(() => (letter ? (['flip', 'letter', 'capsule'] as const) : (['flip', 'capsule'] as const)), [letter]);
  const [at, setAt] = useState(0);
  const step = steps[Math.min(at, steps.length - 1)];

  const finish = (then: () => void) => {
    void AsyncStorage.setItem(RETURN_SEEN_KEY, termKey()).catch(() => {});
    then();
  };
  const next = () => (at < steps.length - 1 ? setAt(at + 1) : finish(() => router.replace('/')));
  // Back steps back through the story, then leaves it.
  const back = () => (at > 0 ? setAt(at - 1) : router.canGoBack() ? router.back() : router.replace('/'));

  if (pages.isLoading || caps.isLoading) return <View style={s.root}><Loading /></View>;

  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom']}>
      <View style={s.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} hitSlop={8} style={({ pressed }) => [s.back, pressed && { transform: [{ scale: 0.94 }] }]}>
          <Feather name="chevron-left" size={22} color={C.paper} />
        </Pressable>
        {steps.map((k, i) => <View key={k} style={[s.seg, i <= at && s.segOn]} />)}
      </View>
      {step === 'flip' ? <Flip pages={list} onNext={next} onSkip={() => finish(() => router.replace('/'))} /> : null}
      {step === 'letter' && letter ? <LetterStep letter={letter} onNext={next} /> : null}
      {step === 'capsule' ? (
        <CapsuleStep
          pages={list}
          name={profile.data?.first_name ?? 'Your'}
          cover={profile.data?.cover_color ?? C.yellow}
          campus={profile.data?.universities?.short_name ?? ''}
          onShare={() => finish(() => router.push('/wrapped'))}
          onBook={() => finish(() => router.push('/capsules'))}
          onOpen={() => finish(() => router.replace('/'))}
        />
      ) : null}
    </SafeAreaView>
  );
}

// ── 1 · who you were, who came back ──────────────────────────────────────────
function Flip({ pages, onNext, onSkip }: { pages: JournalPage[]; onNext: () => void; onSkip: () => void }) {
  const fit = useFit();
  const withPhoto = pages.filter((p) => p.photo_path);
  const first = withPhoto[withPhoto.length - 1] ?? pages[pages.length - 1] ?? null;
  const latest = withPhoto[0] ?? pages[0] ?? null;
  const flip = useRef(new Animated.Value(0)).current;
  const [flipped, setFlipped] = useState(false);
  const turn = () => {
    Animated.timing(flip, { toValue: flipped ? 0 : 1, duration: 650, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
    setFlipped(!flipped);
  };
  const front = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const back = flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });

  return (
    <View style={s.body}>
      <View style={s.topRow}>
        <Text style={[T.label, s.dim]}>{shortDate(new Date())} · back on campus</Text>
        <Link title="Skip" color={C.yellow} onPress={onSkip} />
      </View>
      <Text style={s.display}>Back where it began</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={flipped ? 'Who came back. Tap to flip back' : 'Who you were. Tap to see who came back'} onPress={turn} style={{ flex: 1, justifyContent: 'center', paddingVertical: 16 }}>
        <View style={{ height: fit.tall(0.55, 320, 430) }}>
          <Animated.View style={[s.face, { transform: [{ perspective: 1200 }, { rotateY: front }] }]}>
            <Face page={first} label="Who you were" fallback="sep · the first page" />
            <View style={s.flipBadge}><Feather name="refresh-cw" size={22} color={C.ink} /></View>
          </Animated.View>
          <Animated.View style={[s.face, { transform: [{ perspective: 1200 }, { rotateY: back }] }]}>
            <Face page={latest} label="Who came back" fallback="the latest page" />
          </Animated.View>
        </View>
      </Pressable>
      {flipped ? (
        <Btn title="Keep going" feather="arrow-right" kind="yellow" onPress={onNext} />
      ) : (
        <Text style={s.hint}>Tap to flip. Who came back?</Text>
      )}
    </View>
  );
}

function Face({ page, label, fallback }: { page: JournalPage | null; label: string; fallback: string }) {
  const signed = usePhotoUrl(page?.photo_path ?? null);
  const src = page?.photo_path ? signed.data : page ? promptCover(page.prompt || 'Free page') : null;
  const line = page ? `${shortDate(page.day)} · ${oneLine(page.body || page.prompt || fallback, 60)}` : fallback;
  return (
    <View style={s.photoCard}>
      {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <Fade />
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 20, gap: 8 }}>
        <Text style={[T.label, { color: C.paper, opacity: 0.85 }]}>{label}</Text>
        <Hand size={28} color={C.paper}>{line}</Hand>
      </View>
    </View>
  );
}

// ── 2 · the letter you sealed ────────────────────────────────────────────────
function LetterStep({ letter, onNext }: { letter: Capsule; onNext: () => void }) {
  const rise = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  const reveal = () => {
    if (open) return;
    setOpen(true);
    Animated.spring(rise, { toValue: 1, friction: 9, tension: 50, useNativeDriver: true }).start();
  };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 12,
    onPanResponderRelease: (_, g) => { if (g.dy < -40) reveal(); },
  })).current;
  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [320, 0] });
  const sealed = shortDate(new Date(letter.created_at));

  return (
    <View style={s.body}>
      <Text style={[T.label, s.dim, { marginTop: 10 }]}>You left yourself something</Text>
      <Text style={s.display}>From you,{'\n'}<Text style={{ color: C.yellow }}>{sealed}.</Text></Text>
      <View style={{ flex: 1, justifyContent: 'flex-end', overflow: 'hidden' }} {...pan.panHandlers}>
        <Animated.View style={[s.sheet, { transform: [{ translateY }] }]}>
          <Text style={[T.label, { color: C.muted }]}>Sealed {sealed} · opened just now</Text>
          <Text style={{ fontFamily: F.black, fontSize: 22, lineHeight: 24, letterSpacing: -0.5, color: C.ink, marginTop: 10 }}>{letter.title}</Text>
          <Hand size={27} style={{ marginTop: 12 }}>{letter.body}</Hand>
        </Animated.View>
      </View>
      {open ? (
        <Btn title="Keep going" feather="arrow-right" kind="yellow" onPress={onNext} style={{ marginTop: 16 }} />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Pull up to read your letter" onPress={reveal} style={s.pill}>
          <Feather name="arrow-up" size={16} color={C.ink} />
          <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>Pull up to read</Text>
        </Pressable>
      )}
    </View>
  );
}

// ── 3 · the capsule opens ────────────────────────────────────────────────────
function CapsuleStep({ pages, name, cover, campus, onShare, onBook, onOpen }: { pages: JournalPage[]; name: string; cover: string; campus: string; onShare: () => void; onBook: () => void; onOpen: () => void }) {
  const photos = pages.filter((p) => p.photo_path).slice(0, 5);
  const heroPath = photos[0]?.photo_path ?? null;
  const hero = usePhotoUrl(heroPath);
  const fan = photos.slice(1, 5);
  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(pop, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }).start(); }, [pop]);
  const term = termKey().split('-')[1];
  const dark = isDark(cover);
  const share = async () => {
    try { await Share.share({ message: `${name}'s ${term} term: ${pages.length} pages, kept. Uni Life.` }); } catch {}
    onShare();
  };
  const SPOTS = [
    { left: 10, top: 20, rot: '-8deg' }, { right: 8, top: 10, rot: '7deg' }, { left: 22, bottom: 10, rot: '5deg' }, { right: 24, bottom: 16, rot: '-6deg' },
  ] as const;

  return (
    <View style={s.body}>
      <View style={s.blueCircle} />
      <Text style={[T.label, s.dim, { marginTop: 10 }]}>{term} term, finished</Text>
      <Text style={s.display}>Your capsule{'\n'}is open.</Text>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {fan.map((p, i) => (
          <Animated.View key={p.id} style={[s.fanSpot, SPOTS[i], { opacity: pop, transform: [{ rotate: SPOTS[i].rot }, { scale: pop }] }]}>
            <Thumb path={p.photo_path!} />
          </Animated.View>
        ))}
        <Animated.View style={[s.cover, { backgroundColor: cover, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }, { rotate: '-3deg' }] }]}>
          <View style={s.spine} />
          <Text style={[T.label, { color: dark ? C.paper : C.ink, paddingLeft: 8 }]} numberOfLines={1}>{campus ? `${campus} · ` : ''}{term}</Text>
          <View style={{ width: 118, height: 94, borderRadius: 10, overflow: 'hidden', alignSelf: 'center', backgroundColor: 'rgba(22,20,29,0.15)' }}>
            {hero.data ? <Image source={{ uri: hero.data }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
          </View>
          <View style={{ paddingLeft: 8 }}>
            <Text style={{ fontFamily: F.black, fontSize: 21, lineHeight: 21, letterSpacing: -0.6, color: dark ? C.paper : C.ink }}>{name}'s{'\n'}{term} term</Text>
            <Text style={{ fontFamily: F.medium, fontSize: 14, marginTop: 6, color: dark ? C.paper : C.ink, opacity: 0.75 }}>{pages.length} pages. kept.</Text>
          </View>
        </Animated.View>
      </View>
      <Btn title="Share your recap" feather="share" kind="yellow" onPress={() => void share()} />
      <View style={[s.topRow, { marginTop: 18 }]}>
        <Link title="Preview the printed book" color={C.yellow} onPress={onBook} />
        <Link title="Open the new term" color={C.yellow} onPress={onOpen} />
      </View>
    </View>
  );
}

function Thumb({ path }: { path: string }) {
  const url = usePhotoUrl(path);
  return url.data ? <Image source={{ uri: url.data }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null;
}

const oneLine = (t: string, n: number) => { const x = t.replace(/\s+/g, ' ').trim(); return x.length > n ? `${x.slice(0, n - 1)}…` : x; };
const isDark = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const v = parseInt(m[1], 16);
  const lum = 0.2126 * (v >> 16) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
  return lum < 140;
};

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.ink },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 20, paddingTop: 8 },
  back: { width: 44, height: 44, borderRadius: 22, marginRight: 8, backgroundColor: 'rgba(241,240,234,0.15)', alignItems: 'center', justifyContent: 'center' },
  seg: { flex: 1, height: 3, backgroundColor: 'rgba(241,240,234,0.3)' },
  segOn: { backgroundColor: C.paper },
  body: { flex: 1, paddingHorizontal: 20, paddingBottom: 28, paddingTop: 16, overflow: 'hidden' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dim: { color: C.paper, opacity: 0.8 },
  display: { fontFamily: F.black, fontSize: 56, lineHeight: 52, letterSpacing: -3, color: C.paper, marginTop: 14 },
  hint: { fontFamily: F.black, fontSize: 20, letterSpacing: -0.4, color: C.paper, textAlign: 'center', paddingVertical: 18 },
  face: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backfaceVisibility: 'hidden' },
  photoCard: { flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: '#2A2733' },
  flipBadge: { position: 'absolute', right: 16, top: 16, width: 52, height: 52, borderRadius: 26, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: C.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 40, minHeight: 380 },
  pill: { position: 'absolute', bottom: 40, alignSelf: 'center', height: 40, paddingHorizontal: 18, borderRadius: 999, backgroundColor: C.paper, flexDirection: 'row', alignItems: 'center', gap: 8 },
  blueCircle: { position: 'absolute', width: 420, height: 420, borderRadius: 210, backgroundColor: C.blue, left: -60, top: 250 },
  fanSpot: { position: 'absolute', width: 84, height: 84, borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(241,240,234,0.15)' },
  cover: { width: 190, height: 250, borderRadius: 8, padding: 20, paddingLeft: 18, justifyContent: 'space-between', overflow: 'hidden', ...SOFT, shadowOpacity: 0.45, shadowColor: '#000' },
  spine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 12, backgroundColor: 'rgba(22,20,29,0.12)' },
});
