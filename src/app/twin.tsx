import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useCampus, useReport, useTwin, useTwinLine, useTwinLines } from '@/lib/api';
import { shortDate } from '@/lib/dates';
import { C, F, T } from '@/lib/theme';
import { B, Btn, Cap, Card, Empty, ErrorText, Field, Hand, Loading, P, Row, Screen, Title, TopBar, confirm } from '@/components/ui';

const flag = (cc: string) => (cc?.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '');

// Twin campus week: two campuses, usually in different countries, fill one
// page together this week. One goal for both, no scoreboard between them.
export default function TwinWeek() {
  const twin = useTwin();
  const campus = useCampus();
  const t = twin.data;
  const lines = useTwinLines(t?.id);
  const write = useTwinLine();
  const report = useReport(['twin-lines', t?.id]);
  const [text, setText] = useState('');
  useEffect(() => { if (t?.my_line) setText(t.my_line); }, [t?.my_line]);

  if (twin.isLoading) return <Screen><TopBar title="Twin week" /><Loading /></Screen>;
  if (!t) {
    return (
      <Screen>
        <TopBar title="Twin week" />
        <Title>Twin week</Title>
        <Empty title="No twin this week yet" sub="New pairs every Monday." />
      </Screen>
    );
  }

  const pct = Math.min(1, t.progress / t.goal);
  return (
    <Screen>
      <TopBar title="Twin week" />
      <View>
        <Cap>Week of {shortDate(t.week_start)}</Cap>
        <Title>You + {t.other_short}</Title>
      </View>

      <Card tint={C.grape} style={{ gap: 16 }}>
        <Row style={{ justifyContent: 'space-around' }} gap={10}>
          <View style={{ alignItems: 'center', flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: F.black, fontSize: 24, color: C.ink }}>{campus.data?.short_name}</Text>
            <Cap color={C.ink}>your campus</Cap>
          </View>
          <View style={{ width: 2, height: 36, backgroundColor: 'rgba(22,20,29,0.2)' }} />
          <View style={{ alignItems: 'center', flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: F.black, fontSize: 24, color: C.ink }}>{flag(t.other_country_code)} {t.other_short}</Text>
            <Cap color={C.ink}>{t.other_city}</Cap>
          </View>
        </Row>
        <View style={{ gap: 8 }}>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: 'rgba(22,20,29,0.15)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(pct * 100)}%`, height: '100%', backgroundColor: C.ink }} />
          </View>
          <P style={{ color: C.ink }}>{pct >= 1 ? 'You filled it together.' : `${t.progress} of ${t.goal} lines together. Drops count too.`}</P>
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <Cap>This week's prompt</Cap>
        <Text style={[T.section, { color: C.ink, fontSize: 24, lineHeight: 26 }]}>{t.prompt}</Text>
        {t.can_write ? (
          <>
            <Field hand value={text} onChangeText={setText} placeholder="one line from your campus" maxLength={140} />
            <ErrorText error={write.error} />
            <Btn title={t.my_line ? 'Change my line' : 'Add my line'} busy={write.isPending} disabled={!text.trim() || text.trim() === t.my_line} onPress={() => write.mutate(text.trim())} />
          </>
        ) : <P muted style={T.secondary}>Writing here is 18+. Your Drops still count.</P>}
      </Card>

      {lines.isLoading ? <Loading /> : null}
      <ErrorText error={report.error} />
      {(lines.data ?? []).length === 0 && !lines.isLoading ? <Empty title="The page is blank" sub="Be the first line on it." /> : null}
      {(lines.data ?? []).map((l) => (
        <Pressable key={l.id} onLongPress={async () => {
          if (!l.mine && await confirm('Report this line?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'twin_line', id: l.id });
        }}>
          <Card style={{ paddingVertical: 14, gap: 4 }}>
            <Hand size={22}>{l.body}</Hand>
            <Cap>{l.mine ? 'you' : l.by_name.toLowerCase()} · {l.campus}</Cap>
          </Card>
        </Pressable>
      ))}
      {(lines.data ?? []).length ? <B style={{ textAlign: 'center', color: C.muted, fontSize: 14 }}>Hold a line to report it.</B> : null}
    </Screen>
  );
}
