import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useMe, useNotebooks, usePenPalActions, usePromise, type Notebook } from '@/lib/api';
import { AgeCheckCard } from '@/components/age-check';
import { useProfile } from '@/lib/auth';
import { PEN_PAL_WHYS } from '@/lib/content';
import { untilLabel } from '@/lib/dates';
import { C, F, T, avatarColor } from '@/lib/theme';
import { Avatar, B, Btn, Cap, Card, Empty, ErrorText, Link, Loading, P, Row, Screen, Title, TopBar } from '@/components/ui';

const SAMPLE = { name: 'Haruto', place: 'Kyoto', id: 'sample-kyoto' };

const LINES = [
  'First names only. No numbers, handles or links.',
  '18+, ID checked. Every page is read for safety.',
  'One no closes it, kindly.',
];

// Three blocks: the statement, the two worlds, the promise and one action.
export default function PenPals() {
  const profile = useProfile();
  const me = useMe();
  const promise = usePromise();
  const books = useNotebooks();
  const act = usePenPalActions();
  const [queued, setQueued] = useState(false);
  const active = (books.data ?? []).filter((b) => b.status === 'active');
  const closed = (books.data ?? []).filter((b) => b.status === 'closed');
  const pal = active[0];

  const find = () =>
    act.find.mutate(undefined, {
      onSuccess: (id) => {
        if (id) router.push({ pathname: '/notebook/[id]', params: { id } });
        else setQueued(true);
      },
    });

  const meName = profile.data?.first_name ?? 'You';
  const mePlace = profile.data?.universities ? `${profile.data.universities.short_name}, ${profile.data.universities.city}` : 'Your campus';

  return (
    <Screen>
      <TopBar title="Pen pals" />
      <Title size={44}>Two students.{'\n'}Two worlds.{'\n'}<Text style={{ color: C.blue }}>One notebook.</Text></Title>

      <Worlds
        a={{ name: meName, place: mePlace, id: profile.data?.id ?? 'me' }}
        b={pal ? { name: pal.other_name, place: pal.other_university, id: pal.id } : SAMPLE}
        inFlight={!!pal?.next_lands_at}
      />

      {profile.data && !profile.data.is_adult ? (
        <Empty title="Pen pals are 18+" sub="Opens when you turn 18." />
      ) : me.data?.pen_pals_paused ? (
        <Empty title="Pen pals are paused" sub="Paused after a report. Everything else works." />
      ) : me.data && !me.data.adult_ok ? (
        <AgeCheckCard />
      ) : promise.isLoading ? <Loading /> : !promise.data ? (
        <>
          <Promise />
          <Btn title="Find a pen pal" feather="send" onPress={() => router.push('/pen-pal-promise')} />
        </>
      ) : (
        <>
          {books.isLoading ? <Loading /> : null}
          <ErrorText error={books.error} />
          {active.map((n) => <NotebookCard key={n.id} n={n} />)}
          {active.length === 0 && !books.isLoading ? (
            queued || promise.data.looking
              ? <Card tint={C.blue}><B style={{ color: C.paper, fontSize: 18 }}>You're in the queue</B><P style={{ color: C.paper, opacity: 0.85 }}>Matching you soon. Check back.</P></Card>
              : <Promise />
          ) : null}
          <ErrorText error={act.find.error} />
          {active.length < 3 ? (
            <Btn title={active.length ? 'Find another' : 'Find a pen pal'} feather="send" busy={act.find.isPending} onPress={find} />
          ) : <P muted style={{ textAlign: 'center' }}>Three open notebooks max.</P>}
          <Row style={{ justifyContent: 'center' }} gap={24}>
            <Link title="Change my why" onPress={() => router.push('/pen-pal-promise')} />
            {closed.length ? <Link title={`Closed (${closed.length})`} color={C.muted} onPress={() => router.push({ pathname: '/notebook/[id]', params: { id: closed[0].id } })} /> : null}
          </Row>
        </>
      )}
    </Screen>
  );
}

function Worlds({ a, b, inFlight }: { a: { name: string; place: string; id: string }; b: { name: string; place: string; id: string }; inFlight: boolean }) {
  return (
    <View style={{ height: 250, justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: 70, right: 70, top: '42%', height: 2, backgroundColor: C.ink, opacity: 0.2 }} />
      <View style={{ position: 'absolute', left: '50%', top: '42%', marginLeft: inFlight ? 8 : -32, marginTop: -32, width: 64, height: 64, borderRadius: 32, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="book" size={26} color={C.paper} />
      </View>
      <Row style={{ justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <World {...a} />
        <World {...b} />
      </Row>
    </View>
  );
}

function World({ name, place, id }: { name: string; place: string; id: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <View style={{ width: 140, height: 140, borderRadius: 70, backgroundColor: avatarColor(id), alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: F.black, fontSize: 56, color: C.ink }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
      </View>
      <B>{name}</B>
      <P muted style={[T.secondary, { marginTop: -6 }]}>{place}</P>
    </View>
  );
}

function Promise() {
  return (
    <View style={{ gap: 12 }}>
      {LINES.map((line, i) => (
        <Row key={line} gap={12} style={{ alignItems: 'center' }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="check" size={13} color={C.paper} />
          </View>
          <P style={{ flex: 1 }}>
            {line}{i === LINES.length - 1 ? <Text onPress={() => router.push('/pen-pal-promise')} style={{ fontFamily: F.bold, color: C.blue }}>  How it works</Text> : null}
          </P>
        </Row>
      ))}
    </View>
  );
}

function NotebookCard({ n }: { n: Notebook }) {
  const why = PEN_PAL_WHYS.find((w) => w.id === n.why)?.label;
  const status = n.status === 'closed' ? 'Closed'
    : n.needs_vote ? 'Keep writing? You decide'
    : n.can_write ? 'Your turn to write'
    : n.next_lands_at ? `On its way · lands ${untilLabel(n.next_lands_at)}`
    : n.holder_is_me ? 'With you' : `With ${n.other_name}`;
  const live = n.can_write || n.needs_vote;
  return (
    <Card tint={live ? C.blue : C.sheet} onPress={() => router.push({ pathname: '/notebook/[id]', params: { id: n.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, opacity: n.status === 'closed' ? 0.6 : 1 }}>
      <Avatar name={n.other_name} id={n.id} size={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <B style={{ color: live ? C.paper : C.ink, fontSize: 17 }}>You &amp; {n.other_name}</B>
        <P style={[T.secondary, { color: live ? C.paper : C.muted, opacity: live ? 0.85 : 1 }]}>{n.other_university} · {n.distance_km.toLocaleString()} km</P>
        <P style={[T.secondary, { color: live ? C.paper : C.ink, fontFamily: F.bold }]}>{status}</P>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Cap color={live ? C.paper : C.muted}>{n.page_count} pages</Cap>
        {why ? <Cap color={live ? C.paper : C.muted}>{why}</Cap> : null}
      </View>
    </Card>
  );
}
