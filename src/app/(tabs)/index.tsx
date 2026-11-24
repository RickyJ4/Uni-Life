import { useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';

import {
  useAcceptedFriends, useBothSides, useCapsules, useDrop, useFlats, useFriends, useLore, useLoreToday, useMe, useMyCourses, useMyShows,
  useNotebooks, useNotesOnMine, usePages, usePostcards, useRtwLetters, useSeenSet, useSharedWithMe, useSignatures, useUs, type JournalPage,
} from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { usePhotoUrl } from '@/lib/photos';
import { FIRST_INVITES, LAST_INVITES, coverUrl, promptCover } from '@/lib/covers';
import { addDays, dayKey, fromKey, termKey, utcWeekStart, weekStart } from '@/lib/dates';
import { useMuted, useStored } from '@/lib/local';
import { tillLabel } from '@/lib/translate';
import { useNudge } from '@/lib/nudge';
import { promptChoices } from '@/lib/prompts';
import { C, F, INK, R, T, inkOfDay } from '@/lib/theme';
import { Avatar, B, Btn, Card, Fade, Hand, Link, P, PhotoCard, Row, Screen, Section } from '@/components/ui';
import { BookStrip } from '@/components/book-strip';
import { Tip } from '@/components/tip';
import { Ticket } from '@/components/paper';
import { Rise } from '@/components/motion';
import { useFit } from '@/lib/fit';

// The Book: today's prompt (or today's page), the book taking shape, the
// pigeonhole (what's new, what's on its way), today's campus word, and firsts
// in the early weeks.
export default function Book() {
  const fit = useFit();
  const profile = useProfile();
  const pages = usePages();
  const shows = useMyShows();
  const unread = useMe().data?.unread ?? 0;
  const today = dayKey();
  const ink = INK[inkOfDay()];
  const list = pages.data ?? [];
  const todayPage = list.find((p) => p.day === today);
  const p = profile.data;
  const name = p?.first_name ?? '';
  const count = list.length;
  const joined = p ? new Date(p.created_at) : new Date();
  const week = Math.max(1, Math.floor((Date.now() - joined.getTime()) / (7 * 86_400_000)) + 1);

  // A page from about three weeks ago, with a photo: worth seeing again.
  const memory = useMemo(() => {
    const withPhoto = list.filter((x) => x.photo_path && x.day !== today);
    if (!withPhoto.length) return null;
    const target = dayKey(addDays(new Date(), -21));
    return [...withPhoto].sort((a, b) => Math.abs(Date.parse(a.day) - Date.parse(target)) - Math.abs(Date.parse(b.day) - Date.parse(target)))[0];
  }, [list, today]);

  const openPage = (id: string) => router.push({ pathname: '/page/[id]', params: { id } });
  const writeLine = () => router.push(todayPage ? '/write' : { pathname: '/write', params: { line: '1' } });
  // iPad landscape and big windows: the day on the left, the post on the right.
  const two = fit.wide;

  const left = (
    <>
      {/* 1. today */}
      {todayPage ? (
        <>
          <PhotoCard path={todayPage.photo_path} uri={todayPage.photo_path ? null : promptCover(todayPage.prompt || 'Free page')} height={380} onPress={() => openPage(todayPage.id)}>
            <Text style={[T.label, { color: C.sheet, opacity: 0.85 }]}>Today</Text>
            <Text style={{ fontFamily: F.black, fontSize: 34, lineHeight: 35, letterSpacing: -1.2, color: C.sheet }} numberOfLines={2}>{todayPage.prompt || 'Free page'}</Text>
            {todayPage.body ? <Hand size={22} color={C.sheet} style={{ opacity: 0.92 }}>{oneLine(todayPage.body)}</Hand> : null}
          </PhotoCard>
          <Btn title="Add to today" feather="edit-3" kind={ink.bg === C.blue ? 'blue' : 'yellow'} style={{ backgroundColor: ink.bg }} onPress={() => router.push('/write')} />
        </>
      ) : (
        <TodayPrompt week={week} showDays={(shows.data ?? []).map((s) => s.day)} />
      )}

      <SafetyNet pages={list} />

      {/* 2. the book taking shape */}
      <View style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Section>Your book</Section>
          {count ? <Link title="All pages ›" color={C.ink} onPress={() => router.push('/pages')} /> : null}
        </Row>
        <Row gap={14}>
          <View style={{ flex: count ? 1 : 0, minWidth: 64 }}>
            <BookStrip pages={list} slot={!todayPage} onOpen={openPage} onSlot={writeLine} />
          </View>
          {!count ? <P muted style={{ flex: 1 }}>Page one goes here. Every page after lines up next to it.</P> : null}
        </Row>
        {count ? <Tip id="strip">Your pages line up here. Miss a day and nothing breaks.</Tip> : null}
      </View>

    </>
  );
  const right = (
    <>
      {/* 3. the pigeonhole: what's new and what's on its way, 4. today's campus word, 5. firsts */}
      <Rise>
        <View style={{ gap: 20 }}>
          <Pigeonhole pages={list} memory={memory} />
          <LoreToday />
          {(profile.data?.year_of_study ?? 1) >= 4 ? <FirstWeek pages={list} last /> : week <= 4 && (profile.data?.year_of_study ?? 1) <= 1 ? <FirstWeek pages={list} /> : null}
        </View>
      </Rise>
    </>
  );

  return (
    <Screen wide={two}>
      {/* identity */}
      <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
        <Pressable onPress={() => router.push('/me')} accessibilityRole="button" accessibilityLabel="Your book" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 24, height: 32, borderRadius: 4, backgroundColor: p?.cover_color ?? ink.bg }} />
          <Text style={{ fontFamily: F.bold, fontSize: 17, color: C.ink }}>{count ? `Week ${week} · page ${todayPage ? count : count + 1}` : 'Page one'}</Text>
        </Pressable>
        <Row gap={10}>
          <Pressable onPress={() => router.push('/inbox')} hitSlop={6} accessibilityLabel={`Inbox${unread ? `, ${unread} new` : ''}`}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.sheet, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="bell" size={17} color={C.ink} />
            {unread ? <View style={{ position: 'absolute', top: 3, right: 3, width: 10, height: 10, borderRadius: 5, backgroundColor: ink.bg }} /> : null}
          </Pressable>
          <Pressable onPress={() => router.push('/me')} hitSlop={6} accessibilityLabel="You and settings">
            {p ? <Avatar name={name} id={p.id} size={40} /> : null}
          </Pressable>
        </Row>
      </Row>

      {two ? (
        <Row gap={36} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 20 }}>{left}</View>
          <View style={{ flex: 1, gap: 20, paddingTop: 4 }}>{right}</View>
        </Row>
      ) : (
        <>
          {left}
          {right}
        </>
      )}
    </Screen>
  );
}

