import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useAcceptedFriends, useAddFirst } from '@/lib/api';
import { CATEGORY_LABEL, FIRSTS, type CatalogFirst, type FirstCategory } from '@/lib/content';
import { dayKey } from '@/lib/dates';
import { C, INK, type InkName } from '@/lib/theme';
import { Btn, Cap, Card, Chip, ErrorText, Field, P, Row, Screen, Stamp, Title, Toggle, TopBar } from '@/components/ui';

const CATS: FirstCategory[] = ['people', 'uni', 'brave', 'career', 'home', 'rough'];
const PICKABLE_INKS: InkName[] = ['blue', 'pink', 'yellow', 'mint', 'tangerine', 'grape'];

export default function NewFirst() {
  const friends = useAcceptedFriends();
  const add = useAddFirst();
  // Tapping a stamp on the home wall arrives here with it already chosen.
  const params = useLocalSearchParams<{ key?: string }>();
  const preset = FIRSTS.find((f) => f.key === params.key) ?? null;
  const [cat, setCat] = useState<FirstCategory>(preset?.category ?? 'people');
  const [picked, setPicked] = useState<CatalogFirst | null>(preset);
  const [title, setTitle] = useState(preset?.title ?? '');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(dayKey());
  const [friend, setFriend] = useState<string | null>(null);
  const [locked, setLocked] = useState(!!preset?.locked);
  const [ink, setInk] = useState<InkName>('blue');
  const [nextStep, setNextStep] = useState('');

  const rough = cat === 'rough';
  const effectiveInk: InkName = rough ? 'grey' : cat === 'brave' ? 'blue' : picked?.ink ?? ink;
  const choose = (f: CatalogFirst) => {
    setPicked(f);
    setTitle(f.title);
    setLocked(!!f.locked);
  };

  const save = async () => {
    await add.mutateAsync({
      catalog_key: picked && picked.title === title ? picked.key : null,
      title: title.trim(),
      note: note.trim() || null,
      category: picked && picked.title === title ? picked.category : cat,
      ink: effectiveInk,
      happened_on: /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : dayKey(),
      locked,
      friend_id: friend,
      next_step: rough ? nextStep.trim() || null : null,
    });
    router.back();
  };

  return (
    <Screen>
      <TopBar title="Add a first" />
      <Title>{rough ? 'A rough one' : 'Stamp a first'}</Title>

      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {CATS.map((c) => <Chip key={c} label={CATEGORY_LABEL[c]} on={cat === c} color={c === 'rough' ? C.graphite : C.ink} onPress={() => { setCat(c); setPicked(null); setTitle(''); }} />)}
      </Row>

      {rough ? <P muted>Grey ink. We'll check in in two weeks.</P> : null}

      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {FIRSTS.filter((f) => f.category === cat).map((f) => <Chip key={f.key} small label={f.title} on={picked?.key === f.key} color={INK[f.ink].bg} onPress={() => choose(f)} />)}
      </Row>

      <Field label="Or in your own words" value={title} onChangeText={(t) => setTitle(t)} placeholder={rough ? 'Missed home today' : 'First time cooking for the flat'} maxLength={80} />

      <View style={{ alignItems: 'center', paddingVertical: 6 }}>
        <Stamp title={title || 'Your first'} cap={day} ink={effectiveInk} w={140} h={140} />
      </View>

      {!rough && cat !== 'brave' && !picked ? (
        <View style={{ gap: 8 }}>
          <Cap>Ink</Cap>
          <Row style={{ flexWrap: 'wrap' }}>{PICKABLE_INKS.map((i) => <Chip key={i} small label={INK[i].label} on={ink === i} color={INK[i].bg} onPress={() => setInk(i)} />)}</Row>
        </View>
      ) : null}

      <Field label="When (YYYY-MM-DD)" value={day} onChangeText={setDay} maxLength={10} />
      <Field label="A line about it" hand multiline value={note} onChangeText={setNote} placeholder={rough ? 'what happened' : 'both signed up for climbing by accident'} maxLength={280} />

      {rough ? <Field label="Next small step (optional)" value={nextStep} onChangeText={setNextStep} placeholder="office hours on thursday" maxLength={140} /> : null}

      {friends.data.length && !rough ? (
        <View style={{ gap: 8 }}>
          <Cap>With someone?</Cap>
          <Row style={{ flexWrap: 'wrap' }}>
            {friends.data.map((f) => <Chip key={f.other_id} label={f.name} on={friend === f.other_id} color={C.mint} onPress={() => setFriend(friend === f.other_id ? null : f.other_id)} />)}
          </Row>
        </View>
      ) : null}

      <Toggle value={locked} onChange={setLocked} label="Lock it" sub="Blurred until you tap it." />

      {cat === 'people' && !friends.data.length ? (
        <Card><P muted>Add friends on People to stamp together.</P></Card>
      ) : null}

      <ErrorText error={add.error} />
      <Btn title="Stamp it" busy={add.isPending} disabled={!title.trim()} onPress={save} />
    </Screen>
  );
}
