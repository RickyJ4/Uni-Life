import { useMemo, useState } from 'react';
import { Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { useAcceptedFriends, useBothSides, useDrop, usePages, useSharedWithMe, type JournalPage } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { promptCover } from '@/lib/covers';
import { MOODS, moodEmoji } from '@/lib/content';
import { daysBetween, fromKey, shortDate } from '@/lib/dates';
import { usePhotoUrl } from '@/lib/photos';
import { C, F } from '@/lib/theme';
import { Btn, Fade, Hand, Link, Loading } from '@/components/ui';

// Semester Wrapped: five full-bleed slides, one fact each, tap through.
// It celebrates what was kept and never shows what was missed: a tile only
// appears when the book actually has the fact, and a quiet book gets a
// three-slide version with the same care.

type Slide = { key: string; bg: string; fg: string; bar: string; render: () => React.ReactNode; backdrop?: () => React.ReactNode };

const t = (s: number, color: string) => ({ fontFamily: F.black, fontSize: s, lineHeight: s * 0.92, letterSpacing: s >= 56 ? -3 : -1.2, color });
const label = (color: string) => ({ fontFamily: F.bold, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase' as const, color });

export default function Wrapped() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const isBreak = kind === 'break';
  const profile = useProfile();
  const pagesQ = usePages();
  const friends = useAcceptedFriends();
  const shared = useSharedWithMe();
  const both = useBothSides();
  const drop = useDrop();
  const [i, setI] = useState(0);

  const pages = useMemo(() => {
    const all = (pagesQ.data ?? []).slice().sort((a, b) => a.day.localeCompare(b.day));
    if (!isBreak) return all;
    const cut = new Date(Date.now() - 28 * 86_400_000);
    return all.filter((p) => fromKey(p.day) >= cut);
  }, [pagesQ.data, isBreak]);

  const facts = useMemo(() => {
    const photos = pages.filter((p) => p.photo_path);
    const latestPhoto = photos[photos.length - 1] ?? null;
    const firstPhoto = photos[0] ?? null;
    // Latest hour anyone wrote: the page created furthest past midnight.
    const late = pages.map((p) => new Date(p.created_at)).filter((d) => d.getHours() < 6).sort((a, b) => b.getHours() * 60 + b.getMinutes() - (a.getHours() * 60 + a.getMinutes()))[0] ?? null;
    const moodCount = new Map<string, number>();
    for (const p of pages) if (p.mood) moodCount.set(p.mood, (moodCount.get(p.mood) ?? 0) + 1);
    const topMood = [...moodCount.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
    const funny = pages.map((p) => p.funny).filter(Boolean).slice(-1)[0] ?? null;
    // People: who shows up in the most pages.
    const seen = new Map<string, number>();
    for (const p of pages) for (const pp of p.page_people ?? []) seen.set(pp.person, (seen.get(pp.person) ?? 0) + 1);
    const byId = new Map((friends.data ?? []).map((f) => [f.other_id, f]));
    const firstFriend = (friends.data ?? []).slice().sort((a, b) => a.since.localeCompare(b.since))[0] ?? null;
    const cast: { id: string; name: string; role: string }[] = [];
    if (firstFriend) cast.push({ id: firstFriend.other_id, name: firstFriend.name, role: 'first friend' });
    for (const [id, n] of [...seen.entries()].sort((a, b) => b[1] - a[1])) {
      const f = byId.get(id);
      if (!f || cast.some((c) => c.id === id)) continue;
      cast.push({ id, name: f.name, role: n > 1 ? `in ${n} pages` : 'in a page' });
      if (cast.length >= 4) break;
    }
    for (const b of both.data ?? []) {
      if (cast.length >= 4) break;
      if (!cast.some((c) => c.id === b.other_id)) cast.push({ id: b.other_id, name: b.other_name, role: 'both sides' });
    }
    const together = (friends.data?.length ?? 0) > 0 || (shared.data?.length ?? 0) > 0 || cast.length > 0;
    return { photos, latestPhoto, firstPhoto, late, topMood, funny, cast, together, days: firstPhoto && latestPhoto && firstPhoto.id !== latestPhoto.id ? daysBetween(fromKey(firstPhoto.day), fromKey(latestPhoto.day)) : 0 };
  }, [pages, friends.data, shared.data, both.data]);

  if (pagesQ.isLoading || profile.isLoading) return <View style={{ flex: 1, backgroundColor: C.ink }}><Loading /></View>;

  const name = profile.data?.first_name ?? 'you';
  const cover = profile.data?.cover_color ?? C.blue;
  const quiet = pages.length < 5;
  const term = isBreak ? 'The break' : termLabel();
  const sentence = isBreak
    ? (pages.length ? `${pages.length === 1 ? 'One page' : `${pages.length} pages`} away.` : 'Three weeks away.')
    : facts.together ? 'You came for the degree.\nYou stayed for the people.' : pages.length ? 'You showed up.\nThe book noticed.' : 'A quiet term.\nStill a chapter.';
  const shareText = isBreak ? `${name}'s break, wrapped. ${pages.length} pages kept in Uni Life.` : `${name}'s ${term.toLowerCase()}, wrapped. ${pages.length} pages, kept in Uni Life.`;
  const share = () => Share.share({ message: shareText }).catch(() => {});
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const slides: Slide[] = [];
  const accent = isBreak ? C.mint : C.blue;
  // 01 · the reveal
  slides.push({ key: 'reveal', bg: accent, fg: C.paper, bar: C.paper, backdrop: () => <Duotone page={facts.latestPhoto} tint={accent} />, render: () => (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <Text style={label(C.paper)}>{term}{isBreak ? '' : ` · ${name}`}</Text>
        <View style={{ gap: 10 }}>
          {sentence.split('\n').map((line, k) => <Text key={k} style={t(k === 0 ? 60 : 60, k === 1 ? C.yellow : C.paper)}>{line}</Text>)}
        </View>
        <View style={s.foot}>
          <Hand size={22} color={C.paper}>tap</Hand>
          <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={share} style={s.sharePill}><Feather name="share" size={16} color={C.ink} /><Text style={{ fontFamily: F.black, fontSize: 14, color: C.ink }}>Share</Text></Pressable>
        </View>
      </View>
    </View>
  ) });

  // 02 · the chaos: only tiles the book has
  const chaos: React.ReactNode[] = [];
  if (facts.late) chaos.push(<View key="late"><Text style={label(C.ink)}>Your latest page</Text><Text style={{ fontFamily: F.black, fontSize: 120, lineHeight: 104, letterSpacing: -7, color: C.ink }}>{facts.late.getHours()}:{String(facts.late.getMinutes()).padStart(2, '0')}<Text style={{ fontSize: 64, letterSpacing: -2 }}>am</Text></Text></View>);
  if (facts.topMood) chaos.push(<View key="mood" style={{ gap: 4 }}><Text style={label(C.ink)}>Most-used mood</Text><Text style={{ fontSize: 64, lineHeight: 70 }}>{moodEmoji(facts.topMood[0])}</Text><Text style={t(34, C.ink)}>{MOODS.find((m) => m.id === facts.topMood![0])?.id ?? facts.topMood[0]}</Text><Text style={{ fontFamily: F.medium, fontSize: 16, color: C.ink, opacity: 0.8 }}>{facts.topMood[1]} {facts.topMood[1] === 1 ? 'day' : 'days'} of it</Text></View>);
  const dropLine = drop.data?.my_body ?? facts.funny;
  if (dropLine) chaos.push(<View key="funny" style={{ gap: 6 }}><Text style={label(C.ink)}>{drop.data?.my_body ? 'Your Drop today' : 'Funniest line'}</Text><Hand size={30} color={C.paper}>"{dropLine}"</Hand></View>);
  if (!quiet && chaos.length) slides.push({ key: 'chaos', bg: C.yellow, fg: C.ink, bar: C.ink, render: () => (
    <View style={{ flex: 1 }}>
      <View style={[s.blob, { width: 520, height: 520, borderRadius: 260, backgroundColor: C.pink, right: -200, top: 220 }]} />
      <View style={[s.blob, { width: 220, height: 220, borderRadius: 110, backgroundColor: C.blue, left: -90, bottom: 60 }]} />
      <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: 8 }}>
        <View style={{ gap: 28 }}>{chaos.slice(0, 3)}</View>
        <View>
          <Text style={t(34, C.ink)}>That's the {isBreak ? 'break' : 'semester'} you actually had.</Text>
          <View style={s.foot}><Hand size={22}>tap</Hand><Text style={[label(C.ink), { opacity: 0.7 }]}>only things your book knows</Text></View>
        </View>
      </View>
    </View>
  ) });

  // 03 · the people
  if (!quiet && facts.cast.length) slides.push({ key: 'people', bg: C.pink, fg: C.ink, bar: C.ink, render: () => (
    <View style={{ flex: 1, justifyContent: 'space-between' }}>
      <View style={{ gap: 14 }}>
        <Text style={label(C.ink)}>The people</Text>
        <Text style={t(56, C.ink)}>The characters in your story</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 24, paddingHorizontal: 6 }}>
        {facts.cast.map((c, k) => (
          <View key={c.id} style={{ width: '46%', alignItems: 'center', gap: 8, marginTop: k % 2 ? 36 : 0 }}>
            <View style={{ width: 118, height: 118, borderRadius: 59, backgroundColor: [C.grape, C.yellow, C.mint, C.tangerine][k % 4], alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.black, fontSize: 48, color: C.ink }}>{c.name.trim()[0]?.toUpperCase() ?? '?'}</Text>
            </View>
            <Text style={{ fontFamily: F.black, fontSize: 20, letterSpacing: -0.4, color: C.ink }}>{c.name}</Text>
            <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.ink, opacity: 0.8 }}>{c.role}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 12 }}>
        <Btn title="Ask them for their side" feather="message-square" onPress={() => router.push('/people')} />
        <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.ink, opacity: 0.8, textAlign: 'center' }}>Nothing is added without their yes.</Text>
      </View>
    </View>
  ) });

  // 04 · the feeling
  if (facts.firstPhoto) slides.push({ key: 'feeling', bg: C.paper, fg: C.ink, bar: C.ink, render: () => (
    <View style={{ flex: 1, justifyContent: 'space-between' }}>
      <Text style={label(C.muted)}>{facts.days ? "The moment you didn't know mattered" : 'The one you kept'}</Text>
      <View style={{ gap: 14 }}>
        <Photo page={facts.firstPhoto!} h={facts.days ? 210 : 360} />
        {facts.days ? <Photo page={facts.latestPhoto!} h={210} /> : null}
      </View>
      <View style={{ gap: 14 }}>
        <Text style={t(60, C.ink)}>{facts.days ? `${facts.days} days apart.` : 'Page one.'}</Text>
        <Hand size={28} color={C.blue}>{facts.days ? "you kept both. that's the whole point." : 'everything after starts here.'}</Hand>
        <View style={s.foot}><Hand size={22}>tap</Hand><Text style={[label(C.muted)]}>{slides.length + 1} of {quiet ? 3 : 5}</Text></View>
      </View>
    </View>
  ) });

  // 05 · the keepsake
  slides.push({ key: 'keep', bg: C.ink, fg: C.paper, bar: C.paper, render: () => (
    <View style={{ flex: 1, justifyContent: 'space-between' }}>
      <View style={{ gap: 14 }}>
        <Text style={label('rgba(241,240,234,0.8)')}>The keepsake</Text>
        <Text style={t(72, C.paper)}>Your {isBreak ? 'break' : 'semester'}.{'\n'}<Text style={{ color: C.yellow }}>Kept.</Text></Text>
      </View>
      <View style={{ alignItems: 'center' }}>
        <View style={[s.book, { backgroundColor: cover }]}>
          <View style={s.spine} />
          <Text style={[label(C.paper), { paddingLeft: 8 }]}>{term}</Text>
          <Thumb page={facts.latestPhoto} />
          <View style={{ paddingLeft: 8 }}>
            <Text style={{ fontFamily: F.black, fontSize: 22, lineHeight: 22, letterSpacing: -0.6, color: C.paper }}>{name}'s{'\n'}{isBreak ? 'break' : 'term'}</Text>
            <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.paper, opacity: 0.75, marginTop: 6 }}>{pages.length} {pages.length === 1 ? 'page' : 'pages'}</Text>
          </View>
        </View>
      </View>
      <View style={{ gap: 18 }}>
        <Btn title="Save your recap" kind="yellow" feather="check" onPress={share} />
        <View style={s.foot}>
          <Link title="The capsule" color={C.yellow} onPress={() => router.replace('/capsules')} />
          <Link title="The printed book, in June" color={C.yellow} onPress={() => router.replace('/capsules')} />
        </View>
      </View>
    </View>
  ) });

  const cur = slides[Math.min(i, slides.length - 1)];
  const go = (d: number) => {
    const n = i + d;
    if (n < 0) return;
    if (n >= slides.length) return close();
    setI(n);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cur.bg }}>
      {cur.backdrop ? cur.backdrop() : null}
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {slides.map((sl, k) => <View key={sl.key} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: cur.bar, opacity: k <= i ? 1 : 0.3 }} />)}
        </View>
        {/* Back sits inside the safe area, below the bar, so a notch never covers it. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 14, zIndex: 2 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={close} hitSlop={8}
            style={({ pressed }) => [s.back, { backgroundColor: cur.fg === C.paper ? 'rgba(241,240,234,0.2)' : 'rgba(22,20,29,0.1)', transform: [{ scale: pressed ? 0.94 : 1 }] }]}>
            <Feather name="chevron-left" size={22} color={cur.fg} />
          </Pressable>
          <Text style={{ fontFamily: F.bold, fontSize: 13, color: cur.fg, opacity: 0.75 }}>{i + 1} of {slides.length}</Text>
        </View>
        <View style={{ flex: 1 }}>{cur.render()}</View>
      </View>
      {/* Tap zones: left third back, right two-thirds forward. Buttons sit above them. */}
      <Pressable accessibilityLabel="Previous" onPress={() => go(-1)} style={[s.zone, { left: 0, width: '33%' }]} />
      <Pressable accessibilityLabel="Next" onPress={() => go(1)} style={[s.zone, { right: 0, width: '67%' }]} />
    </SafeAreaView>
  );
}

