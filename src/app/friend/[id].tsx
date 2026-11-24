import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useBothActions, useFirsts, useFriendActions, useFriendNote, useFriends, useMySignature, usePages, useSaveFriendNote, useUs, useUsActions } from '@/lib/api';
import { dayKey, daysBetween, fromKey, shortDate } from '@/lib/dates';
import { C, F, T } from '@/lib/theme';
import { Avatar, B, Btn, Cap, Card, Chip, ErrorText, Field, Hand, Link, P, PhotoCard, Row, Screen, Toggle, TopBar, confirm } from '@/components/ui';
import { useMuted } from '@/lib/local';

export default function FriendPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const friends = useFriends();
  const f = friends.data?.find((r) => r.other_id === id && r.state === 'friend');
  const note = useFriendNote(id);
  const saveNote = useSaveFriendNote(id);
  const pages = usePages();
  const firsts = useFirsts();
  const both = useBothActions();
  const us = useUs();
  const usAct = useUsActions();
  const act = useFriendActions();
  const mute = useMuted();
  const signed = useMySignature(id);

  const [how, setHow] = useState('');
  const [where, setWhere] = useState('');
  const [joke, setJoke] = useState('');
  const [editing, setEditing] = useState(false);
  const [night, setNight] = useState('');

  useEffect(() => {
    if (note.data) {
      setHow(note.data.how_we_met ?? '');
      setWhere(note.data.met_at ?? '');
    }
  }, [note.data]);

  if (!f) {
    return (
      <Screen>
        <TopBar />
        <P muted>{friends.isLoading ? 'Loading…' : "Not friends right now."}</P>
      </Screen>
    );
  }

  const together = (pages.data ?? []).filter((p) => (p.page_people ?? []).some((x) => x.person === id));
  const theirFirsts = (firsts.data ?? []).filter((x) => x.friend_id === id);
  const days = daysBetween(new Date(f.since), new Date());
  const jokes = note.data?.inside_jokes ?? [];

  return (
    <Screen>
      <TopBar title="Your people" />
      <Row gap={14}>
        <Avatar name={f.name} id={f.other_id} size={64} />
        <View style={{ gap: 4, flex: 1 }}>
          <B style={{ fontFamily: F.black, fontSize: 32, lineHeight: 34, letterSpacing: -1 }}>{f.name}</B>
          <Cap>Friends since {shortDate(new Date(f.since))} · {f.university}</Cap>
        </View>
      </Row>
      <P muted>{days < 1 ? 'New friends, as of today' : `${days} ${days === 1 ? 'day' : 'days'} of being friends`}</P>

      <Card style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Cap>How we met · only you see this</Cap>
          <Link title={editing ? 'Done' : 'Edit'} onPress={() => {
            if (editing) saveNote.mutate({ how_we_met: how.trim() || null, met_at: where.trim() || null });
            setEditing(!editing);
          }} />
        </Row>
        {editing ? (
          <>
            <Field hand multiline value={how} onChangeText={setHow} placeholder="both signed up for climbing by accident" maxLength={280} style={{ backgroundColor: C.paper }} />
            <Field label="Where" value={where} onChangeText={setWhere} placeholder="Clubs day" maxLength={80} style={{ backgroundColor: C.paper }} />
          </>
        ) : (
          <Hand size={21} color={how ? C.ink : C.dim}>{how || 'tap edit to write how you met'}{where ? ` · ${where}` : ''}</Hand>
        )}
      </Card>

      <View style={{ gap: 8 }}>
        <Cap>Inside jokes</Cap>
        <Row style={{ flexWrap: 'wrap' }}>
          {jokes.map((j) => <Chip key={j} small label={j} onPress={async () => { if (await confirm('Remove this joke?', j, 'Remove')) saveNote.mutate({ inside_jokes: jokes.filter((x) => x !== j) }); }} />)}
        </Row>
        <Row gap={8}>
          <View style={{ flex: 1 }}><Field value={joke} onChangeText={setJoke} placeholder="the haunted vending machine" maxLength={60} /></View>
          <Link title="Add" onPress={() => { if (!joke.trim()) return; saveNote.mutate({ inside_jokes: [...jokes, joke.trim()] }); setJoke(''); }} />
        </Row>
      </View>

      <Cap>In {together.length} {together.length === 1 ? 'page' : 'pages'} together</Cap>
      {together.length ? (
        <Row style={{ flexWrap: 'wrap' }} gap={10}>
          {together.slice(0, 6).map((p) => (
            p.photo_path ? <PhotoCard key={p.id} path={p.photo_path} height={96} style={{ width: 96 }} onPress={() => router.push({ pathname: '/page/[id]', params: { id: p.id } })} /> :
            <Card key={p.id} style={{ width: 96, height: 96, padding: 10 }} onPress={() => router.push({ pathname: '/page/[id]', params: { id: p.id } })}><Cap>{shortDate(p.day)}</Cap><Hand size={15}>{p.body.slice(0, 40)}</Hand></Card>
          ))}
        </Row>
      ) : <P muted>Tag {f.name} on a page.</P>}

      {theirFirsts.length ? (
        <View style={{ gap: 6 }}>
          <Cap>Firsts with {f.name}</Cap>
          {theirFirsts.map((x) => <P key={x.id}>{x.locked ? 'A locked first' : x.title} · {shortDate(x.happened_on)}</P>)}
        </View>
      ) : null}

      <Card tint={C.mint} style={{ gap: 12 }}>
        <Cap color={C.ink}>Both sides</Cap>
        <P>Same night, two tellings. Sealed till you both write.</P>
        <Field value={night} onChangeText={setNight} placeholder="The night market" maxLength={80} />
        <ErrorText error={both.create.error} />
        <Btn title="Start Both sides" disabled={!night.trim()} busy={both.create.isPending}
          onPress={() => both.create.mutate({ friend: id, title: night.trim(), day: dayKey() }, { onSuccess: (bid) => { setNight(''); router.push({ pathname: '/both/[id]', params: { id: bid } }); } })} />
      </Card>

      <Row style={{ justifyContent: 'space-between' }}>
        {!us.data ? (
          <Link title={`A book for two with ${f.name}`} color={C.pink} onPress={async () => {
            if (await confirm(`Start a book with ${f.name}?`, `Opens only if ${f.name} says yes. Just you two.`, 'Ask')) {
              usAct.request.mutate(id, { onSuccess: () => router.push('/us') });
            }
          }} />
        ) : <View />}
      </Row>
      <ErrorText error={usAct.request.error} />

      {signed.data ? (
        <View style={{ gap: 6, alignItems: 'center' }}>
          <Text style={[T.stamp, { color: C.sepia, fontSize: 12 }]}>
            {signed.data.opened ? `${f.name} opened yours` : signed.data.seal === 'need' ? `Signed · sealed till ${f.name} needs it` : `Signed · opens ${shortDate(fromKey(signed.data.opens_on!))}`}
          </Text>
          {!signed.data.opened ? <Link title="Change what you wrote" color={C.ink} onPress={() => router.push({ pathname: '/sign', params: { id, name: f.name } })} /> : null}
        </View>
      ) : (
        <Btn title={`Sign ${f.name}'s book`} feather="edit-3" kind="white" onPress={() => router.push({ pathname: '/sign', params: { id, name: f.name } })} />
      )}

      <Toggle value={mute.isMuted(id)} onChange={() => mute.toggle(id)} label="Mute on my home" sub={mute.isMuted(id) ? `${f.name}'s pages stay off your home. They aren't told.` : `Pages ${f.name} shows you appear on your home.`} />

      <Row gap={24} style={{ justifyContent: 'center' }}>
        <Link title="Remove friend" color={C.muted} onPress={async () => {
          if (await confirm(`Remove ${f.name}?`, "You can add each other again with your codes.", 'Remove')) { act.remove.mutate(id); router.back(); }
        }} />
        <Link title="Block" color={C.muted} onPress={async () => {
          if (await confirm(`Block ${f.name}?`, 'Ends the friendship, shared book and notebooks. They aren\'t told.', 'Block')) { act.block.mutate(id); router.back(); }
        }} />
      </Row>
    </Screen>
  );
}
