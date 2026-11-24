import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { useAcceptedFriends, useDeletePage, useMarkSeen, useNoteActions, usePageNotes, useReport, useSeenSet, type JournalPage, type PageNote } from '@/lib/api';
import { useProfile, useUserId } from '@/lib/auth';
import { supabase, must } from '@/lib/supabase';
import { promptCover } from '@/lib/covers';
import { longDate, shortDate } from '@/lib/dates';
import { usePhotoUrl } from '@/lib/photos';
import { shareCard } from '@/lib/share';
import { useOnScreen } from '@/lib/local';
import { C, F, R, T } from '@/lib/theme';
import { Avatar, Btn, Cap, Card, ErrorText, Fade, Field, Hand, Link, Loading, P, Polaroid, Row, Screen, Title, TopBar, confirm } from '@/components/ui';
import { MoodPill, SongLine } from '@/components/bits';
import { ShowFriend, andList } from '@/components/show-friend';
import { PageTurn, TapedIn } from '@/components/paper';

export default function PageView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const friends = useAcceptedFriends();
  const del = useDeletePage();
  const page = useQuery({
    queryKey: ['page', id],
    queryFn: async () => (await must<JournalPage[]>(supabase.from('journal_pages').select('*, page_people(person)').eq('id', id).limit(1)))[0] ?? null,
  });
  const p = page.data;
  const mine = p?.owner === uid;
  const people = (p?.page_people ?? []).map((x) => x.person);
  const names = people.map((x) => friends.data.find((f) => f.other_id === x)?.name).filter(Boolean) as string[];
  const owner = p ? friends.data.find((f) => f.other_id === p.owner)?.name ?? 'Your friend' : '';
  const [showing, setShowing] = useState(false);
  const [card, setCard] = useState(false);
  const seen = useMarkSeen();
  const onScreen = useOnScreen();
  // A friend's page counts as read once it's actually in front of you.
  useEffect(() => { if (p && !mine && onScreen) seen.mutate({ kind: 'page', ids: [p.id] }); }, [p?.id, mine, onScreen]);

  return (
    <Screen>
      <TopBar title={p ? longDate(p.day) : ''} right={mine && p ? <Link title="Edit" onPress={() => router.push({ pathname: '/write', params: { day: p.day } })} /> : null} />
      {page.isLoading ? <Loading /> : null}
      <ErrorText error={page.error} />
      {p === null ? <P muted>This page is gone.</P> : null}
      {p ? (
        <PageTurn style={{ gap: 20 }}>
          {!mine ? <Cap>{owner} showed you this</Cap> : null}
          {p.photo_path ? <View style={{ alignItems: 'center', paddingVertical: 8 }}><Polaroid path={p.photo_path} width={280} tilt={-1.5} tape date={new Date(p.day + 'T12:00:00')} /></View> : null}
          <View style={{ gap: 10 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Title style={{ flex: 1 }}>{p.prompt || 'Free page'}</Title>
              {p.mood ? <MoodPill mood={p.mood} /> : null}
            </Row>
            {p.body ? <Hand size={24}>{p.body}</Hand> : null}
          </View>
          {p.high || p.low || p.funny ? (
            <Card style={{ gap: 10 }}>
              {p.high ? <View style={{ gap: 2 }}><Cap>High</Cap><Hand size={20}>{p.high}</Hand></View> : null}
              {p.low ? <View style={{ gap: 2 }}><Cap>Low</Cap><Hand size={20}>{p.low}</Hand></View> : null}
              {p.funny ? <View style={{ gap: 2 }}><Cap>Funniest</Cap><Hand size={20}>{p.funny}</Hand></View> : null}
            </Card>
          ) : null}
          {p.song_title ? <SongLine title={p.song_title} artist={p.song_artist} /> : null}

          {mine ? (
            <>
              <OwnerNotes pageId={p.id} />
              <View style={{ gap: 8 }}>
                <Cap>{p.is_private || !names.length ? 'Private · just you' : `${andList(names)} can see this`}</Cap>
                {showing ? (
                  <ShowFriend pageId={p.id} already={p.is_private ? [] : people} onSent={() => { setShowing(false); void page.refetch(); }} />
                ) : friends.data.length ? (
                  <Btn title={p.is_private || !names.length ? 'Show a friend' : 'Show someone else'} feather="send" kind="white" onPress={() => setShowing(true)} />
                ) : null}
              </View>
              {card ? <ShareCard page={p} /> : <Btn title="Share as a picture" feather="image" kind="ghost" onPress={() => setCard(true)} />}
              <Btn title="Delete page" kind="ghost" busy={del.isPending} onPress={async () => {
                if (await confirm('Delete this page?', 'It comes out of your book for good. Notes on it go too.', 'Delete')) {
                  await del.mutateAsync(p.id);
                  router.back();
                }
              }} />
            </>
          ) : (
            <MyNote pageId={p.id} owner={owner} />
          )}
        </PageTurn>
      ) : null}
    </Screen>
  );
}

// ── notes on my page: every friend's, each removable or reportable ─────────
function OwnerNotes({ pageId }: { pageId: string }) {
  const notes = usePageNotes(pageId);
  const act = useNoteActions(pageId);
  const report = useReport(['notes']);
  const seenNotes = useSeenSet('note');
  const seen = useMarkSeen();
  const onScreen = useOnScreen();
  const list = notes.data ?? [];
  const fresh = new Set(seenNotes.isFetched ? list.filter((n) => !seenNotes.data?.has(n.id)).map((n) => n.id) : []);
  useEffect(() => { if (fresh.size && onScreen) seen.mutate({ kind: 'note', ids: [...fresh] }); }, [fresh.size, onScreen]);
  if (!list.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <Cap>{list.length === 1 ? 'A note' : 'Notes'}</Cap>
      {list.map((n) => (
        <TapedIn key={n.id} fresh={fresh.has(n.id)}>
        <NoteCard n={n}>
          <Row gap={18}>
            <Link title="Remove" color={C.muted} onPress={async () => { if (await confirm('Take this note off?', `${n.author_name} isn't told.`, 'Remove')) act.remove.mutate(n.id); }} />
            <Link title="Report" color={C.muted} onPress={async () => { if (await confirm('Report this note?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'page_note', id: n.id }); }} />
          </Row>
        </NoteCard>
        </TapedIn>
      ))}
      <ErrorText error={act.remove.error ?? report.error} />
    </View>
  );
}

// ── my note on a friend's page: one line, editable, only they see it ───────
function MyNote({ pageId, owner }: { pageId: string; owner: string }) {
  const notes = usePageNotes(pageId);
  const act = useNoteActions(pageId);
  const mineNote = (notes.data ?? []).find((n) => n.mine);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  if (notes.isLoading) return null;

  if (mineNote && !editing) {
    return (
      <View style={{ gap: 10 }}>
        <Cap>Your note</Cap>
        <NoteCard n={mineNote}>
          <Row gap={18}>
            <Link title="Edit" color={C.ink} onPress={() => { setText(mineNote.body); setEditing(true); }} />
            <Link title="Take it back" color={C.muted} onPress={() => act.take.mutate()} />
          </Row>
        </NoteCard>
        <P muted style={T.secondary}>Only {owner} sees it.</P>
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <Cap>Leave {owner} a note</Cap>
      <Field hand value={text} onChangeText={setText} placeholder="one line back" maxLength={200} onSubmitEditing={() => text.trim() && act.set.mutate(text.trim(), { onSuccess: () => setEditing(false) })} returnKeyType="send" />
      <P muted style={T.secondary}>Only {owner} sees it. One note per page; you can change it.</P>
      <ErrorText error={act.set.error} />
      <Btn title={mineNote ? 'Save note' : 'Leave the note'} feather="send" disabled={!text.trim()} busy={act.set.isPending}
        onPress={() => act.set.mutate(text.trim(), { onSuccess: () => { setEditing(false); setText(''); } })} />
      {editing ? <Btn title="Cancel" kind="ghost" onPress={() => setEditing(false)} /> : null}
    </View>
  );
}

function NoteCard({ n, children }: { n: PageNote; children?: ReactNode }) {
  return (
    <View style={{ backgroundColor: '#FFF6B8', borderRadius: R.tile, padding: 16, gap: 10, transform: [{ rotate: '-0.6deg' }] }}>
      <Row gap={8}>
        <Avatar name={n.author_name} id={n.author} size={24} />
        <Text style={{ flex: 1, fontFamily: F.bold, fontSize: 14, color: C.ink }}>{n.mine ? 'You' : n.author_name}</Text>
        <Text style={[T.secondary, { color: C.muted }]}>{shortDate(new Date(n.updated_at))}</Text>
      </Row>
      <Hand size={24}>{n.body}</Hand>
      {children}
    </View>
  );
}

// ── the page as a picture: 9:16, photo first, the line in your hand ────────
function ShareCard({ page }: { page: JournalPage }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const profile = useProfile().data;
  const signed = usePhotoUrl(page.photo_path);
  const src = page.photo_path ? signed.data ?? null : promptCover(page.prompt || 'Free page');
  const [busy, setBusy] = useState(false);
  const words = `${page.prompt || 'Today'}: ${page.body || ''}`.trim();
  return (
    <View style={{ gap: 12, alignItems: 'center' }}>
      <View style={{ borderRadius: R.card, overflow: 'hidden' }}>
        <View ref={ref} collapsable={false} style={{ width: 300, aspectRatio: 9 / 16, backgroundColor: C.ink, justifyContent: 'flex-end' }}>
          {src ? <Image source={{ uri: src }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" /> : null}
          <Fade to={0.85} height="70%" />
          <View style={{ padding: 22, gap: 8 }}>
            <Text style={[T.label, { color: C.sheet, opacity: 0.85 }]}>{longDate(page.day)}</Text>
            <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 31, letterSpacing: -1, color: C.sheet }}>{page.prompt || 'Free page'}</Text>
            {page.body ? <Hand size={24} color={C.sheet}>{page.body.slice(0, 140)}</Hand> : null}
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.sheet, opacity: 0.7, marginTop: 10 }}>{profile?.first_name ? `${profile.first_name}'s book · ` : ''}uni life</Text>
          </View>
        </View>
      </View>
      <Btn title="Share" feather="share" busy={busy} style={{ alignSelf: 'stretch' }}
        onPress={async () => { setBusy(true); await shareCard(ref, words, 'Share your page'); setBusy(false); }} />
      <P muted style={T.secondary}>Only shared if you post it. Nobody is tagged.</P>
    </View>
  );
}
