import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useAcceptedFriends, useFlatActions, useFlatMembers, useFlatPages, useFlats, useReport, type FlatPage } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { fromKey, monthLabel, shortDate } from '@/lib/dates';
import { pickPhoto, uploadPhoto } from '@/lib/photos';
import { C } from '@/lib/theme';
import { Avatar, B, Btn, Cap, Card, Chip, Empty, ErrorText, Field, Hand, Link, Loading, P, PhotoCard, Polaroid, Row, Screen, Section, Title, TopBar, confirm, notify } from '@/components/ui';

// One book for a flat or a friend group. Reads like a yearbook, month by month.
export default function Flat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const flats = useFlats();
  const book = flats.data?.find((b) => b.id === id);
  const members = useFlatMembers(id);
  const pages = useFlatPages(id);
  const act = useFlatActions();
  const report = useReport(['flat-pages', id]);
  const friends = useAcceptedFriends();
  const [body, setBody] = useState('');
  const [asset, setAsset] = useState<Awaited<ReturnType<typeof pickPhoto>>>(null);
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);

  const names = new Map((members.data ?? []).map((m) => [m.user_id, m.name]));
  const months = useMemo(() => {
    const m = new Map<string, FlatPage[]>();
    for (const p of pages.data ?? []) {
      const k = monthLabel(fromKey(p.day));
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return [...m.entries()];
  }, [pages.data]);

  if (flats.isLoading) return <Screen><TopBar /><Loading /></Screen>;
  if (!book) return <Screen><TopBar /><Empty title="This book is gone" /></Screen>;

  if (book.my_status === 'invited') {
    return (
      <Screen>
        <TopBar title="Flat book" />
        <View style={{ height: 200, borderRadius: 24, backgroundColor: book.cover_color, padding: 20, justifyContent: 'flex-end' }}>
          <Title size={44} color="#FFFFFF">{book.title}</Title>
        </View>
        <P>{book.invited_by_name ?? 'A friend'} added you. {book.members.join(', ')} {book.member_count === 1 ? 'is' : 'are'} in it.</P>
        <Btn title="Join the book" busy={act.respond.isPending} onPress={() => act.respond.mutate({ book: id, accept: true })} />
        <Link title="Not for me" color={C.muted} style={{ textAlign: 'center' }} onPress={() => act.respond.mutate({ book: id, accept: false }, { onSuccess: () => router.back() })} />
      </Screen>
    );
  }

  const add = async () => {
    setBusy(true);
    try {
      const photo = asset && uid ? await uploadPhoto(asset, uid) : null;
      await act.addPage.mutateAsync({ book: id, body: body.trim(), photo });
      setBody('');
      setAsset(null);
    } catch (e) {
      notify("That didn't save", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const memberIds = new Set((members.data ?? []).map((m) => m.user_id));
  const invitable = friends.data.filter((f) => !memberIds.has(f.other_id));

  return (
    <Screen>
      <TopBar title="Flat book" />
      <View style={{ height: 200, borderRadius: 24, backgroundColor: book.cover_color, padding: 20, justifyContent: 'space-between' }}>
        <Cap color="rgba(255,255,255,0.8)">{book.member_count} people</Cap>
        <Title size={44} color="#FFFFFF">{book.title}</Title>
      </View>

      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {(members.data ?? []).map((m) => (
          <Row key={m.user_id} gap={6} style={{ paddingRight: 12, height: 36, paddingLeft: 4, borderRadius: 999, backgroundColor: C.sheet, opacity: m.status === 'invited' ? 0.5 : 1 }}>
            <Avatar name={m.name} id={m.user_id} size={28} />
            <B style={{ fontSize: 14 }}>{m.is_me ? 'you' : m.name}</B>
          </Row>
        ))}
        {invitable.length && book.member_count < 12 ? <Chip small label={inviting ? 'Done' : 'Add'} onPress={() => setInviting(!inviting)} /> : null}
      </Row>
      {inviting ? (
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {invitable.map((f) => <Chip key={f.other_id} small label={`+ ${f.name}`} onPress={() => act.invite.mutate({ book: id, friend: f.other_id }, { onSuccess: () => setInviting(false) })} />)}
        </Row>
      ) : null}

      <Card tint={C.grape} style={{ gap: 12 }}>
        <Cap color={C.ink}>Add a page</Cap>
        <Row style={{ alignItems: 'flex-start', gap: 12 }}>
          {asset ? <Polaroid uri={asset.uri} width={96} tilt={-2} /> : null}
          <View style={{ flex: 1 }}><Field hand multiline value={body} onChangeText={setBody} placeholder="flat dinner: someone burnt the rice again" maxLength={2000} style={{ minHeight: 96 }} /></View>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Link title={asset ? 'Swap photo' : 'Add a photo'} color={C.ink} onPress={async () => { const a = await pickPhoto(); if (a) setAsset(a); }} />
          <Btn title="Stick it in" feather="check" busy={busy} disabled={!body.trim() && !asset} onPress={add} style={{ paddingHorizontal: 28 }} />
        </Row>
      </Card>

      {pages.isLoading ? <Loading /> : null}
      <ErrorText error={pages.error ?? report.error} />
      {!pages.isLoading && months.length === 0 ? <Empty title="The first page is yours" sub="Dinners, 3am fire alarms, group photos." /> : null}
      {months.map(([label, list]) => (
        <View key={label} style={{ gap: 10 }}>
          <Section>{label}</Section>
          {list.map((p) => {
            const mine = p.author === uid;
            return (
              <Pressable key={p.id} onLongPress={async () => {
                if (mine) { if (await confirm('Remove this page?', 'It goes for everyone in the book.', 'Remove')) act.removePage.mutate({ id: p.id, book: id }); }
                else if (await confirm('Report this page?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'group_page', id: p.id });
              }}>
                {p.photo_path ? (
                  <PhotoCard path={p.photo_path} height={300}>
                    <Cap color="rgba(255,255,255,0.85)">{shortDate(p.day)} · {mine ? 'you' : names.get(p.author) ?? 'someone'}</Cap>
                    {p.body ? <Hand size={22} color="#FFFFFF">{p.body}</Hand> : null}
                  </PhotoCard>
                ) : (
                  <Card style={{ gap: 8 }}>
                    <Cap>{shortDate(p.day)} · {mine ? 'you' : names.get(p.author) ?? 'someone'}</Cap>
                    {p.body ? <Hand size={22}>{p.body}</Hand> : null}
                  </Card>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}

      <Link title="Leave book" color={C.muted} style={{ textAlign: 'center' }} onPress={async () => {
        if (await confirm('Leave this book?', "Your pages stay. You'd need a new invite.", 'Leave')) {
          act.leave.mutate(id, { onSuccess: () => router.back() });
        }
      }} />
    </Screen>
  );
}