const oneLine = (s: string, n = 70) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const agoLabel = (day: string) => {
  const d = Math.round((Date.now() - Date.parse(day)) / 86_400_000);
  if (d < 7) return 'The other day';
  const w = Math.round(d / 7);
  return w === 1 ? 'A week ago' : `${w} weeks ago`;
};

// ── today's prompt: the same one for everyone, with a sample answer ─────────
function TodayPrompt({ week, showDays }: { week: number; showDays: string[] }) {
  const fit = useFit();
  const year = useProfile().data?.year_of_study;
  const choices = useMemo(() => promptChoices({ week, year, showDays }), [week, year, showDays.join()]);
  const [at, setAt] = useState(0);
  const pr = choices[at % choices.length];
  const write = (how: 'shoot' | 'line') => router.push({ pathname: '/write', params: { prompt: pr.text, [how]: '1' } });

  return (
    <View style={{ height: fit.tall(0.52, 300, 460), borderRadius: R.card, overflow: 'hidden', backgroundColor: C.ink, justifyContent: 'flex-end' }}>
      <Image source={{ uri: coverUrl(pr.cover) }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
      <Fade to={0.86} height="75%" />
      <Pressable onPress={() => setAt(at + 1)} accessibilityRole="button" accessibilityLabel="Another prompt" hitSlop={8}
        style={({ pressed }) => ({ position: 'absolute', top: 16, right: 16, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: 'rgba(22,20,29,0.55)', flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.7 : 1 })}>
        <Feather name="shuffle" size={14} color={C.sheet} />
        <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.sheet }}>Another</Text>
      </Pressable>
      <View style={{ padding: 20, gap: 8 }}>
        <Text style={[T.label, { color: C.sheet, opacity: 0.85 }]}>{at % choices.length === 0 ? "Today's prompt" : 'Or this'}</Text>
        <Text style={{ fontFamily: F.black, fontSize: 40, lineHeight: 40, letterSpacing: -1.6, color: C.sheet }} numberOfLines={3}>{pr.text}</Text>
        <Hand size={22} color={C.sheet} style={{ opacity: 0.85 }}>“{pr.eg}”</Hand>
        <Row gap={10} style={{ marginTop: 8 }}>
          <Btn title="Snap it" feather="camera" kind="white" style={{ flex: 1 }} onPress={() => write('shoot')} />
          <Pressable accessibilityRole="button" accessibilityLabel="Just a line" onPress={() => write('line')}
            style={({ pressed }) => ({ flex: 1, height: 56, borderRadius: R.tile, borderWidth: 2, borderColor: C.sheet, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <Feather name="edit-3" size={20} color={C.sheet} />
            <Text style={{ fontFamily: F.black, fontSize: 17, color: C.sheet }}>Just a line</Text>
          </Pressable>
        </Row>
      </View>
    </View>
  );
}

// ── firsts, if you like: invitations for the first weeks ────────────────────
function FirstWeek({ pages, last }: { pages: JournalPage[]; last?: boolean }) {
  const skipped = useStored<string[]>('ul-skipped-firsts', []);
  const kept = new Map(pages.filter((x) => x.prompt).map((x) => [x.prompt as string, x]));
  const shown = (last ? LAST_INVITES : FIRST_INVITES).filter((f) => !skipped.value.includes(f.title)).slice(0, 5);
  if (!shown.length) return null;
  const allKept = shown.every((f) => kept.has(f.title));
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Section>{last ? (allKept ? 'Your lasts, kept' : 'Last firsts') : allKept ? 'Your first weeks, kept' : 'Firsts, if you like'}</Section>
        <Link title="Your own +" color={C.ink} onPress={() => router.push('/first-new')} />
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {shown.map((f) => {
          const page = kept.get(f.title);
          return (
            <View key={f.title} style={{ width: 104, gap: 6 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={page ? `Open ${f.short}` : f.title}
                onPress={() => (page ? router.push({ pathname: '/page/[id]', params: { id: page.id } }) : router.push({ pathname: '/write', params: { prompt: f.title, shoot: '1' } }))}>
                <InviteTile id={f.id} path={page?.photo_path ?? null} done={!!page} />
              </Pressable>
              <Row gap={4} style={{ alignItems: 'flex-start' }}>
                <Text numberOfLines={2} style={{ flex: 1, fontFamily: F.semi, fontSize: 13, lineHeight: 16, color: C.ink }}>{f.short}</Text>
                {!page ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Skip ${f.short}`} hitSlop={12} onPress={() => skipped.set([...skipped.value, f.title])}>
                    <Feather name="x" size={14} color={C.muted} />
                  </Pressable>
                ) : null}
              </Row>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function InviteTile({ id, path, done }: { id: number; path: string | null; done: boolean }) {
  const signed = usePhotoUrl(path);
  const src = path ? signed.data ?? null : coverUrl(id, 300, 300);
  return (
    <View style={{ width: 104, height: 104, borderRadius: 18, overflow: 'hidden', backgroundColor: C.grey }}>
      {src ? <Image source={{ uri: src }} style={{ width: '100%', height: '100%', opacity: done ? 1 : 0.85 }} resizeMode="cover" /> : null}
      {done ? (
        <View style={{ position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="check" size={15} color={C.ink} />
        </View>
      ) : null}
    </View>
  );
}

// ── the pigeonhole: a rack of paper mail, new first, then what's on its way ──
type Slip = { key: string; stub: string; title: string; sub: string; go: () => void; tone: 'new' | 'coming' | 'invite' };
const soon = (iso: string | null | undefined) => {
  if (!iso) return 'SOON';
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return 'NOW';
  const h = Math.ceil(ms / 3_600_000);
  return h < 24 ? `${h}H` : `${Math.ceil(h / 24)}D`;
};
const dayStamp = (k: string) => fromKey(k).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).toUpperCase();

function Pigeonhole({ pages, memory }: { pages: JournalPage[]; memory: JournalPage | null }) {
  const profile = useProfile().data;
  const books = useNotebooks();
  const friends = useFriends();
  const accepted = useAcceptedFriends();
  const both = useBothSides();
  const flats = useFlats();
  const us = useUs();
  const drop = useDrop();
  const caps = useCapsules();
  const shared = useSharedWithMe();
  const notes = useNotesOnMine();
  const postcards = usePostcards();
  const letters = useRtwLetters();
  const sigs = useSignatures();
  const courses = useMyCourses();
  const nudge = useNudge();
  const seenPages = useSeenSet('page');
  const seenNotes = useSeenSet('note');
  const seenLetters = useSeenSet('letter');
  const { isMuted } = useMuted();
  const lineupSeen = useStored<boolean>('ul-offer-lineup', false);
  const [returnSeen, setReturnSeen] = useState<string | null | undefined>(undefined);
  useEffect(() => { void AsyncStorage.getItem('ul-return-seen').then(setReturnSeen).catch(() => setReturnSeen(null)); }, []);

  const today = dayKey();
  const laterVisit = pages.some((x) => x.day < today);
  const nameOf = (id: string) => accepted.data.find((f) => f.other_id === id)?.name ?? 'A friend';
  const page = (id: string) => () => router.push({ pathname: '/page/[id]', params: { id } });
  const slips: Slip[] = [];
  const add = (x: Slip) => slips.push(x);

  // New
  if ((caps.data ?? []).some((c) => c.is_open && c.body) && returnSeen !== undefined && returnSeen !== termKey())
    add({ key: 'return', stub: 'NEW', title: 'Back where it began', sub: 'Your letter has opened.', go: () => router.push('/return'), tone: 'new' });
  for (const pg of (shared.data ?? []).filter((x) => seenPages.isFetched && !seenPages.data?.has(x.id) && !isMuted(x.owner)).slice(0, 3))
    add({ key: `p${pg.id}`, stub: 'NEW', title: `${nameOf(pg.owner)} showed you a page`, sub: oneLine(pg.body || pg.prompt || 'A page', 50), go: page(pg.id), tone: 'new' });
  for (const n of (notes.data ?? []).filter((x) => seenNotes.isFetched && !seenNotes.data?.has(x.id)).slice(0, 2))
    add({ key: `n${n.id}`, stub: 'NEW', title: `${n.author_name} left a note`, sub: `“${oneLine(n.body, 50)}”`, go: page(n.page_id), tone: 'new' });
  const held = (letters.data ?? []).find((l) => l.holding);
  if (held) add({ key: 'rtw-held', stub: 'NEW', title: 'A letter is waiting for you', sub: `From ${held.origin_city}. Yours ${tillLabel(held.holder_until)}.`, go: () => router.push('/letters'), tone: 'new' });
  for (const l of (letters.data ?? []).filter((x) => x.status === 'home' && seenLetters.isFetched && !seenLetters.data?.has(x.id)))
    add({ key: `rtw${l.id}`, stub: 'HOME', title: l.role === 'origin' ? 'Your letter came home' : 'A letter came home', sub: 'Six countries. See the route.', go: () => router.push('/letters'), tone: 'new' });
  for (const c of (postcards.data ?? []).filter((x) => !x.mine && x.landed && !x.opened))
    add({ key: `pc${c.id}`, stub: 'NEW', title: `A postcard from ${c.from_city}`, sub: c.from_country, go: () => router.push('/postcards'), tone: 'new' });
  const openable = (sigs.data ?? []).filter((x) => x.can_open && !x.opened);
  if (openable.length) add({ key: 'sig-open', stub: 'OPEN', title: openable.length === 1 ? `${openable[0].signer_name}'s signature` : `${openable.length} signatures`, sub: 'Ready to open.', go: () => router.push('/signatures'), tone: 'new' });
  const landed = (books.data ?? []).find((n) => n.can_write || n.needs_vote);
  if (landed) add({ key: 'nb', stub: 'NEW', title: `${landed.other_name}'s notebook landed`, sub: `Page ${landed.page_count + 1} is yours.`, go: () => router.push('/pen-pals'), tone: 'new' });
  const reqs = (friends.data ?? []).filter((f) => f.state === 'incoming');
  if (reqs.length) add({ key: 'req', stub: 'NEW', title: `${reqs[0].name} added you`, sub: reqs.length > 1 ? `And ${reqs.length - 1} more.` : 'Say yes?', go: () => router.push('/people'), tone: 'new' });
  if (us.data?.status === 'pending' && !us.data.i_requested) add({ key: 'us', stub: 'NEW', title: `${us.data.partner_name} asked`, sub: 'A book for two.', go: () => router.push('/us'), tone: 'new' });
  const side = (both.data ?? []).find((x) => !x.i_wrote);
  if (side) add({ key: 'both', stub: 'NEW', title: `${side.other_name} wrote their side`, sub: side.title, go: () => router.push({ pathname: '/both/[id]', params: { id: side.id } }), tone: 'new' });
  const invite = (flats.data ?? []).find((x) => x.my_status === 'invited');
  if (invite) add({ key: 'flat', stub: 'NEW', title: `Join ${invite.title}`, sub: 'A flat book.', go: () => router.push({ pathname: '/flat/[id]', params: { id: invite.id } }), tone: 'new' });
  const d = drop.data;
  if (d?.is_open && !(d.my_body || d.my_photo)) add({ key: 'drop', stub: 'TODAY', title: d.prompt, sub: 'The Drop. Answer to read the wall.', go: () => router.push('/campus'), tone: 'new' });

  // On its way
  for (const c of (postcards.data ?? []).filter((x) => !x.mine && !x.landed))
    add({ key: `pcw${c.id}`, stub: soon(c.lands_at), title: `A postcard from ${c.from_country}`, sub: soon(c.lands_at) === 'NOW' ? 'Landing now.' : 'On its way.', go: () => router.push('/postcards'), tone: 'coming' });
  const sealed = (sigs.data ?? []).filter((x) => !x.can_open);
  if (sealed.length) {
    const next = sealed.map((x) => x.opens_on).filter((x): x is string => !!x).sort()[0];
    add({ key: 'sig-sealed', stub: next ? dayStamp(next) : 'SEALED', title: sealed.length === 1 ? `${sealed[0].signer_name} signed your book` : `${sealed.length} signatures sealed`, sub: 'Sealed till it opens.', go: () => router.push('/signatures'), tone: 'coming' });
  }
  const travelling = (letters.data ?? []).find((l) => l.role === 'origin' && l.status === 'travelling');
  if (travelling) add({ key: 'rtw-out', stub: `${travelling.line_count}/6`, title: travelling.now_city ? `Your letter is in ${travelling.now_city}` : 'Your letter is at the post office', sub: 'Round the world.', go: () => router.push('/letters'), tone: 'coming' });
  const flying = (books.data ?? []).find((n) => n.next_lands_at && !n.can_write);
  if (flying) add({ key: 'nbw', stub: soon(flying.next_lands_at), title: `${flying.other_name}'s page is flying`, sub: `${flying.distance_km.toLocaleString()} km.`, go: () => router.push('/pen-pals'), tone: 'coming' });
  if (d && !d.is_open) add({ key: 'dropw', stub: soon(d.lands_at), title: 'The Drop', sub: 'A new question for your campus.', go: () => router.push('/campus'), tone: 'coming' });

  // Things to do, if there's room
  const monday = utcWeekStart();
  const postedThisWeek = (postcards.data ?? []).some((x) => x.mine && Date.parse(x.sent_at) >= monday);
  const started = (letters.data ?? []).some((l) => l.role === 'origin' && l.status === 'travelling');
  if (profile?.is_adult && letters.isFetched && !held && !started) add({ key: 'rtw-start', stub: '1/6', title: 'Start a letter round the world', sub: 'One line. Six countries. Back to you.', go: () => router.push('/letters'), tone: 'invite' });
  if (profile?.is_adult && postcards.isFetched && !postedThisWeek) add({ key: 'post', stub: 'POST', title: "This week's postcard", sub: 'Send one abroad. Get one back.', go: () => router.push('/postcards'), tone: 'invite' });
  if (laterVisit && nudge.ready && nudge.value === null && Platform.OS !== 'web') add({ key: 'nudge', stub: 'TIME', title: 'A nudge at your time?', sub: 'One a day. Off whenever.', go: () => router.push('/nudge'), tone: 'invite' });
  if (lineupSeen.ready && !lineupSeen.value && courses.isFetched && !(courses.data ?? []).length) add({ key: 'lineup', stub: 'XI', title: 'Your classes, as a lineup', sub: 'One card. Post it anywhere.', go: () => { lineupSeen.set(true); router.push('/courses'); }, tone: 'invite' });
  if (memory) add({ key: 'memory', stub: 'THEN', title: agoLabel(memory.day), sub: oneLine(memory.body || memory.prompt || 'A page', 50), go: page(memory.id), tone: 'invite' });

  const order = { new: 0, coming: 1, invite: 2 } as const;
  const shown = [...slips].sort((a, b) => order[a.tone] - order[b.tone]).slice(0, 3);
  const moreNew = slips.filter((x) => x.tone === 'new').length > shown.filter((x) => x.tone === 'new').length;

  return (
    <View style={{ gap: 10 }}>
      <Section>Your pigeonhole</Section>
      {shown.map((x, i) => (
        <Pressable key={x.key} onPress={x.go} accessibilityRole="button" accessibilityLabel={`${x.title}. ${x.sub}`}
          style={({ pressed }) => ({ transform: [{ rotate: `${[-0.6, 0.5, -0.3][i]}deg` }, { scale: pressed ? 0.98 : 1 }] })}>
          <Ticket color={x.tone === 'new' ? C.sheet : C.paper} style={{ borderWidth: x.tone === 'new' ? 0 : 1, borderColor: C.line }}
            stub={<Text style={[T.stamp, { color: x.tone === 'new' ? C.airmail : C.sepia, fontSize: 13, textAlign: 'center' }]}>{x.stub}</Text>}>
            <Text style={{ fontFamily: F.book, fontSize: 18, lineHeight: 22, color: C.ink }} numberOfLines={2}>{x.title}</Text>
            <Text style={[T.secondary, { color: C.muted }]} numberOfLines={1}>{x.sub}</Text>
          </Ticket>
        </Pressable>
      ))}
      <Text style={[T.stamp, { color: C.sepia, fontSize: 11, textAlign: 'center', marginTop: 2 }]}>{moreNew ? 'More in the morning' : 'All caught up'}</Text>
    </View>
  );
}

// ── today's campus word ─────────────────────────────────────────────────────
function LoreToday() {
  const lore = useLoreToday();
  const all = useLore();
  const uni = useProfile().data?.universities?.short_name ?? 'your campus';
  // Today's pick needs a few hours to settle; until then show the newest, yours included.
  const l = lore.data ?? all.data?.[0] ?? null;
  return (
    <Pressable onPress={() => router.push('/lore')} accessibilityRole="button" accessibilityLabel={l ? `Campus lore: ${l.term}` : 'Campus lore'}
      style={{ paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, gap: 2 }}>
      <Text style={[T.stamp, { color: C.sepia, fontSize: 11 }]}>{uni} lore · today</Text>
      {l ? (
        <>
          <Text style={{ fontFamily: F.bookBold, fontSize: 22, color: C.ink }}>{l.term}</Text>
          <Text style={{ fontFamily: F.hand, fontSize: 20, lineHeight: 22, color: C.ink }} numberOfLines={2}>{l.meaning}</Text>
        </>
      ) : (
        <Text style={{ fontFamily: F.book, fontSize: 18, color: C.ink }}>What word only {uni} uses? ›</Text>
      )}
    </Pressable>
  );
}

// The quiet safety net: after a run of hard days, support shows up once,
// privately. Nobody else is told, and dismissing it is remembered.
const NET_KEY = 'unilife.safety-net-seen';
function SafetyNet({ pages }: { pages: JournalPage[] }) {
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  useEffect(() => { void AsyncStorage.getItem(NET_KEY).then(setSeen).catch(() => setSeen(null)); }, []);
  const since = dayKey(addDays(new Date(), -6));
  const hard = pages.filter((p) => p.day >= since && (p.mood === 'rough' || p.mood === 'meh'));
  const latest = hard[0]?.day;
  if (seen === undefined || hard.length < 3 || !latest || (seen && seen >= addDaysKey(latest, -6))) return null;
  const dismiss = () => { setSeen(latest); void AsyncStorage.setItem(NET_KEY, latest).catch(() => {}); };
  return (
    <Card tint="#E8E3FF" style={{ gap: 10 }}>
      <B style={{ fontSize: 20 }}>Heavy week?</B>
      <P>People are ready to listen. Only you see this.</P>
      <Btn title="Talk to someone" kind="ink" onPress={() => { dismiss(); router.push('/support'); }} />
      <Btn title="I'm okay" kind="ghost" onPress={dismiss} />
    </Card>
  );
}
const addDaysKey = (k: string, n: number) => dayKey(addDays(fromKey(k), n));

