import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';

import { useAddCoupleFirst, useCoupleFirsts, useLetterActions, useLetters, useUs, useUsActions, type UsBook } from '@/lib/api';
import { DATE_IDEAS } from '@/lib/content';
import { addDays, dayKey, daysBetween, fromKey, shortDate } from '@/lib/dates';
import { C, F } from '@/lib/theme';
import { B, Btn, Cap, Card, Chip, ErrorText, Field, Hand, Link, Loading, P, Row, Screen, Section, Stamp, Title, TopBar, confirm } from '@/components/ui';

export default function Us() {
  const us = useUs();
  const act = useUsActions();
  const book = us.data;

  if (us.isLoading) return <Screen><TopBar /><Loading /></Screen>;
  if (!book) {
    return (
      <Screen>
        <TopBar title="Us" />
        <Title>A book for two</Title>
        <Card tint={C.pink} style={{ minHeight: 220, justifyContent: 'flex-end', gap: 6 }}>
          <Cap color={C.ink}>opens when you both say yes</Cap>
          <P>Day counts, your firsts, letters to open when…</P>
        </Card>
        <Btn title="Pick a friend" feather="users" onPress={() => router.replace('/people')} />
      </Screen>
    );
  }
  if (book.status === 'pending') return <Pending book={book} />;
  return <Active book={book} />;
}

function Pending({ book }: { book: UsBook }) {
  const act = useUsActions();
  const [start, setStart] = useState(dayKey());
  return (
    <Screen>
      <TopBar title="Us" />
      <Title>{book.i_requested ? `Waiting for ${book.partner_name}` : `You + ${book.partner_name}?`}</Title>
      {book.i_requested ? (
        <>
          <P muted>Only {book.partner_name} sees it.</P>
          <Link title="Take it back" color={C.muted} onPress={() => act.archive.mutate(book.id)} />
        </>
      ) : (
        <>
          <P>{book.partner_name} wants a book together. Just you two.</P>
          <Field label="When did it start? (YYYY-MM-DD)" value={start} onChangeText={setStart} maxLength={10} />
          <ErrorText error={act.respond.error} />
          <Btn title="Yes, start it" kind="pink" busy={act.respond.isPending}
            onPress={() => act.respond.mutate({ id: book.id, accept: true, startedOn: /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : undefined })} />
          <Link title="Not now" color={C.muted} style={{ textAlign: 'center' }} onPress={() => act.respond.mutate({ id: book.id, accept: false })} />
        </>
      )}
    </Screen>
  );
}

