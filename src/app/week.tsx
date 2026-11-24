import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Image, Pressable, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { router } from 'expo-router';

import { usePages, useSavePage, type JournalPage } from '@/lib/api';
import { usePhotoUrl } from '@/lib/photos';
import { haptic } from '@/lib/haptic';
import { shareCard } from '@/lib/share';
import { addDays, dayKey, dayName, shortDate, weekStart } from '@/lib/dates';
import { C, F, T } from '@/lib/theme';
import { Btn, ErrorText, Field, Hand, Link, P, Row, Screen, Title, TopBar } from '@/components/ui';

const WEEK_PROMPT = 'Week in pages';
const CARD = 260;
const GAP = 16;

// Week in pages: every Sunday, a quick look back. Grape, the week's pages
// as a swipeable stack, one line for the week, keep it.
export default function Week() {
  const pages = usePages();
  const save = useSavePage();
  const { width } = useWindowDimensions();
  const [offset, setOffset] = useState(0);
  const monday = addDays(weekStart(new Date()), offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => dayKey(addDays(monday, i)));
  const list = useMemo(() => (pages.data ?? []).filter((p) => days.includes(p.day)).sort((a, b) => a.day.localeCompare(b.day)), [pages.data, days.join()]);
  const sunday = list.find((p) => p.day === days[6]);
  // The cards: the week's pages, Sunday's own week-note excluded so it isn't a card about itself.
  const cards = list.filter((p) => !(p.day === days[6] && p.prompt === WEEK_PROMPT));

  const [active, setActive] = useState(0);
  const [line, setLine] = useState('');
  const [more, setMore] = useState(false);
  const [high, setHigh] = useState('');
  const [low, setLow] = useState('');
  const [funny, setFunny] = useState('');
  const [kept, setKept] = useState(false);
  const listRef = useRef<FlatList<JournalPage>>(null);

  useEffect(() => {
    setActive(0);
    setKept(false);
    setLine(sunday?.prompt === WEEK_PROMPT ? sunday.body : '');
    const last = (k: 'high' | 'low' | 'funny') => list.map((p) => p[k]).filter(Boolean).slice(-1)[0] ?? '';
    setHigh(last('high'));
    setLow(last('low'));
    setFunny(last('funny'));
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [offset, sunday?.id, list.length]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / (CARD + GAP));
    if (i !== active) setActive(Math.max(0, Math.min(cards.length - 1, i)));
  };

  const keep = async () => {
    const body = line.trim() || (sunday?.prompt === WEEK_PROMPT ? sunday.body : sunday?.body ?? '');
    await save.mutateAsync({
      day: days[6],
      mood: sunday?.mood ?? null,
      prompt: sunday && sunday.prompt !== WEEK_PROMPT && sunday.body ? sunday.prompt : WEEK_PROMPT,
      body,
      song_title: sunday?.song_title ?? null,
      song_artist: sunday?.song_artist ?? null,
      photo_path: sunday?.photo_path ?? null,
      high: high.trim() || null,
      low: low.trim() || null,
      funny: funny.trim() || null,
      is_private: sunday?.is_private ?? false,
      people: sunday?.page_people?.map((x) => x.person) ?? [],
    });
    setKept(true);
    void haptic('success');
  };

  const side = Math.max(0, (Math.min(width, 560) - CARD) / 2 - 20);
  const count = cards.length;
  const countLine = count === 0 ? 'A quiet one. Still a week.' : `${['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][count - 1]} ${count === 1 ? 'page' : 'pages'}. One week.`;
  const [sharing, setSharing] = useState(false);

  return (
    <Screen bg={C.grape} pad={false} style={{ gap: 0 }}>
      <View style={{ paddingHorizontal: 20, gap: 14 }}>
        <TopBar title={`${shortDate(days[0])} – ${shortDate(days[6])}`} right={offset < 0 ? <Link title="later ›" color={C.ink} onPress={() => setOffset((o) => o + 1)} /> : null} />
        {count > 0 ? (
          <Row gap={4}>
            {cards.map((p, i) => <View key={p.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= active ? C.ink : 'rgba(22,20,29,0.25)' }} />)}
          </Row>
        ) : null}
        <View style={{ gap: 4 }}>
          <Text style={[T.section, { color: C.ink }]}>{countLine}</Text>
          <Title size={44}>Your week in pages</Title>
        </View>
      </View>

      {/* 1. the pages, swipeable */}
      {count > 0 ? (
        <View style={{ marginTop: 10 }}>
          <FlatList
            ref={listRef}
            data={cards}
            keyExtractor={(p) => p.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD + GAP}
            decelerationRate="fast"
            onScroll={onScroll}
            scrollEventThrottle={32}
            contentContainerStyle={{ paddingHorizontal: side + 20, gap: GAP, paddingVertical: 16 }}
            renderItem={({ item, index }) => <PageCard page={item} k={index - active} onPress={() => router.push({ pathname: '/page/[id]', params: { id: item.id } })} />}
          />
          <Row style={{ justifyContent: 'center', paddingHorizontal: 20 }} gap={6}>
            {cards.map((p, i) => <View key={p.id} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === active ? C.ink : 'rgba(22,20,29,0.3)' }} />)}
            {count > 1 ? <Text style={{ position: 'absolute', right: 20, fontFamily: F.bold, fontSize: 14, color: C.ink, opacity: 0.8 }}>Swipe ›</Text> : null}
          </Row>
        </View>
      ) : (
        <View style={{ marginHorizontal: 20, marginTop: 10, height: 260, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <P style={{ textAlign: 'center' }}>Nothing kept this week. One line below still counts.</P>
        </View>
      )}

      {/* 2. one line for the week, and the rest behind a link */}
      <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 14 }}>
        <Field hand placeholder="one line for the week, if you like" value={line} onChangeText={(t) => { setLine(t); setKept(false); }} />
        {more ? (
          <View style={{ gap: 10 }}>
            <Field hand placeholder="the high" value={high} onChangeText={setHigh} />
            <Field hand placeholder="the low" value={low} onChangeText={setLow} />
            <Field hand placeholder="the funniest" value={funny} onChangeText={setFunny} />
          </View>
        ) : (
          <Link title={high || low || funny ? 'high · low · funniest ✓' : 'high · low · funniest'} color={C.ink} onPress={() => setMore(true)} style={{ alignSelf: 'center' }} />
        )}
        <ErrorText error={save.error} />

        {/* 3. keep it */}
        <Btn title={kept ? 'Kept' : 'Keep the week'} feather="check" kind="yellow" busy={save.isPending} disabled={kept} onPress={keep} />
        {count > 0 ? (sharing ? <WeekCard cards={cards} range={`${shortDate(days[0])} – ${shortDate(days[6])}`} line={line.trim()} /> : (
          <Btn title="Share the week as a picture" feather="image" kind="ghost" onPress={() => setSharing(true)} />
        )) : null}
        <Row style={{ justifyContent: 'space-between', paddingBottom: 20 }}>
          <Link title="‹ earlier" color={C.ink} onPress={() => setOffset((o) => o - 1)} />
          {sunday ? <Link title="Sunday's page ›" color={C.ink} onPress={() => router.push({ pathname: '/page/[id]', params: { id: sunday.id } })} /> : <Link title="write Sunday's page ›" color={C.ink} onPress={() => router.push({ pathname: '/write', params: { day: days[6] } })} />}
        </Row>
      </View>
    </Screen>
  );
}