function termLabel(d = new Date()) {
  const m = d.getMonth();
  const y = d.getFullYear();
  if (m >= 8) return `Autumn ${y}`;
  if (m <= 3) return `Winter ${y}`;
  return `Summer ${y}`;
}

function Duotone({ page, tint }: { page: JournalPage | null; tint: string }) {
  const url = usePhotoUrl(page?.photo_path);
  const uri = page?.photo_path ? url.data : promptCover(page?.prompt || 'Who made me laugh');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {uri ? <Image source={{ uri }} style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} resizeMode="cover" /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint, opacity: 0.45 }]} />
      <Fade color={tint} to={0.92} height="65%" />
    </View>
  );
}

function Photo({ page, h }: { page: JournalPage; h: number }) {
  const url = usePhotoUrl(page.photo_path);
  return (
    <View style={{ height: h, borderRadius: 24, overflow: 'hidden', backgroundColor: C.grey }}>
      {url.data ? <Image source={{ uri: url.data }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <Fade height="55%" to={0.7} />
      <Text style={[label(C.paper), { position: 'absolute', left: 20, bottom: 16 }]}>{shortDate(page.day)}{page.prompt ? ` · ${page.prompt}` : ''}</Text>
    </View>
  );
}

function Thumb({ page }: { page: JournalPage | null }) {
  const url = usePhotoUrl(page?.photo_path);
  return (
    <View style={{ width: 126, height: 100, borderRadius: 10, overflow: 'hidden', alignSelf: 'center', backgroundColor: 'rgba(241,240,234,0.2)' }}>
      {url.data ? <Image source={{ uri: url.data }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 },
  sharePill: { height: 44, paddingHorizontal: 18, borderRadius: 999, backgroundColor: C.paper, flexDirection: 'row', alignItems: 'center', gap: 8 },
  blob: { position: 'absolute' },
  book: { width: 200, height: 264, borderRadius: 8, padding: 20, paddingLeft: 18, justifyContent: 'space-between', shadowColor: '#000', shadowOffset: { width: 0, height: 24 }, shadowOpacity: 0.45, shadowRadius: 48, elevation: 12, overflow: 'hidden' },
  spine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 12, backgroundColor: 'rgba(22,20,29,0.18)' },
  zone: { position: 'absolute', top: 170, bottom: 160 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