function Active({ book }: { book: UsBook }) {
  const act = useUsActions();
  const firsts = useCoupleFirsts(book.id);
  const addFirst = useAddCoupleFirst(book.id);
  const letters = useLetters(book.id);
  const letterAct = useLetterActions(book.id);
  const [idea, setIdea] = useState(() => Math.floor(Date.now() / (7 * 86_400_000)) % DATE_IDEAS.length);
  const [newFirst, setNewFirst] = useState('');
  const [label, setLabel] = useState('');
  const [body, setBody] = useState('');
  const [writing, setWriting] = useState(false);

  const start = fromKey(book.started_on);
  const day = daysBetween(start, new Date()) + 1;
  const next100 = Math.ceil(day / 100) * 100 === day ? day + 100 : Math.ceil(day / 100) * 100;
  const toNext = next100 - day;
  const inks = ['pink', 'blue', 'yellow', 'mint'] as const;

  return (
    <Screen>
      <TopBar title="Our book" />
      <Card tint={C.pink} style={{ minHeight: 240, justifyContent: 'flex-end', gap: 4 }}>
        <Cap color={C.ink}>you + {book.partner_name.toLowerCase()} · since {shortDate(book.started_on)} {start.getFullYear()}</Cap>
        <Text style={{ fontFamily: F.black, fontSize: 72, lineHeight: 68, color: C.ink, letterSpacing: -3 }}>Day {day}</Text>
        {day % 100 === 0 ? <Hand size={26}>{day} days today!</Hand> : <Hand size={22}>{toNext} days to day {next100}</Hand>}
      </Card>

      <Card tint={C.mint} style={{ gap: 12 }}>
        <Cap color={C.ink}>This week's date</Cap>
        <B style={{ fontFamily: F.black, fontSize: 22, lineHeight: 24 }}>{DATE_IDEAS[idea]}</B>
        <Row style={{ justifyContent: 'space-between' }}>
          <Link title="Another idea" color={C.ink} onPress={() => setIdea((i) => (i + 1) % DATE_IDEAS.length)} />
          <Btn title="We did it" feather="check" style={{ paddingHorizontal: 24 }} onPress={() => addFirst.mutate({ title: DATE_IDEAS[idea].slice(0, 60), happened_on: dayKey() })} />
        </Row>
      </Card>

      <Section>Our firsts</Section>
      <Row style={{ flexWrap: 'wrap' }} gap={10}>
        {(firsts.data ?? []).map((f, i) => <Stamp key={f.id} title={f.title} cap={shortDate(f.happened_on)} ink={inks[i % 4]} w={100} h={100} />)}
      </Row>
      {firsts.data?.length === 0 ? <P muted>First date, first trip. Stamp them.</P> : null}
      <Row gap={12}>
        <View style={{ flex: 1 }}><Field value={newFirst} onChangeText={setNewFirst} placeholder="First date" maxLength={60} /></View>
        <Link title="Stamp" onPress={() => { if (!newFirst.trim()) return; addFirst.mutate({ title: newFirst.trim(), happened_on: dayKey() }, { onSuccess: () => setNewFirst('') }); }} />
      </Row>

      <Row style={{ justifyContent: 'space-between' }}>
        <Section>Open when…</Section>
        <Link title={writing ? 'Cancel' : 'Write one'} onPress={() => setWriting(!writing)} />
      </Row>
      {writing ? (
        <Card style={{ gap: 10 }}>
          <Row style={{ flexWrap: 'wrap' }} gap={6}>
            {['you miss me', 'exams are winning', "you can't sleep", "it's our anniversary"].map((l) => <Chip key={l} small label={l} on={label === l} onPress={() => setLabel(l)} />)}
          </Row>
          <Field label="Open when…" value={label} onChangeText={setLabel} maxLength={60} />
          <Field hand multiline value={body} onChangeText={setBody} placeholder="the letter" maxLength={2000} />
          <ErrorText error={letterAct.write.error} />
          <Btn title="Seal it" disabled={!label.trim() || !body.trim()} busy={letterAct.write.isPending}
            onPress={() => letterAct.write.mutate({ label, body }, { onSuccess: () => { setLabel(''); setBody(''); setWriting(false); } })} />
        </Card>
      ) : null}
      <Row style={{ flexWrap: 'wrap' }} gap={10}>
        {(letters.data ?? []).map((l) => (
          <Pressable key={l.id} onPress={async () => {
            if (!l.mine && !l.opened_at && await confirm(`Open "${l.label}"?`, 'Is it the right moment?', 'Open it')) letterAct.open.mutate(l.id);
          }} style={{ width: '47%', flexGrow: 1, minHeight: 110, borderRadius: 20, backgroundColor: l.mine || l.opened_at ? C.sheet : C.yellow, padding: 14, gap: 6 }}>
            <Cap color={C.ink}>{l.mine ? 'From you' : l.opened_at ? 'Opened' : 'Sealed'}</Cap>
            <Hand size={20}>open when {l.label}</Hand>
            {l.body ? <P style={{ fontSize: 14 }}>{l.body}</P> : null}
          </Pressable>
        ))}
      </Row>

      <Link title="Put it away" color={C.muted} style={{ textAlign: 'center' }} onPress={async () => {
        if (await confirm('Put your shared book away?', `Archived for both of you. Nothing is announced.`, 'Put it away')) {
          act.archive.mutate(book.id, { onSuccess: () => router.back() });
        }
      }} />
    </Screen>
  );
}
