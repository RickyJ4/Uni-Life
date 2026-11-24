import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';

import { useFriendCode, useMarkSeen, useReport, useSetTermEnd, useSignatureActions, useSignatures, useTermEnd, type Signature } from '@/lib/api';
import { addDays, dayKey, fromKey, shortDate } from '@/lib/dates';
import { C, F, T } from '@/lib/theme';
import { inviteMessage } from '@/lib/invite';
import { Btn, Chip, ErrorText, Link, Loading, P, Row, Screen, Title, TopBar, confirm } from '@/components/ui';
import { Envelope, RubberStamp, TapedIn } from '@/components/paper';

const SEAL_LABEL = { term: 'End of term', exam: 'After your last exam', next_term: 'First week back', need: 'When you need it' } as const;

// Your book, signed: friends' words sealed until the day they open.
export default function Signatures() {
  const sigs = useSignatures();
  const term = useTermEnd();
  const setTerm = useSetTermEnd();
  const act = useSignatureActions();
  const seen = useMarkSeen();
  const code = useFriendCode();
  const [moving, setMoving] = useState(false);
  const list = sigs.data ?? [];
  const end = term.data ? fromKey(term.data) : null;

  useEffect(() => {
    const ready = list.filter((s) => s.can_open).map((s) => s.id);
    if (ready.length) seen.mutate({ kind: 'signature', ids: ready });
  }, [list.length]);

  const ask = async () => {
    const msg = code.data ? inviteMessage(code.data, 'sign my book on Uni Life before term ends') : 'sign my book on Uni Life before term ends';
    await Share.share({ message: msg }).catch(() => {});
  };

  return (
    <Screen>
      <TopBar title="Signed" />
      <Title size={44}>Your book, signed</Title>
      {end ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <P muted>Last day of term: {shortDate(end)}</P>
          <Link title={moving ? 'Done' : 'Change'} color={C.ink} onPress={() => setMoving(!moving)} />
        </Row>
      ) : null}
      {moving && end ? (
        <Row style={{ flexWrap: 'wrap' }} gap={8}>
          {[-14, -7, 7, 14, 28].map((d) => {
            const day = addDays(end, d);
            if (dayKey(day) < dayKey()) return null;
            return <Chip key={d} small label={shortDate(day)} onPress={() => setTerm.mutate(dayKey(day), { onSuccess: () => setMoving(false) })} />;
          })}
        </Row>
      ) : null}
      <ErrorText error={setTerm.error ?? act.open.error} />

      {sigs.isLoading ? <Loading /> : null}
      {!sigs.isLoading && !list.length ? (
        <View style={{ gap: 14 }}>
          <Envelope from="UNI LIFE">
            <Text style={{ fontFamily: F.hand, fontSize: 24, lineHeight: 26, color: C.ink, paddingRight: 48 }}>friends sign your book all term. you read it all on the last day.</Text>
          </Envelope>
          <Btn title="Ask friends to sign" feather="send" onPress={ask} />
        </View>
      ) : (
        <>
          {list.map((s) => <SignatureCard key={s.id} s={s} onOpen={() => act.open.mutate(s.id)} />)}
          <Btn title="Ask more friends" kind="ghost" onPress={ask} />
        </>
      )}
    </Screen>
  );
}

function SignatureCard({ s, onOpen }: { s: Signature; onOpen: () => void }) {
  const report = useReport(['signatures']);
  const readable = s.body !== null;
  if (readable) {
    return (
      <TapedIn fresh={!s.opened}>
        <View style={{ backgroundColor: C.sheet, borderRadius: 4, padding: 18, paddingTop: 22, gap: 8 }}>
          <Text style={{ fontFamily: F.hand, fontSize: 24, lineHeight: 27, color: C.ink }}>{s.body}</Text>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[T.stamp, { color: C.sepia, fontSize: 11 }]}>— {s.signer_name}</Text>
            <Link title="Report" color={C.muted} style={{ fontSize: 13 }} onPress={async () => { if (await confirm('Report this?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'signature', id: s.id }); }} />
          </Row>
        </View>
      </TapedIn>
    );
  }
  return (
    <Envelope from={`FROM ${s.signer_name.toUpperCase()}`}>
      <View style={{ gap: 12, paddingRight: 48 }}>
        <RubberStamp text={s.seal === 'need' ? 'For when you need it' : `Opens ${shortDate(fromKey(s.opens_on!))}`} sub={s.seal === 'need' ? (s.can_open ? 'Ready when you are' : 'Sealed for a day') : SEAL_LABEL[s.seal]} color={C.sepia} tilt={-4} />
        {s.can_open ? <Btn title="Open it" feather="mail" onPress={onOpen} /> : null}
      </View>
    </Envelope>
  );
}
