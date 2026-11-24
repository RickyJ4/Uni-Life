import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';

import { cancelNudge, nudgeLabel, scheduleNudge, useNudge, type NudgeTime } from '@/lib/nudge';
import { C } from '@/lib/theme';
import { Btn, Chip, ErrorText, P, Row, Screen, Title, TopBar } from '@/components/ui';

const TIMES: NudgeTime[] = [{ hour: 8, minute: 30 }, { hour: 12, minute: 30 }, { hour: 18, minute: 0 }, { hour: 21, minute: 0 }];

// One nudge a day, at a time you pick. Off whenever.
export default function Nudge() {
  const nudge = useNudge();
  const now = nudge.value && nudge.value !== 'off' ? nudge.value : null;
  const [pick, setPick] = useState<NudgeTime | null>(now ?? TIMES[2]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const same = (a: NudgeTime | null, b: NudgeTime) => !!a && a.hour === b.hour && a.minute === b.minute;

  const save = async () => {
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      await scheduleNudge(pick);
      nudge.set(pick);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const off = async () => { await cancelNudge(); nudge.set('off'); router.back(); };

  return (
    <Screen>
      <TopBar />
      <View style={{ gap: 6 }}>
        <Title size={44}>A nudge</Title>
        <P muted>One a day, at your time. Miss a day and nothing happens.</P>
      </View>
      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        {TIMES.map((t) => <Chip key={nudgeLabel(t)} label={nudgeLabel(t)} on={same(pick, t)} color={C.ink} onPress={() => setPick(t)} />)}
      </Row>
      <ErrorText error={error} />
      <Btn title={now ? `Nudge me at ${pick ? nudgeLabel(pick) : ''}` : 'Turn it on'} feather="bell" busy={busy} disabled={!pick} onPress={save} />
      <Btn title={now ? 'Turn it off' : 'No thanks'} kind="ghost" onPress={off} />
    </Screen>
  );
}
