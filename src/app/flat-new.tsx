import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useAcceptedFriends, useFlatActions } from '@/lib/api';
import { C } from '@/lib/theme';
import { Avatar, B, Btn, Cap, Empty, ErrorText, Field, P, Row, Screen, Title, TopBar } from '@/components/ui';

const COVERS = ['#1D3B2C', '#1D2A3A', '#4A0F1A', '#5B3F8C', '#FF7A2F', '#FF4F8B', '#0F766E', '#16141D'];

export default function FlatNew() {
  const friends = useAcceptedFriends();
  const act = useFlatActions();
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState(COVERS[0]);
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 11 ? p : [...p, id]));

  return (
    <Screen>
      <TopBar title="New flat book" />
      <Title>Your flat book</Title>

      <View style={{ height: 200, borderRadius: 24, backgroundColor: cover, padding: 20, justifyContent: 'flex-end' }}>
        <Title size={44} color="#FFFFFF">{title.trim() || 'Floor 3, 2026'}</Title>
      </View>
      <Row style={{ flexWrap: 'wrap' }} gap={10}>
        {COVERS.map((c) => (
          <Pressable key={c} accessibilityLabel={`Cover colour ${c}`} onPress={() => setCover(c)}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
            {cover === c ? <Feather name="check" size={18} color="#FFFFFF" /> : null}
          </Pressable>
        ))}
      </Row>
      <Field label="Name it" value={title} onChangeText={setTitle} placeholder="Floor 3, 2026" maxLength={60} />

      <Cap>Who's in it</Cap>
      {friends.data.length === 0 ? <Empty title="Add friends first" sub="Swap codes on People first." /> : null}
      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        {friends.data.map((f) => {
          const on = picked.includes(f.other_id);
          return (
            <Pressable key={f.other_id} onPress={() => toggle(f.other_id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4, paddingRight: 14, height: 40, borderRadius: 999, backgroundColor: on ? C.ink : C.sheet }}>
              <Avatar name={f.name} id={f.other_id} size={32} />
              <B style={{ color: on ? C.paper : C.ink, fontSize: 15 }}>{f.name}</B>
            </Pressable>
          );
        })}
      </Row>
      <P muted style={{ fontSize: 14 }}>They join when they say yes. Up to 12.</P>
      <ErrorText error={act.create.error} />
      <Btn title="Make the book" feather="book" busy={act.create.isPending} disabled={!title.trim()}
        onPress={() => act.create.mutate({ title: title.trim(), friends: picked, cover }, { onSuccess: (id) => router.replace({ pathname: '/flat/[id]', params: { id } }) })} />
    </Screen>
  );
}
