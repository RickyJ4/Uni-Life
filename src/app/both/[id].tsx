import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useBothActions, useBothSides } from '@/lib/api';
import { longDate } from '@/lib/dates';
import { C } from '@/lib/theme';
import { Btn, Cap, Card, ErrorText, Field, Hand, Link, P, Row, Screen, Title, TopBar } from '@/components/ui';

export default function BothSidesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const all = useBothSides();
  const act = useBothActions();
  const b = all.data?.find((x) => x.id === id);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);

  useEffect(() => { if (b?.my_text) setText(b.my_text); }, [b?.my_text]);

  if (!b) return <Screen><TopBar /><P muted>{all.isLoading ? 'Loading…' : 'This page is gone.'}</P></Screen>;
  const open = b.i_wrote && b.they_wrote;
  const writing = !b.i_wrote || editing;

  return (
    <Screen>
      <TopBar title={longDate(b.happened_on)} />
      <Title>Both sides</Title>
      <Hand size={26}>{b.title}</Hand>

      <Card tint={C.mint} style={{ minHeight: 170, gap: 10 }}>
        <Cap color={C.ink}>Your side</Cap>
        {writing ? (
          <Field hand multiline value={text} onChangeText={setText} placeholder="your side of the night" maxLength={1500} style={{ minHeight: 120 }} />
        ) : <Hand size={22}>{b.my_text}</Hand>}
      </Card>
      <Card style={{ minHeight: 170, gap: 10, opacity: open ? 1 : 0.7 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Cap>{b.other_name}'s side</Cap>
          {open ? null : <Feather name="lock" size={16} color={C.muted} />}
        </Row>
        {open ? <Hand size={22} color={C.pink}>{b.their_text}</Hand> : (
          <P muted>{b.they_wrote ? `${b.other_name} wrote. Write yours to open.` : `Sealed till you've both written.`}</P>
        )}
      </Card>

      {writing ? (
        <>
          <ErrorText error={act.write.error} />
          <Btn title={b.i_wrote ? 'Save my side' : 'Seal my side'} feather={b.i_wrote ? 'check' : 'lock'} disabled={!text.trim()} busy={act.write.isPending}
            onPress={() => act.write.mutate({ id: b.id, text }, { onSuccess: () => setEditing(false) })} />
        </>
      ) : <Link title="Edit my side" onPress={() => setEditing(true)} style={{ alignSelf: 'center' }} />}

      {open ? <P muted style={{ textAlign: 'center' }}>In both books now.</P> : null}
    </Screen>
  );
}
