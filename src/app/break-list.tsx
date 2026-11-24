import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { useBreakActions, useBreakList } from '@/lib/api';
import { C } from '@/lib/theme';
import { Btn, Card, Empty, ErrorText, Field, Hand, Loading, P, Row, Screen, Title, TopBar, confirm } from '@/components/ui';

// The break you want, in your own words. Unfinished items aren't failures;
// they're "next break".
export default function BreakList() {
  const list = useBreakList();
  const act = useBreakActions();
  const [title, setTitle] = useState('');
  const items = list.data ?? [];
  const done = items.filter((i) => i.done_at).length;

  return (
    <Screen>
      <TopBar title="The Break List" />
      <Title>My break list</Title>
      <P muted>Three to seven things. Unfinished ones are next break's.</P>

      {list.isLoading ? <Loading /> : null}
      {items.length === 0 && !list.isLoading ? <Empty title="Write the break you want" sub="Small and yours." /> : null}
      {items.length ? (
        <Card tint={C.tangerine} style={{ gap: 2 }}>
          {items.map((i) => (
            <Pressable key={i.id} onPress={() => act.toggle.mutate(i)} onLongPress={async () => { if (await confirm('Remove it?', i.title, 'Remove')) act.remove.mutate(i.id); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: i.done_at ? C.ink : 'rgba(255,255,255,0.6)', alignItems: 'center', justifyContent: 'center' }}>
                {i.done_at ? <Feather name="check" size={16} color={C.paper} /> : null}
              </View>
              <Hand size={24} style={{ flex: 1, textDecorationLine: i.done_at ? 'line-through' : 'none', opacity: i.done_at ? 0.6 : 1 }}>{i.title}</Hand>
            </Pressable>
          ))}
          <P muted style={{ marginTop: 6, fontSize: 14, color: C.ink, opacity: 0.7 }}>{done} done. Hold one to remove it.</P>
        </Card>
      ) : null}

      {items.length < 7 ? (
        <Row gap={12}>
          <View style={{ flex: 1 }}><Field value={title} onChangeText={setTitle} placeholder="learn 3 of mum's dishes" maxLength={100} /></View>
          <Btn title="Add" disabled={!title.trim()} busy={act.add.isPending} onPress={() => act.add.mutate(title.trim(), { onSuccess: () => setTitle('') })} style={{ paddingHorizontal: 24 }} />
        </Row>
      ) : <P muted>Seven is plenty.</P>}
      <ErrorText error={act.add.error} />
    </Screen>
  );
}
