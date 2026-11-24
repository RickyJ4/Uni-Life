import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';

import { useCoffees, useGradActions, useGradOffer, useGrads, useReport, type Coffee } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { addDays, dayName, shortDate, whenLabel } from '@/lib/dates';
import { C, T } from '@/lib/theme';
import { Avatar, B, Btn, Cap, Card, Chip, Empty, ErrorText, Field, Hand, Link, Loading, P, Row, Screen, Title, TopBar, confirm } from '@/components/ui';

// Ask a Grad: graduates offer a few coffees a month, on campus.
export default function Grads() {
  const profile = useProfile();
  const grads = useGrads();
  const coffees = useCoffees();
  const act = useGradActions();
  const [asking, setAsking] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const isGrad = profile.data?.grad_year != null;
  const open = (coffees.data ?? []).filter((c) => c.status === 'pending' || c.status === 'accepted');

  return (
    <Screen>
      <TopBar title="Ask a Grad" />
      <View>
        <Cap>One coffee, one question</Cap>
        <Title>Ask a Grad</Title>
      </View>

      {open.map((c) => <CoffeeCard key={c.id} c={c} />)}

      {isGrad ? <GradOffer /> : null}

      <Cap>Grads on your campus</Cap>
      {grads.isLoading ? <Loading /> : null}
      {!grads.isLoading && (grads.data ?? []).length === 0 ? <Empty title="No grads here yet" sub="They arrive as alumni join." /> : null}
      {(grads.data ?? []).map((g) => (
        <Card key={g.user_id} style={{ gap: 12 }}>
          <Row gap={14}>
            <Avatar name={g.name} id={g.user_id} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <B>{g.name}</B>
              <P muted style={T.secondary}>{g.program ?? 'Graduate'} · class of {g.grad_year}</P>
            </View>
            <Cap>{g.slots_left} left</Cap>
          </Row>
          <Hand size={23}>{g.topic}</Hand>
          {g.my_request === 'pending' || g.my_request === 'accepted' ? (
            <Chip label={g.my_request === 'pending' ? 'Asked' : 'Coffee on'} on color={C.mint} />
          ) : asking === g.user_id ? (
            <>
              <Field value={note} onChangeText={setNote} placeholder="What would you ask?" maxLength={280} autoFocus />
              <ErrorText error={act.ask.error} />
              <Btn title="Ask" feather="coffee" busy={act.ask.isPending} disabled={!note.trim()}
                onPress={() => act.ask.mutate({ grad: g.user_id, note: note.trim() }, { onSuccess: () => { setAsking(null); setNote(''); } })} />
              <Link title="Cancel" color={C.muted} style={{ alignSelf: 'center' }} onPress={() => setAsking(null)} />
            </>
          ) : (
            <Btn title={g.slots_left ? 'Ask for a coffee' : 'Full this month'} kind="white" disabled={!g.slots_left} onPress={() => { setAsking(g.user_id); setNote(''); }} />
          )}
        </Card>
      ))}

      {!isGrad ? (
        <Row style={{ justifyContent: 'center' }} gap={6}>
          <P muted>Graduated?</P>
          <Link title="Add your year" onPress={() => router.push('/me')} />
        </Row>
      ) : null}
    </Screen>
  );
}

function GradOffer() {
  const offer = useGradOffer();
  const act = useGradActions();
  const [topic, setTopic] = useState('');
  const [slots, setSlots] = useState(2);
  useEffect(() => { if (offer.data) { setTopic(offer.data.topic); setSlots(offer.data.slots); } }, [offer.data?.user_id]);
  const on = !!offer.data?.active;

  return (
    <Card tint={on ? C.mint : C.sheet} style={{ gap: 12 }}>
      <Text style={[T.section, { color: C.ink, fontSize: 24, lineHeight: 26 }]}>{on ? "You're offering coffees" : 'Offer coffees'}</Text>
      <Field value={topic} onChangeText={setTopic} placeholder="Getting a first internship" maxLength={140} />
      <Row gap={6}>
        <Cap color={on ? C.ink : undefined}>a month</Cap>
        {[1, 2, 3, 4].map((n) => <Chip key={n} small label={String(n)} on={slots === n} onPress={() => setSlots(n)} />)}
      </Row>
      <ErrorText error={act.offer.error} />
      <Btn title={on ? 'Update' : 'Offer'} busy={act.offer.isPending} disabled={!topic.trim()} onPress={() => act.offer.mutate({ topic: topic.trim(), slots })} />
      {on ? <Link title="Pause" color={C.ink} style={{ alignSelf: 'center' }} onPress={() => act.stop.mutate()} /> : null}
    </Card>
  );
}

function CoffeeCard({ c }: { c: Coffee }) {
  const act = useGradActions();
  const report = useReport(['coffees']);
  const [day, setDay] = useState(1);
  const [time, setTime] = useState('15:00');
  const [place, setPlace] = useState('');
  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i));
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time.trim());
  const meet = m ? new Date(days[day].getFullYear(), days[day].getMonth(), days[day].getDate(), Number(m[1]), Number(m[2])) : null;
  const err = act.respond.error ?? act.cancel.error ?? report.error;
  const on = c.status === 'accepted';

  return (
    <Card tint={on ? C.yellow : C.sheet} style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Cap color={on ? C.ink : undefined}>{c.role === 'grad' ? `${c.other_name} · year ${c.other_year}` : `Coffee with ${c.other_name}`}</Cap>
        <Cap color={on ? C.ink : undefined}>{on ? 'on' : 'waiting'}</Cap>
      </Row>
      <Hand size={23}>{c.note}</Hand>
      {on && c.meet_at ? <B>{whenLabel(c.meet_at)} · {c.place}</B> : null}
      {c.role === 'grad' && c.status === 'pending' ? (
        <>
          <Row style={{ flexWrap: 'wrap' }} gap={6}>
            {days.map((d, i) => <Chip key={i} small label={i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${dayName(d)} ${shortDate(d)}`} on={day === i} onPress={() => setDay(i)} />)}
          </Row>
          <Row gap={8}>
            <View style={{ width: 96 }}><Field value={time} onChangeText={setTime} placeholder="15:00" maxLength={5} /></View>
            <View style={{ flex: 1 }}><Field value={place} onChangeText={setPlace} placeholder="Student union café" maxLength={80} /></View>
          </Row>
          <Btn title="Yes, coffee" busy={act.respond.isPending} disabled={!meet || !place.trim()}
            onPress={() => act.respond.mutate({ id: c.id, accept: true, meetAt: meet!.toISOString(), place: place.trim() })} />
          <Link title="Not this month" color={C.muted} style={{ alignSelf: 'center' }} onPress={() => act.respond.mutate({ id: c.id, accept: false })} />
        </>
      ) : null}
      <ErrorText error={err} />
      <Row style={{ justifyContent: 'flex-end' }} gap={18}>
        {on && c.meet_at && Date.parse(c.meet_at) <= Date.now() ? <Link title="We met" color={C.ink} onPress={() => act.done.mutate(c.id)} /> : null}
        <Link title="Call off" color={on ? C.ink : C.muted} onPress={async () => { if (await confirm('Call it off?', 'They get a kind heads-up.', 'Call off')) act.cancel.mutate(c.id); }} />
        <Link title="Report" color={on ? C.ink : C.muted} onPress={async () => { if (await confirm('Report this?', 'A reviewer takes a look.', 'Report')) report.mutate({ kind: 'coffee', id: c.id }); }} />
      </Row>
    </Card>
  );
}
