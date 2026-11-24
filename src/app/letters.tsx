import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';

import { useMarkSeen, useReport, useRtwActions, useRtwLetters, useRtwMember, type RtwLetter, type RtwLine } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { C, F, T } from '@/lib/theme';
import { tillLabel, translate } from '@/lib/translate';
import { Btn, ErrorText, Field, Link, Loading, P, Row, Screen, Title, TopBar, confirm } from '@/components/ui';
import { Envelope, RubberStamp, SealAndSend } from '@/components/paper';

// Round the World: one letter, six students, six countries, one line each.
export default function Letters() {
  const letters = useRtwLetters();
  const member = useRtwMember();
  const act = useRtwActions();
  const profile = useProfile().data;
  const seen = useMarkSeen();
  const list = letters.data ?? [];
  const holding = list.find((l) => l.holding);
  const mineTravelling = list.find((l) => l.role === 'origin' && l.status === 'travelling');
  const others = list.filter((l) => l !== holding);
  // Kept here: sending refetches the list, which would unmount Start/Holding mid-animation.
  const [seal, setSeal] = useState<string | null>(null);
  const from = `${profile?.universities?.city ?? ''}`.toUpperCase();

  useEffect(() => {
    const home = list.filter((l) => l.status === 'home').map((l) => l.id);
    if (home.length) seen.mutate({ kind: 'letter', ids: home });
  }, [list.length]);

  return (
    <Screen>
      <TopBar title="Letters" />
      <Title size={44}>Round the world</Title>
      <P muted>Six students. Six countries. One line each.</P>
      {letters.isLoading ? <Loading /> : null}
      {profile && !profile.is_adult ? <P>Opens at 18.</P> : seal !== null ? (
        <SealAndSend from={from} line={seal} onSent={() => setSeal(null)} />
      ) : (
        <>
          {holding ? <Holding letter={holding} onSealed={setSeal} /> : null}
          {!mineTravelling && !holding ? <Start onSealed={setSeal} /> : null}
          {member.data === false ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <P muted>Letters from abroad are off.</P>
              <Link title="Turn on" color={C.ink} onPress={() => act.join.mutate()} />
            </Row>
          ) : null}
          <ErrorText error={act.join.error} />
        </>
      )}
      {others.map((l) => <Trip key={l.id} letter={l} />)}
    </Screen>
  );
}

function Start({ onSealed }: { onSealed: (line: string) => void }) {
  const act = useRtwActions();
  const [line, setLine] = useState('');
  return (
    <View style={{ gap: 10 }}>
      <Field hand value={line} onChangeText={setLine} placeholder="start it: one line, one question" maxLength={120} />
      <ErrorText error={act.start.error} />
      <Btn title="Send it off" feather="send" busy={act.start.isPending} disabled={!line.trim()} onPress={() => { const t = line.trim(); void act.start.mutateAsync(t).then(() => onSealed(t)).catch(() => {}); }} />
    </View>
  );
}

function Holding({ letter, onSealed }: { letter: RtwLetter; onSealed: (line: string) => void }) {
  const act = useRtwActions();
  const [line, setLine] = useState('');
  return (
    <Envelope from={`A LETTER FROM ${letter.origin_city.toUpperCase()}`}>
      <View style={{ gap: 12, paddingRight: 40 }}>
        <Lines lines={letter.lines} />
        <Text style={[T.stamp, { color: C.sepia, fontSize: 11 }]}>Line {letter.line_count + 1} of 6 · yours {tillLabel(letter.holder_until)}</Text>
        <Field hand value={line} onChangeText={setLine} placeholder="one line from where you are" maxLength={120} />
        <ErrorText error={act.write.error} />
        <Btn title="Add it, pass it on" feather="send" busy={act.write.isPending} disabled={!line.trim()}
          onPress={() => { const t = line.trim(); void act.write.mutateAsync({ id: letter.id, body: t }).then(() => onSealed(t)).catch(() => {}); }} />
      </View>
    </Envelope>
  );
}

function Trip({ letter }: { letter: RtwLetter }) {
  if (letter.status === 'travelling') {
    return (
      <Envelope from={letter.role === 'origin' ? 'YOUR LETTER' : `FROM ${letter.origin_city.toUpperCase()}`}>
        <View style={{ paddingRight: 48, gap: 6 }}>
          <Text style={{ fontFamily: F.book, fontSize: 22, lineHeight: 26, color: C.ink }}>
            {letter.now_city ? `In ${letter.now_city} now.` : 'Waiting at the post office.'}
          </Text>
          <P muted style={T.secondary}>{letter.line_count} of 6 lines</P>
        </View>
      </Envelope>
    );
  }
  return (
    <View style={{ backgroundColor: C.sheet, borderRadius: 4, padding: 16, gap: 14 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: F.book, fontSize: 22, color: C.ink }}>{letter.role === 'origin' ? 'Your letter came home' : 'Came home'}</Text>
        <RubberStamp text="6 countries" color={C.airmail} tilt={-6} />
      </Row>
      <RouteMap lines={letter.lines} />
      <Lines lines={letter.lines} />
    </View>
  );
}

function Lines({ lines }: { lines: RtwLine[] }) {
  const report = useReport(['rtw']);
  return (
    <View style={{ gap: 10 }}>
      {lines.map((l) => (
        <View key={l.id} style={{ gap: 2 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[T.stamp, { color: C.sepia, fontSize: 10 }]}>{l.n} · {l.city}, {l.country}</Text>
            {!l.mine && l.body ? (
              <Row gap={14}>
                <Link title="Translate" color={C.sepia} style={{ fontSize: 12 }} onPress={() => translate(l.body!)} />
                <Link title="Report" color={C.muted} style={{ fontSize: 12 }} onPress={async () => { if (await confirm('Report this line?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'rtw_line', id: l.id }); }} />
              </Row>
            ) : null}
          </Row>
          <Text style={{ fontFamily: F.hand, fontSize: 22, lineHeight: 24, color: l.body ? C.ink : C.dim }}>{l.body ?? 'removed'}</Text>
        </View>
      ))}
    </View>
  );
}

// The route on a plain map: places as dots, the path as a dashed line.
function RouteMap({ lines }: { lines: RtwLine[] }) {
  const W = 300, H = 150;
  const xy = (l: RtwLine) => ({ x: ((l.lon + 180) / 360) * W, y: ((90 - l.lat) / 180) * H });
  const pts = lines.map(xy);
  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={W} height={H}>
        <Rect x={0} y={0} width={W} height={H} fill={C.paper} stroke={C.line} />
        {[1, 2, 3, 4, 5].map((i) => <Line key={`v${i}`} x1={(W / 6) * i} y1={0} x2={(W / 6) * i} y2={H} stroke={C.line} strokeWidth={0.5} />)}
        {[1, 2].map((i) => <Line key={`h${i}`} x1={0} y1={(H / 3) * i} x2={W} y2={(H / 3) * i} stroke={C.line} strokeWidth={0.5} />)}
        {pts.slice(1).map((p, i) => <Line key={i} x1={pts[i].x} y1={pts[i].y} x2={p.x} y2={p.y} stroke={C.airmail} strokeWidth={1.5} strokeDasharray="4,3" />)}
        {pts.map((p, i) => (
          <Circle key={`c${i}`} cx={p.x} cy={p.y} r={i === 0 ? 5 : 3.5} fill={i === 0 ? C.blue : C.airmail} />
        ))}
        {pts.map((p, i) => <SvgText key={`t${i}`} x={p.x + 6} y={p.y - 4} fontSize={9} fill={C.ink}>{i + 1}</SvgText>)}
      </Svg>
    </View>
  );
}
