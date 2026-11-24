import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { usePenPalActions, usePromise, useSetGender } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { PEN_PAL_WHYS } from '@/lib/content';
import { C, F } from '@/lib/theme';
import { Btn, Cap, Card, Chip, ErrorText, P, Row, Screen, Title, TopBar } from '@/components/ui';

const PROMISE = [
  "I'll keep it kind.",
  "I'll keep it in the notebook: no handles, numbers or links.",
  'My photos show my world: places, food, things.',
  "If it stops being fun, I'll close it kindly.",
];

const GENDERS = [
  { id: 'woman', label: 'Woman' },
  { id: 'man', label: 'Man' },
  { id: 'nonbinary', label: 'Non-binary' },
  { id: 'undisclosed', label: 'Rather not say' },
];

export default function PenPalPromise() {
  const existing = usePromise();
  const act = usePenPalActions();
  const [why, setWhy] = useState<string>(existing.data?.why ?? 'language');
  const [pref, setPref] = useState<string>(existing.data?.match_pref ?? 'anyone');
  const profile = useProfile().data;
  const setGenderQ = useSetGender();
  const [gender, setGender] = useState<string>(profile?.gender ?? 'undisclosed');
  const [ticks, setTicks] = useState<boolean[]>(PROMISE.map(() => !!existing.data));
  const all = ticks.every(Boolean);

  const go = async () => {
    if (pref === 'same_gender' && gender !== profile?.gender) await setGenderQ.mutateAsync(gender);
    await act.promise.mutateAsync({ why, pref: pref === 'same_gender' && gender === 'undisclosed' ? 'anyone' : pref });
    const id = await act.find.mutateAsync();
    if (id) router.replace({ pathname: '/notebook/[id]', params: { id } });
    else router.back();
  };

  return (
    <Screen>
      <TopBar title="Pen pals" />
      <Title size={44}>Find a{'\n'}pen pal</Title>

      <View style={{ gap: 10 }}>
        <Cap>Why a pen pal?</Cap>
        <Row style={{ flexWrap: 'wrap' }} gap={8}>
          {PEN_PAL_WHYS.map((w) => <Chip key={w.id} label={w.label} on={why === w.id} color={C.blue} onPress={() => setWhy(w.id)} />)}
        </Row>
        <Cap style={{ marginTop: 6 }}>Match me with</Cap>
        <Row gap={8}>
          {[['anyone', 'Anyone'], ['same_gender', 'Same gender']].map(([id, label]) => (
            <Chip key={id} label={label} on={pref === id} onPress={() => setPref(id)} />
          ))}
        </Row>
        {pref === 'same_gender' ? (
          <View style={{ gap: 8 }}>
            <Cap>Your gender · only used for matching</Cap>
            <Row style={{ flexWrap: 'wrap' }} gap={8}>
              {GENDERS.map((g) => <Chip key={g.id} label={g.label} on={gender === g.id} onPress={() => setGender(g.id)} />)}
            </Row>
            {gender === 'undisclosed' ? <P muted style={{ fontSize: 14 }}>Pick one to match by gender, or choose Anyone.</P> : null}
          </View>
        ) : null}
      </View>

      <Card style={{ gap: 14 }}>
        <Cap>The pen pal promise</Cap>
        {PROMISE.map((line, i) => (
          <Pressable key={line} accessibilityRole="checkbox" accessibilityState={{ checked: ticks[i] }} onPress={() => setTicks((t) => t.map((v, j) => (j === i ? !v : v)))} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: ticks[i] ? C.blue : C.grey, alignItems: 'center', justifyContent: 'center' }}>
              {ticks[i] ? <Feather name="check" size={14} color={C.paper} /> : null}
            </View>
            <Text style={{ flex: 1, fontFamily: F.semi, fontSize: 16, lineHeight: 22, color: C.ink }}>{line}</Text>
          </Pressable>
        ))}
      </Card>

      <ErrorText error={act.promise.error ?? act.find.error} />
      <Btn title="I promise" feather="send" disabled={!all} busy={act.promise.isPending || act.find.isPending} onPress={go} />
      <P muted style={{ textAlign: 'center', fontSize: 14 }}>Verified students · 18+ · every page checked</P>
    </Screen>
  );
}