const TINTS = [C.yellow, C.pink, C.mint, C.tangerine, C.blue, C.sheet, C.grape];

function PageCard({ page, k, onPress }: { page: JournalPage; k: number; onPress: () => void }) {
  const src = usePhotoUrl(page.photo_path).data ?? null;
  const d = new Date(page.day + 'T12:00:00');
  const tint = TINTS[d.getDay()];
  const rot = Math.max(-2, Math.min(2, k * 2));
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.9 : 1 })}>
      <View style={{ width: CARD, backgroundColor: C.sheet, borderRadius: 8, padding: 10, paddingBottom: 14, gap: 8, transform: [{ rotate: `${rot}deg` }, { scale: k === 0 ? 1 : 0.94 }], shadowColor: C.ink, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.14, shadowRadius: 24, elevation: 6 }}>
        <View style={{ width: CARD - 20, height: CARD - 20, borderRadius: 4, overflow: 'hidden', backgroundColor: page.photo_path ? C.grey : tint, alignItems: 'center', justifyContent: 'center' }}>
          {src ? <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : page.photo_path ? null : (
            <Text style={{ fontFamily: F.black, fontSize: 96, letterSpacing: -4, color: tint === C.blue ? C.sheet : C.ink }}>{dayName(d).slice(0, 1)}</Text>
          )}
        </View>
        <View style={{ gap: 2 }}>
          <Text style={[T.label, { color: C.muted }]}>{dayName(d)} · {shortDate(page.day)}</Text>
          <Hand size={21} style={{ lineHeight: 22 }}>{page.body || page.prompt || '…'}</Hand>
        </View>
      </View>
    </Pressable>
  );
}

// The week as a picture: up to six pages in a grid, your line for the week.
function WeekCard({ cards, range, line }: { cards: JournalPage[]; range: string; line: string }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const six = cards.slice(-6);
  return (
    <View style={{ gap: 12, alignItems: 'center' }}>
      <View style={{ borderRadius: 24, overflow: 'hidden' }}>
        <View ref={ref} collapsable={false} style={{ width: 300, aspectRatio: 9 / 16, backgroundColor: C.grape, padding: 22, justifyContent: 'space-between' }}>
          <View style={{ gap: 4 }}>
            <Text style={[T.label, { color: C.ink, opacity: 0.7 }]}>{range}</Text>
            <Text style={{ fontFamily: F.black, fontSize: 34, lineHeight: 34, letterSpacing: -1.4, color: C.ink }}>My week in pages</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {six.map((p) => <GridTile key={p.id} page={p} />)}
          </View>
          <View style={{ gap: 8 }}>
            {line ? <Hand size={24}>{line.slice(0, 100)}</Hand> : null}
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.ink, opacity: 0.7 }}>uni life</Text>
          </View>
        </View>
      </View>
      <Btn title="Share" feather="share" busy={busy} style={{ alignSelf: 'stretch' }}
        onPress={async () => { setBusy(true); await shareCard(ref, `My week in pages, ${range}.`, 'Share your week'); setBusy(false); }} />
    </View>
  );
}

function GridTile({ page }: { page: JournalPage }) {
  const src = usePhotoUrl(page.photo_path).data ?? null;
  const d = new Date(page.day + 'T12:00:00');
  const tint = TINTS[d.getDay()];
  return (
    <View style={{ width: 79, height: 96, borderRadius: 8, overflow: 'hidden', backgroundColor: src ? C.grey : tint, padding: src ? 0 : 6, justifyContent: 'flex-end' }}>
      {src ? <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : (
        <Text numberOfLines={4} style={{ fontFamily: F.bold, fontSize: 10, lineHeight: 12, color: tint === C.blue ? C.sheet : C.ink }}>{page.body || page.prompt || dayName(d)}</Text>
      )}
    </View>
  );
}
