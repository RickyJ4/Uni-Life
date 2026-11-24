import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useTableActions } from '@/lib/api';
import { TABLE_KINDS } from '@/lib/content';
import { addDays, dayName, shortDate } from '@/lib/dates';
import { contactProblem } from '@/lib/safety';
import { T } from '@/lib/theme';
import { Btn, Cap, Chip, ErrorText, Field, P, Row, Screen, Title, TopBar } from '@/components/ui';

const TITLES: Record<string, string> = {
  study: 'Quiet study, stats problem set',
  eat: 'Dumplings after the 2pm lecture',
  walk: 'Sunset walk round the lake',
  try: 'First time at the climbing wall',
  long: 'Sunday roast, everyone brings one thing',
};

export default function TableNew() {
  const act = useTableActions();
  const params = useLocalSearchParams<{ kind?: string; title?: string }>();
  const isLong = params.kind === 'long';
  const [kind, setKind] = useState<string>(isLong ? 'long' : params.kind === 'study' ? 'study' : 'eat');
  const [title, setTitle] = useState(params.title ?? '');
  const [place, setPlace] = useState('');
  const [day, setDay] = useState(0);
  const [time, setTime] = useState('18:00');
  const [soon, setSoon] = useState<number | null>(null);
  const [seats, setSeats] = useState(isLong ? 10 : 4);

  const days = Array.from({ length: 7 }, (_, i) => addDays(new Date(), i));
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time.trim());
  const starts = soon != null
    ? new Date(Date.now() + soon * 60_000)
    : m ? new Date(days[day].getFullYear(), days[day].getMonth(), days[day].getDate(), Number(m[1]), Number(m[2])) : null;
  const problem = contactProblem(`${title} ${place}`);
  const tooSoon = starts != null && starts.getTime() < Date.now() + 60_000;
  const ok = title.trim() && place.trim() && starts && !tooSoon && !problem;

  return (
    <Screen>
      <TopBar title={isLong ? 'Long table' : 'Open a table'} />
      <View>
        <Cap>{isLong ? 'For everyone staying over the break' : 'A time, a public place, a few seats'}</Cap>
        <Title>{isLong ? 'Set a long table' : 'Open a table'}</Title>
      </View>

      {isLong ? null : (
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {TABLE_KINDS.map((k) => <Chip key={k.id} label={k.label} on={kind === k.id} onPress={() => setKind(k.id)} />)}
        </Row>
      )}

      <Field label="One line" value={title} onChangeText={setTitle} placeholder={TITLES[kind]} maxLength={80} />
      <Field label="Where, somewhere public" value={place} onChangeText={setPlace} placeholder="Main library, ground floor café" maxLength={80} />

      <View style={{ gap: 8 }}>
        <Cap>When</Cap>
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          <Chip small label="In 20 min" on={soon === 20} onPress={() => setSoon(20)} />
          <Chip small label="In an hour" on={soon === 60} onPress={() => setSoon(60)} />
          {days.map((d, i) => (
            <Chip key={i} small label={i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${dayName(d)} ${shortDate(d)}`} on={soon == null && day === i} onPress={() => { setSoon(null); setDay(i); }} />
          ))}
        </Row>
        {soon == null ? <Field value={time} onChangeText={setTime} placeholder="18:30" keyboardType="numbers-and-punctuation" maxLength={5} /> : null}
        {soon == null && !m ? <P muted style={T.secondary}>Type a time like 18:30.</P> : null}
        {tooSoon ? <P muted style={T.secondary}>That time has passed.</P> : null}
      </View>

      <View style={{ gap: 8 }}>
        <Cap>Seats, including you</Cap>
        <Row gap={6}>
          {(isLong ? [6, 8, 10, 12] : [2, 3, 4, 5, 6]).map((n) => <Chip key={n} label={String(n)} on={seats === n} onPress={() => setSeats(n)} />)}
        </Row>
      </View>

      {problem ? <P style={{ color: '#C2185B' }}>Looks like {problem.what} ("{problem.match}"). Keep it to the plan.</P> : null}
      <ErrorText error={act.open.error} />
      <Btn title="Open it" feather="users" busy={act.open.isPending} disabled={!ok}
        onPress={() => act.open.mutate({ kind, title: title.trim(), place: place.trim(), starts: starts!.toISOString(), seats }, { onSuccess: () => router.back() })} />
      <P muted style={[T.secondary, { textAlign: 'center' }]}>Meet in public. No handles, numbers or links.</P>
    </Screen>
  );
}
