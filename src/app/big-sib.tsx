import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useSibActions, useSibOffer, useSibs } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { C, T } from '@/lib/theme';
import { Avatar, B, Btn, Cap, Card, Chip, Empty, ErrorText, Field, Link, Loading, P, Row, Screen, Title, TopBar } from '@/components/ui';

// Big Sib: an upper-year on your campus looks out for a first-year through
// their first term, like the academic families at St Andrews.
export default function BigSib() {
  const profile = useProfile();
  const sibs = useSibs();
  const offer = useSibOffer();
  const act = useSibActions();
  const [note, setNote] = useState('');
  const [cap, setCap] = useState(1);
  const [none, setNone] = useState(false);
  useEffect(() => { if (offer.data) { setNote(offer.data.note ?? ''); setCap(offer.data.capacity); } }, [offer.data?.user_id]);

  const year = profile.data?.year_of_study ?? 1;
  const active = (sibs.data ?? []).filter((s) => s.status === 'active');
  const myBig = active.find((s) => s.role === 'little');
  const littles = active.filter((s) => s.role === 'big');
  const ended = (sibs.data ?? []).filter((s) => s.status === 'ended');

  return (
    <Screen>
      <TopBar title="Big Sib" />
      <View>
        <Cap>Someone who's been there</Cap>
        <Title>Big Sib</Title>
      </View>

      {sibs.isLoading ? <Loading /> : null}
      {active.map((s) => (
        <Card key={s.id} tint={s.role === 'little' ? C.yellow : C.sheet} onPress={() => router.push({ pathname: '/sib/[id]', params: { id: s.id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={s.other_name} id={s.other_id} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <B>{s.role === 'little' ? `${s.other_name} is your Big Sib` : `You're ${s.other_name}'s Big Sib`}</B>
            <P muted style={[T.secondary, s.role === 'little' && { color: C.ink, opacity: 0.7 }]}>year {s.other_year}{s.other_program ? ` · ${s.other_program}` : ''} · {s.note_count} notes</P>
          </View>
          <Feather name="chevron-right" size={20} color={C.ink} />
        </Card>
      ))}

      {year === 1 ? (
        myBig ? null : (
          <Card tint={C.yellow} style={{ gap: 12 }}>
            <Text style={[T.section, { color: C.ink, fontSize: 24, lineHeight: 26 }]}>Find your Big Sib</Text>
            <P style={{ color: C.ink }}>Matched on your campus. End it any time.</P>
            <ErrorText error={act.find.error} />
            {none ? <P style={{ color: C.ink }}>None free right now. Try again soon.</P> : null}
            <Btn title="Find my Big Sib" feather="search" busy={act.find.isPending}
              onPress={() => act.find.mutate(undefined, { onSuccess: (id) => { if (id) router.push({ pathname: '/sib/[id]', params: { id } }); else setNone(true); } })} />
          </Card>
        )
      ) : (
        <Card style={{ gap: 12 }}>
          <Text style={[T.section, { color: C.ink, fontSize: 24, lineHeight: 26 }]}>{offer.data?.active ? "You're a Big Sib" : 'Be a Big Sib'}</Text>
          <P muted>A few notes, maybe a coffee.</P>
          <Field label="Intro line, optional" value={note} onChangeText={setNote} placeholder="Ask me about stats and cheap lunch" maxLength={200} />
          <View style={{ gap: 8 }}>
            <Cap>How many first-years</Cap>
            <Row gap={6}>{[1, 2, 3].map((n) => <Chip key={n} label={String(n)} on={cap === n} onPress={() => setCap(n)} />)}</Row>
          </View>
          <ErrorText error={act.offer.error} />
          <Btn title={offer.data?.active ? 'Update' : "I'm in"} busy={act.offer.isPending} onPress={() => act.offer.mutate({ note: note.trim(), capacity: cap })} />
          {offer.data?.active ? <Link title="Stop new matches" color={C.muted} style={{ alignSelf: 'center' }} onPress={() => act.stop.mutate()} /> : null}
          {littles.length === 0 && offer.data?.active ? <P muted style={[T.secondary, { textAlign: 'center' }]}>Waiting for a match. We'll ping you.</P> : null}
        </Card>
      )}

      {ended.length ? (
        <View style={{ gap: 8 }}>
          <Cap>Earlier</Cap>
          {ended.map((s) => (
            <Card key={s.id} onPress={() => router.push({ pathname: '/sib/[id]', params: { id: s.id } })} style={{ opacity: 0.6, paddingVertical: 14 }}>
              <B>{s.role === 'little' ? `${s.other_name}, your Big Sib` : s.other_name}</B>
            </Card>
          ))}
        </View>
      ) : null}
      {!sibs.isLoading && year > 1 && (sibs.data ?? []).length === 0 && !offer.data ? <Empty title="First-years need you" sub="Remember not knowing anything?" /> : null}
    </Screen>
  );
}
