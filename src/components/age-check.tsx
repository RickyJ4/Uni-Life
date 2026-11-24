import { Linking, Platform, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { useAgeCheck, useMe } from '@/lib/api';
import { C } from '@/lib/theme';
import { Btn, Card, ErrorText, P, Section } from '@/components/ui';

/** The age check, shown wherever something is 18+ and checked. Renders nothing when there's nothing to do. */
export function AgeCheckCard({ showDone }: { showDone?: boolean }) {
  const me = useMe();
  const age = useAgeCheck();
  const m = me.data;
  if (!m || m.age_mode === 'self') return null;
  if (m.adult_ok) {
    return showDone ? (
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="check" size={13} color={C.ink} />
        </View>
        <P style={{ flex: 1 }}>Age checked. Pen pals are open.</P>
      </Card>
    ) : null;
  }
  if (!m.is_adult && m.age_status === 'verified') return null;

  const start = () =>
    age.start.mutate(Platform.OS === 'web' ? window.location.href : null, {
      onSuccess: (r) => { if (r.url) void Linking.openURL(r.url); },
    });

  return (
    <Card tint={C.yellow} style={{ gap: 12 }}>
      <Section>
        {m.age_status === 'pending' ? 'Age check pending' : m.age_status === 'failed' ? "Age check didn't work" : 'Check your age, once'}
      </Section>
      <P>
        {m.age_status === 'pending'
          ? 'Takes a minute or two.'
          : '18+ only. ID and a selfie; we keep just your birth date.'}
      </P>
      {m.age_mode === 'test' ? (
        <Btn title="Check my age (test mode)" busy={age.testVerify.isPending} onPress={() => age.testVerify.mutate()} />
      ) : m.age_status === 'pending' ? (
        <Btn title="Check again" kind="white" onPress={() => void me.refetch()} />
      ) : (
        <Btn title={m.age_status === 'failed' ? 'Try again' : 'Check my age'} onPress={start} busy={age.start.isPending} />
      )}
      <ErrorText error={age.testVerify.error ?? age.start.error} />
    </Card>
  );
}
