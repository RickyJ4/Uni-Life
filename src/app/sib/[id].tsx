import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useReport, useSibActions, useSibNotes, useSibs } from '@/lib/api';
import { agoLabel } from '@/lib/dates';
import { contactProblem } from '@/lib/safety';
import { C, T } from '@/lib/theme';
import { Avatar, B, Btn, Cap, Card, Chip, Empty, ErrorText, Field, Hand, Link, Loading, P, Row, Screen, TopBar, confirm } from '@/components/ui';

const IDEAS_BIG = ['The best cheap lunch near campus', 'Which lectures fill up first', 'Where to study when the library is full', 'One thing you wish you knew in week one'];
const IDEAS_LITTLE = ['How did you pick your modules?', 'Is it normal to feel lost?', 'Which clubs are actually fun?', 'Where do you go to be quiet?'];

export default function SibPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sibs = useSibs();
  const notes = useSibNotes(id);
  const act = useSibActions();
  const report = useReport(['sib-notes', id]);
  const [text, setText] = useState('');
  const pair = sibs.data?.find((s) => s.id === id);
  const problem = contactProblem(text);

  if (sibs.isLoading) return <Screen><TopBar /><Loading /></Screen>;
  if (!pair) return <Screen><TopBar /><Empty title="This page is gone" /></Screen>;
  const ideas = pair.role === 'big' ? IDEAS_BIG : IDEAS_LITTLE;

  return (
    <Screen>
      <TopBar title="Big Sib" />
      <Row gap={14}>
        <Avatar name={pair.other_name} id={pair.other_id} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <B style={{ fontSize: 20, lineHeight: 24 }}>{pair.role === 'big' ? `${pair.other_name}, your first-year` : `${pair.other_name}, your Big Sib`}</B>
          <P muted style={T.secondary}>year {pair.other_year}{pair.other_program ? ` · ${pair.other_program}` : ''}</P>
        </View>
      </Row>
      {pair.role === 'little' && pair.offer_note ? <Hand size={24} color={C.blue}>{pair.offer_note}</Hand> : null}

      {notes.isLoading ? <Loading /> : null}
      {(notes.data ?? []).length === 0 && !notes.isLoading ? (
        <Empty title="Say hello" sub={pair.role === 'big' ? 'Start with something useful.' : 'No silly questions in week one.'} />
      ) : null}
      {(notes.data ?? []).map((n) => (
        <Pressable key={n.id} onLongPress={async () => {
          if (!n.mine && await confirm('Report this note?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'sib_note', id: n.id });
        }} style={{ alignSelf: n.mine ? 'flex-end' : 'flex-start', maxWidth: '86%' }}>
          <Card tint={n.mine ? C.yellow : C.sheet} style={{ gap: 4, paddingVertical: 14 }}>
            <P>{n.body}</P>
            <Cap color={n.mine ? C.ink : undefined}>{n.mine ? 'you' : n.by_name.toLowerCase()} · {agoLabel(n.created_at)}</Cap>
          </Card>
        </Pressable>
      ))}

      {pair.status === 'active' ? (
        <>
          <Row style={{ flexWrap: 'wrap' }} gap={6}>{ideas.map((i) => <Chip key={i} small label={i} onPress={() => setText(i)} />)}</Row>
          <Field multiline value={text} onChangeText={setText} placeholder="Write a note" maxLength={1000} style={{ minHeight: 96 }} />
          {problem ? <P style={{ color: '#C2185B' }}>That has {problem.what}. No handles or numbers here.</P> : null}
          <ErrorText error={act.note.error ?? report.error} />
          <Btn title="Send note" feather="send" busy={act.note.isPending} disabled={!text.trim() || !!problem}
            onPress={() => act.note.mutate({ pair: id, body: text.trim() }, { onSuccess: () => setText('') })} />
          <Link title="End quietly" color={C.muted} style={{ alignSelf: 'center' }} onPress={async () => {
            if (await confirm('End this Big Sib page?', "It closes for both of you. Nobody's told why.", 'End it')) act.end.mutate(id, { onSuccess: () => router.back() });
          }} />
        </>
      ) : <P muted>This page has closed.</P>}
    </Screen>
  );
}
